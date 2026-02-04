from asyncio import Future, PriorityQueue, Queue
from datetime import datetime
from typing import Callable, Generic
import traceback
from uuid import uuid4, UUID
import aiohttp
from playwright.async_api import (
    BrowserContext,
    Page,
    Response,
    TimeoutError as PlaywrightTimeoutError,
    Error as PlaywrightError
)
from captcha_detection import CloudflareCaptcha
from captcha_solver import CaptchaSolverInterface, solve_and_apply_captcha, SolveSuccess, WillAlwaysFailEvenWithIntervention, FailedToSolve
from scraper_engine_context_pool import ContextPool, ContextContainer, BrowserContextOptions, create_dummy_context_container
from scraper_init import ScraperDetails
from scraper_types import (
    GeneralScrapeResponse,
    GeneralScrapeSuccess,
    GeneralScrapeFailure,
    WebhookImmediateResponse,
)
from scraper_interface import ScrapeInterface, WorkUnit, JsonSerializableResult, SpecificArgsType, PageDetails, DummyPage, CaptchaDescriptor
from scraper_engine_args import ArgumentsContainer
from dataclasses import dataclass
import asyncio
import random

from warmed_profiles import (
    WarmedProfile, 
    get_persona_from_profile_or_default,
    load_warmed_profile_for_scraper,
    save_warmed_profile_for_scraper,
)

# Maximum number of failed attempts before skipping page creation
_MAX_FAILED_PAGE_CREATION_LOOP_ATTEMPTS = 3

@dataclass
class SuccessWithPage:
    """Page loaded successfully and is ready for scraping."""
    page: PageDetails


@dataclass
class SuccessNeedingSkip:
    """Page loaded but should be skipped (e.g., Cloudflare captcha detected)."""
    captcha_descriptor: CaptchaDescriptor


PageInitSuccessUnion = SuccessWithPage | SuccessNeedingSkip


@dataclass
class GenericScrapeResult(Generic[JsonSerializableResult]):
    """Generic result container for tab scraping operations."""
    result_list: list[JsonSerializableResult]
    error_message: str | None
    # NOTE: This is the total work units found for the ENTIRE task (not just this tab).
    # All results from the same task will have the same total_work_units_found value.
    total_work_units_found: int
    skip_reason: CaptchaDescriptor | None = None

    def __init__(self, results: list[JsonSerializableResult], error_msg: str | None, total_found: int, skip_reason: CaptchaDescriptor | None = None):
        self.result_list = results
        self.error_message = error_msg
        self.total_work_units_found = total_found
        self.skip_reason = skip_reason


@dataclass
class GenericScrapeTask(Generic[WorkUnit, JsonSerializableResult, SpecificArgsType]):
    """Generic scraping task that can work with any work unit and result type."""
    id: UUID
    args: ArgumentsContainer[SpecificArgsType]
    scraper_impl: ScrapeInterface[WorkUnit, JsonSerializableResult, SpecificArgsType]
    queued_at: datetime
    future: Future[GeneralScrapeResponse]
    results: list[GenericScrapeResult[JsonSerializableResult]]

    def _internal_final_callback_url(self) -> str | None:
        return self.args.common.callback_url if self.args.common.intermediate_callback_url else None

    def resolve_future_success(self):
        if not self.future.done():
            # Count skipped tabs
            num_skipped_tabs = sum(1 for result in self.results if result.skip_reason is not None)
            
            # Calculate totals
            # NOTE: All results have the same total_work_units_found (it's the task total, not per-tab)
            # so we only take it from the first result
            total_found = self.results[0].total_work_units_found if self.results else 0
            total_processed = sum(len(r.result_list) for r in self.results)
            
            # Build skip message if any tabs were skipped
            skip_message = None
            if num_skipped_tabs > 0:
                # Get unique skip reasons
                skip_reasons = [r.skip_reason for r in self.results if r.skip_reason is not None]
                unique_variants: set[str] = {r.variant_name_for_logs() for r in skip_reasons}
                skip_message = f"{num_skipped_tabs} tab(s) skipped due to: {', '.join(unique_variants)}"
            
            # Combine all results
            all_results = []
            for result in self.results:
                all_results.extend(result.result_list)
            
            # Create the appropriate success response type
            success_response = GeneralScrapeSuccess[JsonSerializableResult](
                results=all_results,
                scrape_id=self.id,
                batch_id=self.args.common.batch_id,
                from_definition_id=self.args.common.from_definition_id,
                custom_data=self.args.common.custom_data,
                total_work_units_found=total_found,
                num_work_units_successfully_processed=total_processed,
                num_work_units_skipped=num_skipped_tabs,
                skip_message=skip_message,
                callback_url=self._internal_final_callback_url(),
            )
            
            self.future.set_result(success_response)

    def resolve_future_error(self, message: str):
        if not self.future.done():
            self.future.set_result(
                GeneralScrapeFailure(
                    message=message,
                    scrape_id=self.id,
                    batch_id=self.args.common.batch_id,
                    from_definition_id=self.args.common.from_definition_id,
                    custom_data=self.args.common.custom_data,
                    callback_url=self._internal_final_callback_url(),
                )
            )

    def __hash__(self):
        return hash(self.id)

    def __eq__(self, other) -> bool:
        if not isinstance(other, GenericScrapeTask):
            return NotImplemented
        return self.id == other.id

    def __lt__(self, other) -> bool:
        if not isinstance(other, GenericScrapeTask):
            return NotImplemented
        # On-demand tasks (no callback) get priority
        if self.args.common.callback_url is None and other.args.common.callback_url is not None:
            return True
        return self.queued_at < other.queued_at


@dataclass
class QueuedGenericScrapeTask(Generic[WorkUnit, JsonSerializableResult, SpecificArgsType]):
    """A generic scrape task in the queue with retry information."""
    scrape_task: GenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType]
    try_num: int

    def __hash__(self):
        return hash(self.scrape_task)


@dataclass
class GenericScrapeTab(Generic[WorkUnit, JsonSerializableResult, SpecificArgsType]):
    """Generic tab that can work with any work unit type."""
    work_units_left: list[WorkUnit]
    task_desc: QueuedGenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType]
    page: PageDetails
    scraper: ScraperDetails
    is_active: bool = True
    
    def mark_inactive(self):
        """Mark this tab as inactive but keep it available for reuse."""
        self.is_active = False
    
    def can_reuse_for_context(self, context_key: str) -> bool:
        """Check if this tab can be reused for a given context."""
        return not self.is_active and self.page.context_key == context_key

class TabReservation:
    """Represents a reserved tab slot during allocation."""
    index: int
    tab_being_replaced: GenericScrapeTab | None

    def __init__(self, index: int, tab_being_replaced: GenericScrapeTab | None = None):
        self.index = index
        self.tab_being_replaced = tab_being_replaced

class TabManager(Generic[WorkUnit, JsonSerializableResult, SpecificArgsType]):
    """
    Generic tab manager that can work with any work unit and result type.
    
    This replaces the job-specific TabList with a generic version that
    works with any scraper implementation.
    """
    
    tabs: list[TabReservation | GenericScrapeTab[WorkUnit, JsonSerializableResult, SpecificArgsType] | None]
    ideal_num_per_tab: int
    _queued: Queue[QueuedGenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType]]
    _background_tasks: set
    _context_pool: ContextPool
    _captcha_solver: CaptchaSolverInterface

    def __init__(self, max_tabs: int, ideal_num_per_tab: int, captcha_solver: CaptchaSolverInterface):
        self.tabs = [None for _ in range(max_tabs)]
        self.ideal_num_per_tab = ideal_num_per_tab
        self._queued = Queue()
        self._background_tasks = set()
        self._context_pool = ContextPool()
        self._captcha_solver = captcha_solver

    def num_open_in_total(self):
        """
        Count the total number of available tab slots regardless of context.
        
        Returns:
            Number of available tab slots (empty or inactive)
        
        Note:
            This method will converge with num_open_for_context() once we implement
            proper "tab takeover" functionality. Tab takeover will allow contexts to
            claim inactive tabs from other contexts when needed.
        """
        return sum(
            1 for tab in self.tabs 
            if tab is None or (isinstance(tab, GenericScrapeTab) and not tab.is_active)
        )
    
    def num_open_for_context(self, context_key: str):
        """
        Count the number of available tab slots for a specific context.
        
        Args:
            context_key: Context key to filter by. Only counts tabs that match
                        this context (for reuse) or are empty (None).
        
        Returns:
            Number of available tab slots for this context
        
        Note:
            This method will converge with num_open_in_total() once we implement
            proper "tab takeover" functionality. Tab takeover will allow contexts to
            claim inactive tabs from other contexts when needed, making the distinction
            between these methods unnecessary.
        """
        return sum(
            1 for tab in self.tabs 
            if tab is None or (
                isinstance(tab, GenericScrapeTab) 
                and tab.can_reuse_for_context(context_key)
            )
        )

    def any_jobs_running_or_queued(self) -> bool:
        return (self.num_open_in_total() < len(self.tabs)) or self._queued.qsize() > 0
    
    async def cleanup(self):
        """Clean up all tabs and contexts."""
        print("Starting TabManager cleanup...")
        
        # Close all active pages
        for i, tab in enumerate(self.tabs):
            if isinstance(tab, GenericScrapeTab):
                try:
                    if not tab.page.has_dummy_page() and isinstance(tab.page.instance, Page):
                        await tab.page.instance.close()
                        print(f"Closed page in tab {i}")
                except Exception as e:
                    print(f"Error closing page in tab {i}: {e}")
        
        # Clean up context pool
        await self._context_pool.cleanup()
        print("TabManager cleanup complete")

    def num_running_for_task(self, task_desc: GenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType]):
        # Only count active tabs running this task
        return [
            isinstance(tab, GenericScrapeTab) and tab.task_desc.scrape_task == task_desc and tab.is_active
            for tab in self.tabs
        ].count(True)

    def _reserve_n(self, amount: int, context_key: str | None = None) -> list[TabReservation]:
        # Count available slots (empty or reusable)
        available_count = sum(
            1 for tab in self.tabs 
            if tab is None or (
                context_key and isinstance(tab, GenericScrapeTab) 
                and tab.can_reuse_for_context(context_key)
            )
        )

        try:
          assert available_count >= amount, f"Not enough available slots: need {amount}, have {available_count}"
        except Exception as e:
          print(f"num supposedly available: {self.num_open_in_total()}")

          for index, tab in enumerate(self.tabs):
            if tab is None:
              print(f"{index}: None")
            elif isinstance(tab, GenericScrapeTab):
              # context_container is now always present (required field)
              print(f"{index}: GenericScrapeTab: {tab.is_active} -> {tab.page.context_container.context_key}")
            elif isinstance(tab, TabReservation):
              print(f"{index}: TabReservation: {tab.index}")
          print(f"Error reserving {amount} slots: {e}")
          raise e
        
        results: list[TabReservation] = []

        for index, tab in enumerate(self.tabs):
            reservation: TabReservation | None = None
            
            # We assign a reservation if it's available. Otherwise, we just skip this slot.
            if tab is None:
                reservation = TabReservation(index, tab_being_replaced=None)
            elif context_key and isinstance(tab, GenericScrapeTab) and tab.can_reuse_for_context(context_key):
                print(f"Reserving inactive tab at index {index} for reuse (context {context_key[:8]})")
                reservation = TabReservation(index, tab_being_replaced=tab)
            
            if reservation is not None:
              self.tabs[index] = reservation
              results.append(reservation)
            
            if len(results) == amount:
                break
        
        return results

    def _fill_reservation(self, reservation: TabReservation, tab: GenericScrapeTab[WorkUnit, JsonSerializableResult, SpecificArgsType]):
        assert self.tabs[reservation.index] == reservation
        
        # Note: No need to copy page from tab_being_replaced - the tab already has
        # the correct page from allocate_initial_page_generic() and create_page_with_context_generic()
        # which handled the reuse of the page.
        
        self.tabs[reservation.index] = tab

        # Launch the scraping task
        task = asyncio.create_task(self._launch_scrape(reservation.index))
        self._background_tasks.add(task)
        task.add_done_callback(self._background_tasks.discard)

    def _cancel_reservation(self, reservation: TabReservation):
        assert self.tabs[reservation.index] == reservation
        
        # If this reservation was replacing a tab, restore the old tab
        if reservation.tab_being_replaced is not None:
            self.tabs[reservation.index] = reservation.tab_being_replaced
            print(f"Restored tab at index {reservation.index} after reservation cancellation")
        else:
            self.tabs[reservation.index] = None

    async def _launch_scrape(self, index: int):
        """Launch scraping for a specific tab using the scraper interface."""
        tab = self.tabs[index]
        assert isinstance(tab, GenericScrapeTab)

        try:
            results = []
            scraper_impl = tab.task_desc.scrape_task.scraper_impl
            
            # Process work units using the scraper implementation
            while tab.work_units_left:
                work_unit = tab.work_units_left.pop()
                try:
                    result = await scraper_impl.process_work_unit(
                        tab.page, 
                        work_unit, 
                        tab.task_desc.scrape_task.args
                    )
                    results.append(result)
                except Exception as e:
                    print(f"Error processing work unit: {e}")
                    continue
            
            # Don't close the page - mark tab as inactive for reuse
            # The page and context are managed by the pool and TabManager
            
            # Store results
            scrape_result = GenericScrapeResult[JsonSerializableResult](
                results=results,
                error_msg=None,
                total_found=len(tab.work_units_left) + len(results)  # Original count
            )
            tab.task_desc.scrape_task.results.append(scrape_result)
            
            # Mark tab as inactive but keep it available for reuse
            tab.mark_inactive()

        except Exception as e:
            error_msg = f"Error in tab {index}: {str(e)}"
            print(error_msg)
            scrape_result = GenericScrapeResult[JsonSerializableResult](
                results=[],
                error_msg=error_msg,
                total_found=0
            )
            tab.task_desc.scrape_task.results.append(scrape_result)
            # Mark tab as inactive even on error
            tab.mark_inactive()
        finally:
            await self._request_remove(index)

    async def _request_remove(self, index: int):
        """Mark tab as completed and handle task completion."""
        tab = self.tabs[index]
        assert isinstance(tab, GenericScrapeTab)

        task_desc: QueuedGenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType] = tab.task_desc
        remaining_units: list[WorkUnit] = tab.work_units_left
        scraper_details: ScraperDetails = tab.scraper

        # We no longer remove the tab first. It's already marked as inactive and
        # can be reused later.
        num_remaining = self.num_running_for_task(task_desc.scrape_task)
        task_should_complete = len(remaining_units) == 0

        if num_remaining == 0 and task_should_complete:
            task_desc.scrape_task.resolve_future_success()

        # See comment on _rebalance_generic to understand why we pass a tuple instead of a full GenericScrapeTab.
        rebalance_target = None if task_should_complete else (task_desc, remaining_units)

        await self._rebalance_generic(scraper_details, rebalance_target)

    async def use_space_generic(
        self,
        scraper: ScraperDetails,
        task_desc: QueuedGenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType],
        existing_work_units: list[WorkUnit] | None = None,
        should_rebalance: bool = True,
    ):
        """
        Generic version of use_space that works with any scraper implementation.
        
        Allocates tabs and distributes work units for processing.
        """
        # Build context options early for consistent context-aware availability checks
        scraper_impl = task_desc.scrape_task.scraper_impl
        
        # TODO: This works right now because _construct_context_options always selects the same
        # proxy profile. However, this logic won't work if we change that because then this will
        # essentially be trying to find matching contexts for some arbitrary proxy settings.
        # Obviously, that'll always fail. If add back a proxy rotation selection system,
        # we'll need to update and/or unify this with the context initialization in
        # `create_page_with_context_generic` somehow.
        context_options = _construct_context_options(scraper, scraper_impl)
        context_key = self._context_pool.compute_context_key(context_options)
        
        if self.num_open_for_context(context_key) == 0:
            if self.num_running_for_task(task_desc.scrape_task) == 0:
                self._queued.put_nowait(task_desc)
            return

        # Allocate initial page if this is the first tab for this task
        if (
            self.num_running_for_task(task_desc.scrape_task) == 0
            and not existing_work_units
        ):
            # print('num open: ', self.num_open_for_context(context_key))
            # Reserve space before async operation to avoid race conditions
            initial_reservation = self._reserve_n(1, context_key)[0]
            page_result = await allocate_initial_page_generic(
                scraper, task_desc.scrape_task, scraper_impl, self, context_options, self._captcha_solver, initial_reservation
            )

            if isinstance(page_result, str):
                # NOTE: This is just a local constant that enforces a maximum `try_num` field per task
                # before failing entirely.
                MAX_RUNS: int = 1
                self._cancel_reservation(initial_reservation)

                if task_desc.try_num > MAX_RUNS - 1:
                    task_desc.scrape_task.resolve_future_error(
                        f'Scrape failed - allocating the initial page failed more than {MAX_RUNS} times. Message: "{page_result}"'
                    )
                else:
                    print(f"{task_desc.scrape_task.id}: Initial page allocation failed with message: \"{page_result}\" - retrying")
                    self._queued.put_nowait(
                        QueuedGenericScrapeTask(
                            scrape_task=task_desc.scrape_task, 
                            try_num=task_desc.try_num + 1
                        )
                    )
                    await self._rebalance_generic(scraper, None)
                return

            initial_page, work_units = page_result
            print(f"Starting initial tab for list with {len(work_units)} work units.")

            self._fill_reservation(
                initial_reservation,
                GenericScrapeTab(
                    task_desc=task_desc,
                    work_units_left=work_units,
                    page=initial_page,
                    scraper=scraper,
                ),
            )

        # Calculate tab allocation based on work units.
        #
        # IMPORTANT: We call `num_open_for_context` again here instead of saving it at the beginning of
        # the function to avoid race conditions. Since we use an `await` when allocating the initial page
        # (or re-queueing the scrape job), it's possible some other task took up some space before our
        # code reaches this point. Essentially, storing immutable state for mutable properties in this system
        # across `await`s is a race condition.
        num_spaces_open = self.num_open_for_context(context_key)
        num_running_for_current_task = self.num_running_for_task(task_desc.scrape_task)

        work_units_left = existing_work_units or self._get_work_units_for_task(task_desc.scrape_task)
        
        # Use the scraper implementation's ideal units per tab
        ideal_units_per_tab = task_desc.scrape_task.scraper_impl.calculate_ideal_maximum_num_units_per_tab()
        
        max_tabs_for_count = len(work_units_left) // ideal_units_per_tab
        remainder = len(work_units_left) % ideal_units_per_tab
        if remainder > 0 and ideal_units_per_tab / remainder >= 0.3:
            max_tabs_for_count += 1

        num_wanted = max(
            0,
            min(len(self.tabs), max_tabs_for_count) - num_running_for_current_task,
        )
        num_to_allocate = min(num_wanted, num_spaces_open)

        if num_to_allocate > 0:
            # IMPORTANT: This reservation has to happen before async operations
            # in order to avoid race conditions.
            # Note: context_key and context_options were already computed at the start of this function
            reservation_list = self._reserve_n(num_to_allocate, context_key)

            pages = await asyncio.gather(*[
                create_page_with_context_generic(
                    scraper, task_desc.scrape_task, scraper_impl, self,
                    context_options,
                    self._captcha_solver,
                    reusing_page=res.tab_being_replaced.page if res.tab_being_replaced else None
                )
                for res in reservation_list
            ])

            for page_result, reservation in zip(pages, reservation_list):
                # Case 1: Complete failure
                if page_result is None:
                    print(f"{task_desc.scrape_task.id}: Skipping adding page - failed to allocate")
                    self._cancel_reservation(reservation)
                
                # Case 2: Page loaded but needs skip
                elif isinstance(page_result, SuccessNeedingSkip):
                    print(f"{task_desc.scrape_task.id}: Page skipped - {page_result.captcha_descriptor.variant_name_for_logs()}")
                    
                    # Record skip in task results
                    skip_result = GenericScrapeResult[JsonSerializableResult](
                        results=[],
                        error_msg=None,
                        total_found=0,
                        skip_reason=page_result.captcha_descriptor
                    )
                    task_desc.scrape_task.results.append(skip_result)
                    
                    # Cancel this reservation, but other tabs can continue
                    self._cancel_reservation(reservation)
                
                # Case 3: Success with usable page
                elif isinstance(page_result, SuccessWithPage):
                    self._fill_reservation(
                        reservation,
                        GenericScrapeTab(
                            task_desc=task_desc,
                            page=page_result.page,  # Extract page from wrapper
                            work_units_left=work_units_left,
                            scraper=scraper,
                        ),
                    )

            # Ensure at least one tab is running for this task
            if self.num_running_for_task(task_desc.scrape_task) == 0:
                await self.use_space_generic(
                    scraper, task_desc, existing_work_units, should_rebalance
                )

        if should_rebalance:
            await self._rebalance_generic(scraper, None)

    def _get_work_units_for_task(self, task: GenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType]) -> list[WorkUnit]:
        """Get the work units for a specific task from existing tabs."""
        for tab in self.tabs:
            if isinstance(tab, GenericScrapeTab) and tab.task_desc.scrape_task == task:
                return tab.work_units_left
        return []

    def _jobs_running(self) -> set[QueuedGenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType]]:
        return set(
            tab.task_desc
            for tab in self.tabs
            if isinstance(tab, GenericScrapeTab) and tab.is_active
        )

    async def _rebalance_generic(
        self,
        scraper: ScraperDetails,
        # This is a tuple instead of a full GenericScrapeTab to ensure we don't accidentally
        # try to update the page, since it's being torn down. These are the only details we
        # need to actually do a work handoff.
        rebalance_target: tuple[
            QueuedGenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType],
            list[WorkUnit],
        ] | None = None,
    ):
        if self.num_open_in_total() == 0:
            return

        if rebalance_target is not None:
            task_desc, remaining_units = rebalance_target
            asyncio.create_task(
                self.use_space_generic(
                    scraper,
                    task_desc,
                    existing_work_units=remaining_units,
                    should_rebalance=False,
                )
            )

        # Revisit currently running tasks to see if they need more tabs
        for running_task in self._jobs_running():
            asyncio.create_task(
                self.use_space_generic(
                    scraper,
                    running_task,
                    should_rebalance=False,
                )
            )

        # Process queued tasks
        queued_items = []
        for _ in range(self._queued.qsize()):
            queued_items.append(self._queued.get_nowait())

        for item in queued_items:
            asyncio.create_task(self.use_space_generic(scraper, item, should_rebalance=False))


def combine(lists: list[list]) -> list:
    """Combine multiple lists into a single list."""
    result = []
    for inner_list in lists:
        result += inner_list
    return result


def _construct_context_options(
    scraper: ScraperDetails,
    scraper_impl: ScrapeInterface
) -> BrowserContextOptions:
    profile_dir = scraper_impl.warmed_profile_dir_name()
    warmed_profile = load_warmed_profile_for_scraper(profile_dir)
    user_agent, locale, timezone_id = get_persona_from_profile_or_default(warmed_profile)
    
    # TODO: Implement intelligent proxy rotation system. Currently using first profile
    # for context reuse predictability. Future improvements:
    proxy_settings = scraper.proxy_config.profiles[0].to_proxy_settings()
    
    context_options: BrowserContextOptions = {
        "viewport": {"width": 1280, "height": 720},
        "proxy": proxy_settings,
        "user_agent": user_agent,
        "locale": locale,
        "timezone_id": timezone_id,
        "ignore_https_errors": True
    }
    
    return context_options


async def _get_options_for_page_creation(
    scraper: ScraperDetails,
    scraper_impl: ScrapeInterface,
    tab_manager: TabManager,
    reusing_page: PageDetails | None,
    context_options: BrowserContextOptions
) -> tuple[Page | None, ContextContainer]:
    if reusing_page is not None:
        # Reusing an existing page - skip context initialization
        page = reusing_page.instance
        assert isinstance(page, Page), "Dummy pages are never used for real page allocation."
        container = reusing_page.context_container
        return page, container
 
    # Add storage_state if we have a warmed profile
    profile_dir = scraper_impl.warmed_profile_dir_name()
    warmed_profile = load_warmed_profile_for_scraper(profile_dir)
    if warmed_profile and warmed_profile.storage_state:
        context_options["storage_state"] = warmed_profile.storage_state
    
    container = await tab_manager._context_pool.get_or_create(
        scraper.browser, context_options
    )
    return None, container


async def create_page_with_context_generic(
    scraper: ScraperDetails,
    task: GenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType],
    scraper_impl: ScrapeInterface[WorkUnit, JsonSerializableResult, SpecificArgsType],
    tab_manager: TabManager[WorkUnit, JsonSerializableResult, SpecificArgsType],
    context_options: BrowserContextOptions,
    captcha_solver: CaptchaSolverInterface,
    reusing_page: PageDetails | None = None
) -> PageInitSuccessUnion | None:
    """
    Generic version of page creation that works with any scraper implementation.
    
    Uses the scraper interface to build URLs, load profiles, and validate pages.
    """
    url_string = await scraper_impl.build_initial_url(task.args)
    
    if task.args.common.is_dry_run:
        print(f"Creating new page for {task.id}")
        await asyncio.sleep(0)

        if random.randint(1, 5) > 2:
            print(f"Simulating page creation failure for {task.id}")
            return None
        else:
            print(f"Finished creating page for {task.id}")
            return SuccessWithPage(page=PageDetails(
                instance=DummyPage(url_string),
                context_container=create_dummy_context_container()
            ))

    profile_dir = scraper_impl.warmed_profile_dir_name()
    warmed_profile = load_warmed_profile_for_scraper(profile_dir)
    
    if warmed_profile:
        print(f"Using existing warmed profile for {profile_dir}")
    else:
        print(f"No warmed profile found for {profile_dir}, will create new profile if needed")

    failed_attempts = 0
    captcha_detected_flag = False
    
    page: Page | None = None
    container: ContextContainer
 
    try:
      page, container = await _get_options_for_page_creation(
          scraper, scraper_impl, tab_manager, reusing_page, context_options
      )
    except:
      print(f"Failed to initialize options and context for page allocation in `create_page_with_context_generic` for task {task.id}: {traceback.format_exc()}")
      return None
    
    if reusing_page is not None:
        print(f"Reusing existing page for {task.id}")
    
    context: BrowserContext = container.context

    for attempt_num in range(10):
        if scraper.is_debug_mode:
            action = "Reusing" if reusing_page else "Creating new"
            print(f"{action} page with context {container.key_name_for_logs()}")

        try:
          if page is None:
            print(f"Creating new page for {task.id}")
            page = await context.new_page()
        except:
          print(f"Error allocating new page: {traceback.format_exc()}")
          return None
        
        try:
            timeout_progression = [10000, 15000, 20000]  # milliseconds
            timeout = timeout_progression[min(attempt_num, len(timeout_progression) - 1)]
            
            print(f"Attempt {attempt_num}: Using {timeout/1000}s timeout for page load")
            response: Response | None = await page.goto(url_string, wait_until="load", timeout=timeout)
            
            assert response is not None, "Response is None - this should only happen for special protocols (about:, data:, etc.)"
            print(f"Page loaded with HTTP status: {response.status}")
            
            # ALWAYS check for captcha first (captcha pages return HTTP 200)
            captcha_descriptor = await scraper_impl.detect_captcha(page)
            
            if captcha_descriptor is not None:
                print(f"CAPTCHA detected on attempt {attempt_num} (variant: {captcha_descriptor.variant_name_for_logs()}).")
                
                # Try automatic solving
                proxy_profile = scraper.proxy_config.profiles[0]
                solve_outcome = await solve_and_apply_captcha(
                    captcha_solver, captcha_descriptor, page, proxy_profile
                )
                
                match solve_outcome:
                    case SolveSuccess(solution):
                        print("Captcha solved automatically, probably - entering warming mode to verify")
                        captcha_descriptor = None
                        captcha_detected_flag = True
                    
                    case WillAlwaysFailEvenWithIntervention(captcha_descriptor=desc):
                        print("Captcha cannot be bypassed - skipping page")
                        return SuccessNeedingSkip(captcha_descriptor=desc)
                    
                    case FailedToSolve():
                        print("Automatic solving failed - falling back to profile warming")
                        captcha_detected_flag = True
                        failed_attempts += 1
            
            # No captcha detected - check if page is valid
            elif await scraper_impl.is_page_valid(page, response):
                # Save the latest version of the warmed profile. Doing this here might be
                # overkill - maybe only save it every N page loads?
                try:
                    updated_storage_state = await context.storage_state()
                    updated_profile = WarmedProfile(container.context_options, updated_storage_state)
                    save_warmed_profile_for_scraper(updated_profile, profile_dir)
                    print("Updated warmed profile with fresh session state")
                except Exception as e:
                    print(f"Warning: Could not update warmed profile: {e}")
                        
                return SuccessWithPage(page=PageDetails(
                    instance=page,
                    context_container=container
                ))
            
            # Page not valid and no captcha detected - close and try again
            else:
                await page.reload()
                failed_attempts += 1
            
        except PlaywrightTimeoutError:
            print(f'Error loading "{url_string}" for scrape ID {task.id} - attempt {attempt_num}: Request timed out.')
            failed_attempts += 1
        except PlaywrightError as e:
            error_message = str(e)

            for error_code in [
                "NS_ERROR_PROXY_CONNECTION_REFUSED",
                "ERR_PROXY_CONNECTION_FAILED",
                "ERR_TUNNEL_CONNECTION_FAILED",
                "ECONNREFUSED",
            ]:
                if error_code in error_message:
                    print(f'Error loading "{url_string}" for scrape ID {task.id} - attempt {attempt_num}: Proxy connection failed due to error code "{error_code}". TODO: implement proxy rotation when this happens. Full error message: {error_message}')
                    # TODO: Implement actual context/proxy rotation here.
                    failed_attempts = _MAX_FAILED_PAGE_CREATION_LOOP_ATTEMPTS
                    break
            
            print(f'Error loading "{url_string}" for scrape ID {task.id} - attempt {attempt_num}: Playwright error: {error_message}')
            failed_attempts += 1
        except Exception as e:
            print(f'Error loading "{url_string}" for scrape ID {task.id} - attempt {attempt_num}: Unexpected error: {str(e)}')
            failed_attempts += 1

        # Only enter warming mode if captcha detected
        should_start_warming: bool = captcha_detected_flag
        
        if should_start_warming:
            print("CAPTCHA detected. Entering profile warming mode.")
            print("Please solve any challenges in the browser window. Waiting up to 2 minutes...")
            
            # Warm using the existing page
            warming_success, warming_response = await warm_profile_interactive_generic(
                scraper, page, container, scraper_impl, captcha_detected_flag, profile_dir
            )
            
            if warming_success:
                print("Profile warming succeeded! Resuming normal headless operation...")
                
                # Use the response from warming if available
                if warming_response is not None:
                    response = warming_response
                
                warmed_profile = load_warmed_profile_for_scraper(profile_dir)
                captcha_detected_flag = False
                failed_attempts = 0
                
                # Return success with the existing page
                return SuccessWithPage(page=PageDetails(
                    instance=page,
                    context_container=container
                ))
            else:
                print("Profile warming failed or timed out.")
                break
        
        # Skip page after max failed attempts without captcha
        if failed_attempts >= _MAX_FAILED_PAGE_CREATION_LOOP_ATTEMPTS and not captcha_detected_flag:
            print(f"Page failed to load {failed_attempts} times without captcha - skipping")
            return None

    return None


async def warm_profile_interactive_generic(
    scraper: ScraperDetails, 
    page: Page,
    container: ContextContainer,
    scraper_impl: ScrapeInterface,
    captcha_detected_flag: bool,
    profile_dir: str
) -> tuple[bool, Response | None]:
    """
    Generic interactive profile warming that works with any scraper implementation.
    
    Uses the scraper interface for CAPTCHA detection and page validation
    instead of hardcoded Google Jobs logic.
    
    Args:
        scraper: ScraperDetails instance
        page: Existing page to warm in-place
        container: ContextContainer with the browser context being warmed
        scraper_impl: Scraper implementation for validation methods
        captcha_detected_flag: True if warming was triggered by captcha detection,
                               False if triggered by other validation failures
        profile_dir: Directory name for storing the warmed profile
    
    Returns:
        Tuple of (success, response):
        - success: True if warming succeeded, False if failed/timed out
        - response: Response object from reload if triggered, None otherwise
    """
    print("Entering interactive warming mode using existing page...")
    
    # Flag for triggering reload instead of polling
    should_refresh_instead_of_poll = [False]
    
    # Subscribe to warming solved notifications from other pages in same context
    def on_warming_solved():
        should_refresh_instead_of_poll[0] = True
        print("Received warming solved notification from another page")
    
    container.warming_solved_observable.subscribe(on_warming_solved)
    
    try:
        # Get the current response from the page
        # Note: We're already on the page that needs warming
        print(f"Warming page at current URL: {page.url}")
        
        # Get initial response for validation
        response = None  # We'll use the existing page state
        
        # Poll for page validity using scraper implementation
        print("Polling for page validity. Please solve any CAPTCHAs in the browser window...")
        
        # TODO: Handle late arrivals - if a page enters warming after another page
        # already solved the CAPTCHA, it should detect this immediately instead of
        # starting a full polling cycle. Could add a "recently_solved" timestamp or
        # flag to ContextContainer?
        
        max_polling_attempts = 40  # 40 attempts * 3 seconds = 2 minutes
        
        for poll_attempt in range(max_polling_attempts):
            try:
                # Check if another page solved the CAPTCHA
                if should_refresh_instead_of_poll[0]:
                    print("Another page solved CAPTCHA - reloading page...")
                    response = await page.reload(wait_until="load", timeout=30000)
                    should_refresh_instead_of_poll[0] = False
                    print("Page reloaded successfully after notification")
                
                # Check success based on why warming was triggered
                if captcha_detected_flag:
                    # Success means the captcha is now gone (it has been solved)
                    captcha_still_present = await scraper_impl.detect_captcha(page)
                    warming_succeeded = captcha_still_present is None
                    success_reason = "CAPTCHA has been solved"
                else:
                    # Success means the page is valid (it has been loaded successfully)
                    warming_succeeded = await scraper_impl.is_page_valid(page, response)
                    success_reason = "page became valid"
                
                if warming_succeeded:
                    print(f"Profile warming succeeded after {poll_attempt + 1} polling attempts! ({success_reason})")
                    
                    # Notify other warming pages in this context BEFORE any await
                    container.warming_solved_observable.notify()
                    container.warming_solved_observable.unsubscribe(on_warming_solved)
                    
                    # Save the warmed profile using scraper-specific directory
                    # Extract settings directly from the container
                    storage_state = await container.context.storage_state()
                    warmed_profile = WarmedProfile(container.context_options, storage_state)
                    save_warmed_profile_for_scraper(warmed_profile, profile_dir)
                    print(f"Warmed profile saved to {profile_dir}")
                    
                    return (True, response)
                    
            except Exception as e:
                if scraper.is_debug_mode:
                    print(f"Polling attempt {poll_attempt + 1} failed: {e}")
            
            # Wait 3 seconds before next poll
            await asyncio.sleep(3)
        
        # Timeout - provide specific failure reason
        if captcha_detected_flag:
            print("Profile warming timed out after 2 minutes - CAPTCHA still present")
        else:
            print("Profile warming timed out after 2 minutes - page still invalid")
        
        # Unsubscribe before returning
        container.warming_solved_observable.unsubscribe(on_warming_solved)
        return (False, None)
        
    except Exception as e:
        print(f"Error during profile warming: {e}")
        # Unsubscribe before returning
        container.warming_solved_observable.unsubscribe(on_warming_solved)
        return (False, None)


@dataclass
class CallbackInfo:
    scrape_uuid: UUID
    callback_url: str
    data: GeneralScrapeResponse
    on_send_finish: Callable[[], None]


@dataclass
class WebhookCount:
    in_progress: int

    def increment(self):
        self.in_progress += 1

    def get_decrement_func(self):
        def decr():
            self.in_progress -= 1

        return decr


async def capture_webhook_result_generic(
    webhook_queue: Queue[CallbackInfo],
    webhook_wait_count: WebhookCount,
    task: GenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType],
):
    """
    Generic webhook result capture that works with any scraper implementation.
    """
    assert task.args.common.callback_url is not None
    # Send to the intermediate callback if we've provided it. We'll assume the receiver will then
    # forward all results to the final callback_url in the expected format.
    initial_destination: str = (
        task.args.common.intermediate_callback_url or task.args.common.callback_url
    )

    webhook_queue.put_nowait(
        CallbackInfo(
            scrape_uuid=task.id,
            callback_url=initial_destination,
            data=await task.future,
            on_send_finish=webhook_wait_count.get_decrement_func(),
        )
    )


async def scrape_engine_task(
    scraper: ScraperDetails,
    tab_manager: TabManager[WorkUnit, JsonSerializableResult, SpecificArgsType],
    queue: PriorityQueue[GenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType]],
    webhook_queue: Queue[CallbackInfo],
    webhook_wait_count: WebhookCount,
):
    """
    Generic scraping engine task that works with any scraper implementation.
    
    This replaces the job-specific scrape_jobs_task with a generic version.
    """
    while True:
        task: GenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType] = await queue.get()

        # Is webhook, capture result
        if task.args.common.callback_url:
            webhook_wait_count.increment()
            asyncio.create_task(
                capture_webhook_result_generic(webhook_queue, webhook_wait_count, task)
            )

        # Space is reserved synchronously within use_space_generic. Awaiting here would mean
        # new scrape jobs are launched synchronously, so we just create a new task to ensure as
        # many as possible are queued concurrently.
        asyncio.create_task(
            tab_manager.use_space_generic(
                scraper=scraper, 
                task_desc=QueuedGenericScrapeTask(scrape_task=task, try_num=0)
            )
        )


async def allocate_initial_page_generic(
    scraper: ScraperDetails, 
    task: GenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType],
    scraper_impl: ScrapeInterface[WorkUnit, JsonSerializableResult, SpecificArgsType],
    tab_manager: TabManager[WorkUnit, JsonSerializableResult, SpecificArgsType],
    context_options: BrowserContextOptions,
    captcha_solver: CaptchaSolverInterface,
    reservation: TabReservation | None = None
) -> str | tuple[PageDetails, list[WorkUnit]]:
    """
    Generic initial page allocation that works with any scraper implementation.
    
    Uses the scraper interface to discover work units instead of hardcoded logic.
    """
    print(f"Allocating initial page for {task.id}")
    
    # Extract reused page from reservation if available
    reusing_page = None
    if reservation and reservation.tab_being_replaced:
        reusing_page = reservation.tab_being_replaced.page
        print(f"Will reuse page from tab at index {reservation.index}")
    
    page_result = await create_page_with_context_generic(
        scraper, task, scraper_impl, tab_manager, context_options, captcha_solver, reusing_page
    )

    try:
        # Case 1: Complete failure (None)
        if page_result is None:
            return "Unable to load initial page"
        
        # Case 2: Page loaded but needs skip
        if isinstance(page_result, SuccessNeedingSkip):
            print(f"Initial page skipped: {page_result.captcha_descriptor.variant_name_for_logs()}")
            
            # Record skip in task results
            skip_result = GenericScrapeResult[JsonSerializableResult](
                results=[],
                error_msg=None,
                total_found=0,
                skip_reason=page_result.captcha_descriptor
            )
            task.results.append(skip_result)
            
            # Resolve task immediately - can't discover work units if page is blocked
            task.resolve_future_success()
            
            # Return error to signal caller not to create tabs
            return f"Initial page skipped: {page_result.captcha_descriptor.variant_name_for_logs()}"
        
        # Case 3: Success with usable page
        if isinstance(page_result, SuccessWithPage):
            if page_result.page.has_dummy_page():
                # For dry runs, use the scraper implementation to generate dummy work units
                dummy_work_units = await scraper_impl.discover_work_units(page_result.page, task.args)
                return page_result.page, dummy_work_units
            
            assert isinstance(page_result.page.instance, Page)
            
            # Use scraper implementation to discover work units
            work_units = await scraper_impl.discover_work_units(page_result.page, task.args)
            
            return page_result.page, work_units
        
        # Should never reach here
        return "Unexpected page result type"
    except Exception as e:
        return f"{task.id} - Failed to allocate initial page. Trace: {traceback.format_exc()}"


def _is_success_status(http_status: int) -> bool:
    return http_status >= 200 and http_status < 300


async def _webhook_callback_task(callback_queue: Queue[CallbackInfo]):
    MAX_RETRIES: int = 3

    async with aiohttp.ClientSession() as session:
        while True:
            callback_info = await callback_queue.get()
            scrape_uuid: UUID = callback_info.scrape_uuid
            failure_status: int = 0
            failure_body: str = ""

            print(
                f'Beginning callback attempts for scrape {scrape_uuid}. URL = "{callback_info.callback_url}"'
            )
            try_num = 0  # Initialize try_num outside the try block
            try:
                for i in range(MAX_RETRIES):
                    try_num = i  # Update try_num for each attempt
                    print(f"Scrape {scrape_uuid} attempt {try_num}.")
                    async with session.post(
                        callback_info.callback_url,
                        json=callback_info.data.to_json(),
                        # Each attempt takes a maximum of 5 seconds
                        timeout=aiohttp.ClientTimeout(total=5),
                    ) as response:
                        if _is_success_status(response.status):
                            print(
                                f"Successfully sent callback for scrape {scrape_uuid}"
                            )
                            break
                        else:
                            print(
                                f"Failed to send callback for scrape (try {try_num}) {scrape_uuid}. Retrying..."
                            )
                            failure_status = response.status
                            failure_body = await response.text()
            except:
                print(
                    f'Failed to send callback for scrape {scrape_uuid} (try {try_num}) with exception:\n"{traceback.format_exc()}"'
                )
            finally:
                callback_info.on_send_finish()
                if failure_status != 0:
                    print(
                        f"Completely failed to send callback for scrape {scrape_uuid}: Code {failure_status} with body:\n{failure_body}"
                    )


class ScrapeQueueManager(Generic[WorkUnit, JsonSerializableResult, SpecificArgsType]):
    """
    Generic scrape queue manager that works with any scraper implementation.
    
    Manages the scraping queue, webhook callbacks, tab allocation, and task lifecycle
    for any type of scraper implementation.
    """
    
    _scraper: ScraperDetails
    _scrape_queue: PriorityQueue[GenericScrapeTask[WorkUnit, JsonSerializableResult, SpecificArgsType]]
    _webhook_callback_queue: Queue[CallbackInfo]
    _webhooks_waiting: WebhookCount
    _tab_manager: TabManager[WorkUnit, JsonSerializableResult, SpecificArgsType]
    _lock_count: int
    _captcha_solver: CaptchaSolverInterface

    def __init__(self, scraper: ScraperDetails, captcha_solver: CaptchaSolverInterface):
        self._scraper = scraper
        self._scrape_queue = PriorityQueue()
        self._webhook_callback_queue = Queue()
        self._webhooks_waiting = WebhookCount(0)
        self._tab_manager = TabManager(scraper.max_tabs, scraper.ideal_num_per_tab, captcha_solver)
        self._lock_count = 0
        self._captcha_solver = captcha_solver

    def increment_lock(self):
        self._lock_count += 1

    def decrement_lock(self):
        self._lock_count -= 1

    def public_scraper_metadata(self) -> dict[str, int | str]:
        return {
            "max_tabs": self._scraper.max_tabs,
            "ideal_num_per_tab": self._scraper.ideal_num_per_tab,
        }

    def status_dict(self) -> dict:
        return {
            "lock_count": self._lock_count,
            "tasks_queued": self._scrape_queue.qsize(),
            "webhook_callbacks_queued": self._webhook_callback_queue.qsize(),
            "any_tasks_running_or_queued": self._tab_manager.any_jobs_running_or_queued(),
            "webhook_wait_count": self._webhooks_waiting.in_progress,
        }

    def is_in_progress(self) -> bool:
        return (
            self._lock_count > 0
            or self._webhooks_waiting.in_progress > 0
            or self._scrape_queue.qsize() > 0
            or self._webhook_callback_queue.qsize() > 0
            or self._tab_manager.any_jobs_running_or_queued()
        )

    async def start_consumer(self):
        """Start the generic scraping engine consumer tasks."""
        await asyncio.gather(
            scrape_engine_task(
                self._scraper,
                self._tab_manager,
                self._scrape_queue,
                self._webhook_callback_queue,
                self._webhooks_waiting,
            ),
            _webhook_callback_task(self._webhook_callback_queue),
        )

    async def enqueue_scrape_generic(
        self,
        args: ArgumentsContainer[SpecificArgsType],
        scraper_impl: ScrapeInterface[WorkUnit, JsonSerializableResult, SpecificArgsType],
        scrape_id: UUID,
    ) -> Future[GeneralScrapeResponse]:
        """
        Enqueue a generic scraping task.
        
        Args:
            args: Task-specific arguments
            scraper_impl: The scraper implementation to use
            scrape_id: Unique identifier for this scrape
            
        Returns:
            Future that resolves to the scrape results
        """
        results_future = Future[GeneralScrapeResponse]()

        task = GenericScrapeTask(
            id=scrape_id,
                args=args,
            scraper_impl=scraper_impl,
                queued_at=datetime.now(),
            future=results_future,
                results=[],
        )

        await self._scrape_queue.put(task)

        if args.common.callback_url is None:
            return results_future
        
        # For webhook requests, return immediate response
        immediate_future = Future[GeneralScrapeResponse]()
        immediate_future.set_result(
            WebhookImmediateResponse(
                scrape_id=scrape_id,
                batch_id=args.common.batch_id,
                from_definition_id=args.common.from_definition_id,
            )
        )
        return immediate_future
