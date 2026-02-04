"""
Google Jobs scraper implementation.

This module contains the Google Jobs specific implementation of the
ScrapeInterface, handling job search, discovery, and extraction.
"""

import asyncio
import os
import random
from dataclasses import dataclass
from datetime import timedelta, datetime, timezone
from typing import Any
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse

from playwright.async_api import (
    Page,
    ElementHandle,
    Response,
    TimeoutError as PlaywrightTimeoutError,
)

from scraper_interface import ScrapeInterface, PageDetails
from scrapers.google_jobs_args import GoogleJobsSpecificArgs, parse_google_jobs_specific_args
from scraper_engine_args import ArgumentsContainer, GeneralScrapeArgs
from job_url_parts import GoogleJobsUrl, from_url_parts
from search_capabilities import QueryDetails, build_main_query_text
from common import is_domain_format

from selector_healing import HealingCoordinator, SelectorFailure, HealingStatus


async def wait_sec_range(min_wait: float, max_wait: float):
    offset = 100
    await asyncio.sleep(
        random.randint(int(min_wait * offset), int(max_wait * offset)) / offset
    )


@dataclass
class GoogleJobsWorkUnit:
    """
    A single Google Jobs work unit representing one job listing to scrape.
    
    Contains the href URL and vhid for deduplication and processing.
    """
    href: str
    vhid: str | None
    position: int  # Original position in the search results

PREVIEW_DIV_BASE_SELECTOR = '#Sva75c div[style*="display: block;"] c-wiz > div > div'


class GoogleJobsPageSelectors:
    """CSS selectors specific to Google Jobs pages."""
    
    # Job listing cards in the sidebar
    side_cards = "infinity-scrolling a[href^=\"https://www.google.com/search?\"]"
    
    # Main preview div where job details are displayed
    preview_div = PREVIEW_DIV_BASE_SELECTOR + ' > c-wiz:first-child > c-wiz > c-wiz'
    
    # Container and link for company domain extraction  
    preview_container_domain_container_div = PREVIEW_DIV_BASE_SELECTOR + ' > c-wiz:nth-child(2) > c-wiz > c-wiz'
    preview_container_domain_link = PREVIEW_DIV_BASE_SELECTOR + ' > c-wiz:nth-child(2) > c-wiz > c-wiz > a[href^="http"]'
    
    # Alternative preview div (fallback selector)
    preview_div_async = PREVIEW_DIV_BASE_SELECTOR + ' > c-wiz:first-child > c-wiz > c-wiz'
    
    # Container for search filters
    filters_container = 'h1 + [role="navigation"]'


class GoogleJobsPreviewSelectors:
    """CSS selectors for elements within the job preview div."""
    
    # Expander buttons to show more content
    preview_expander_buttons = '[jsaction^="click"] hr ~ div'
    
    # Job title
    job_title = "h1"
    
    # Company details (name and location separated by •)
    company_details = "h1 ~ div:first-of-type"
    
    # Job attributes (posted time, employment type, benefits, etc.)
    info_items = "h1 ~ div ~ div > div"
    
    # Job description sections
    description_span = "h3 ~ .hkXmid"
    inner_description_span = "h3 ~ .us2QZb"
    
    # Application links ("Apply on LinkedIn", etc.)
    apply_on_links = '[role="list"] > span > a'


_APPLICATION_SITE_PRIORITIES = ["linkedin", "indeed", "monster", "google jobs"]


async def _try_select_with_healing(
    root: Page | ElementHandle,
    page: Page,
    selector_from_root: str,
    selector_name_for_cache: str,
    healing_coordinator: HealingCoordinator | None,
    failure_context_explanation: str
) -> ElementHandle | None:
    """
    Query for a single element with automatic healing if selector fails.
    ONLY use for elements guaranteed to exist (job_title, description_span).
    """
    if healing_coordinator and healing_coordinator.has_healed_selector(selector_name_for_cache):
        healed = healing_coordinator.get_healed_selector(selector_name_for_cache)
        if healed:
            selector_from_root = healed
            print(f"Using previously healed selector for {selector_name_for_cache}: {selector_from_root}")
    
    element = await root.query_selector(selector_from_root)
    
    if element is not None:
        return element
    
    if not healing_coordinator:
        return None
    
    print(f"🔧 Element not found, attempting healing: {selector_name_for_cache}")
    
    failure = SelectorFailure(
        selector_name=selector_name_for_cache,
        selector_value=selector_from_root,
        failure_reason=failure_context_explanation,
        page_url=page.url,
        expected_count_range=(1, 1),  # Single element expected
        actual_count=0,
        timestamp=datetime.now(timezone.utc)
    )
    
    result = await healing_coordinator.attempt_healing(
        page,
        failure,
        expected_count_range=(1, 1),
        required_attributes=None  # Title/description don't need specific attributes
    )
    
    if result.status == HealingStatus.SUCCESS and result.healed_selector:
        print(f"Healing succeeded for {selector_name_for_cache}: {result.healed_selector}")
        # Try the healed selector on the root element
        return await root.query_selector(result.healed_selector)
    else:
        print(f"Healing failed for {selector_name_for_cache}: {result.failure_reason}")
        return None


@dataclass
class JobDetailsAttributes:
    job_type: list[str] | None = None
    posted_on: str | None = None  # ISO 8601 datetime string
    
    def to_json(self) -> dict:
        return {
            "job_type": self.job_type,
            "posted_on": self.posted_on,
        }


@dataclass
class JobDetails:
    """Details of a scraped job listing."""
    listing_url: str
    job_board_urls: list[str]
    title: str
    company_name: str
    company_location: str | None
    company_domain: str | None
    attributes: JobDetailsAttributes
    description: str | None

    def to_json(self) -> dict:
        return {
            "listing_url": self.listing_url,
            "job_board_urls": self.job_board_urls,
            "title": self.title,
            "company_name": self.company_name,
            "company_location": self.company_location,
            "company_domain": self.company_domain,
            "attributes": self.attributes.to_json(),
            "description": self.description,
        }


@dataclass
class ApplyOnData:
    """Data for job application links."""
    site_name: str
    listing_url: str


class GoogleJobsScraper(ScrapeInterface[GoogleJobsWorkUnit, JobDetails, GoogleJobsSpecificArgs]):
    """
    Google Jobs scraper implementation.
    
    Handles the specifics of searching for jobs on Google Jobs,
    discovering job listings, and extracting job details.
    
    Optionally supports LLM-powered selector healing when selectors break.
    Pass a HealingCoordinator instance to enable, or None to disable.
    """

    healing_coordinator: HealingCoordinator | None
    
    def __init__(self, healing_coordinator: HealingCoordinator | None):
        self.healing_coordinator = healing_coordinator
    
    def calculate_ideal_maximum_num_units_per_tab(self) -> int:
        """
        Google Jobs can efficiently process 25-50 job listings per tab.
        
        This is based on the current system's performance characteristics
        where each job requires clicking and waiting for preview to load.
        """
        return 25
    
    def warmed_profile_dir_name(self) -> str:
        """Google Jobs profiles are stored in the 'google-jobs' directory."""
        return "google-jobs"
    
    async def build_initial_url(self, args: ArgumentsContainer[GoogleJobsSpecificArgs]) -> str:
        """
        Build the Google Jobs search URL from the provided arguments.
        
        Constructs a URL with the appropriate query parameters for
        Google Jobs search including query, location, filters, etc.
        """
        # Type system now guarantees args is GoogleJobsScrapeArgs
        
        # Build the search query string
        query_string = build_main_query_text(
            QueryDetails(
                base_query=args.specific.query,
                location_name=args.specific.location,
                commitment_constraints=args.specific.commitment_list,
                date_posted_constraint=args.specific.posted_within,
                radius_constraint=args.specific.radius_key,
                industry=args.specific.industry,
            )
        )
        
        # Build URL query parameters
        query_params = {
            # 'q' is what goes in the search box
            "q": [query_string],
            # These parameters make Google display the jobs-specific page
            "udm": ["8"],
            "jbr": "sep0"
        }
        
        url = GoogleJobsUrl("https", "www.google.com", "search", query_params, fragment={})
        return url.to_encoded()
    
    async def is_page_valid(self, page: Page, response: Response | None) -> bool:
        """
        Check if the Google Jobs page loaded successfully.
        
        Validates that the page contains the expected Google Jobs interface
        elements and is ready for scraping.
        """
        try:
            # Check for the filters container which indicates a valid Google Jobs page
            filters_container = await self._find_filters_container(page)
            if filters_container is None:
                return False
            
            # Check for the udm parameter in URL (indicates jobs mode)
            current_url = page.url
            try:
                parsed_url = from_url_parts(current_url)
                udm_param = parsed_url.query.get("udm")
                return udm_param is not None
            except:
                return False
                
        except Exception:
            return False
    
    async def discover_work_units(self, initial_page: PageDetails, args: ArgumentsContainer[GoogleJobsSpecificArgs]) -> list[GoogleJobsWorkUnit]:
        """
        Discover all job listings on the Google Jobs page.
        
        Scrolls through the infinite scroll interface to find all job
        listings and returns them as work units for processing.
        """
        # Type system now guarantees args is GoogleJobsScrapeArgs
        
        # Handle dry run mode
        if args.common.is_dry_run or initial_page.has_dummy_page():
            # Return dummy work units for testing
            dummy_units = []
            for i in range(400):  # Simulate finding 400 jobs
                dummy_units.append(GoogleJobsWorkUnit(
                    href=f"https://google.com/jobs/dummy-{i}",
                    vhid=f"dummy-vhid-{i}",
                    position=i
                ))
            return dummy_units
        
        # Ensure we have a real page for scraping
        if not isinstance(initial_page.instance, Page):
            raise ValueError("Cannot discover work units from DummyPage outside of dry run mode")
            
        # Scroll to collect all job entries
        href_map = await self._scroll_and_collect_entries(initial_page.instance)
        
        # Convert to work units
        work_units = []
        for href, (position, _) in href_map.items():
            vhid = self._get_vhid(href, args)
            if vhid:  # Only include entries with valid vhid
                work_units.append(GoogleJobsWorkUnit(
                    href=href,
                    vhid=vhid,
                    position=position
                ))
        
        # Sort by original position
        work_units.sort(key=lambda unit: unit.position)
        
        return work_units
    
    async def process_work_unit(
        self, 
        page: PageDetails, 
        unit: GoogleJobsWorkUnit, 
        args: ArgumentsContainer[GoogleJobsSpecificArgs]
    ) -> JobDetails:
        """
        Process a single Google Jobs work unit to extract job details.
        
        Clicks on the job listing, waits for the preview to load,
        and extracts all relevant job information.
        """
        # Type system now guarantees args is GoogleJobsScrapeArgs
        
        # Handle dry run mode
        if args.common.is_dry_run or page.has_dummy_page():
            # Return dummy job details for testing
            return JobDetails(
                listing_url=unit.href,
                job_board_urls=[unit.href],
                title=f"Dummy Job {unit.position}",
                description=f"This is a dummy job description for position {unit.position}",
                company_name="Dummy Company",
                company_location="Dummy Location",
                company_domain="dummy.com",
                attributes=JobDetailsAttributes(job_type=["FULL_TIME"]),
            )
        
        # Ensure we have a real page for scraping
        if not isinstance(page.instance, Page):
            raise ValueError("Cannot process work unit from DummyPage outside of dry run mode")
            
        real_page = page.instance

        # Find the job card element
        card = await self._find_job_card_by_vhid(real_page, unit.vhid, args)
        assert card is not None, f'No matching job card found for vhid: {unit.vhid}'

        # Click the card and get the preview
        preview_div = await self._get_preview_div(real_page, card)
        assert preview_div is not None, f'Failed to retrieve preview for job: {unit.href}'

        # Expand any collapsible content
        expansion_successful = await self._expand_preview_content(preview_div)
        if not expansion_successful:
            raise PlaywrightTimeoutError("Failed to expand job preview content")

        element_timeout = 5000
        try:
            await real_page.locator(
                GoogleJobsPageSelectors.preview_container_domain_container_div
            ).wait_for(timeout=element_timeout, state="visible")
        except PlaywrightTimeoutError:
            element_timeout = 7000
            await real_page.locator(
                GoogleJobsPageSelectors.preview_container_domain_container_div
            ).wait_for(timeout=element_timeout, state="visible")

        domain_link_elem = await real_page.query_selector(
            GoogleJobsPageSelectors.preview_container_domain_link
        )

        # Extract job details
        job_details = await self._scrape_job_from_preview(
            real_page, preview_div, domain_link_elem
        )
        return job_details
    
    # Helper methods (implementation details)
    
    async def _find_filters_container(self, page: Page) -> ElementHandle | None:
        """Find the filters container that indicates a valid Google Jobs page."""
        for _attempt in range(50):
            filters_container = await page.query_selector(GoogleJobsPageSelectors.filters_container)
            if filters_container is not None:
                return filters_container
            await wait_sec_range(0.1, 0.1)
        return None
    
    async def _scroll_and_collect_entries(
        self, 
        page: Page, 
    ) -> dict[str, tuple[int, ElementHandle]]:
        """
        Scroll through Google Jobs infinite scroll and collect all job entries.
        
        Returns a mapping of href -> (position, element) for all found jobs.
        """
        await self._scroll_to_bottom(page)
        side_cards = await page.query_selector_all(GoogleJobsPageSelectors.side_cards)
        
        # Build href map
        href_map = {}
        for position, card in enumerate(side_cards):
            href = await card.get_attribute("href")
            assert href is not None
            href_map[href] = (position, card)
        
        return href_map
    
    async def _scroll_to_bottom(self, page: Page):
        """Scroll to the bottom of the Google Jobs page to load all results."""
        # These strings indicate we've reached the end of results
        page_end_strings = [
            "It looks like there aren\u2019t any \u2018Jobs\u2019 matches on this topic",
            "No more jobs match your exact search.",
            "It looks like there aren\u2019t many \u2018Jobs\u2019 matches on this topic",
        ]
        
        async def get_end_elem_count() -> int:
            counts = await asyncio.gather(*[
                page.get_by_text(end_str).count()
                for end_str in page_end_strings
            ])
            return sum(counts)
        
        # Keep scrolling until we see an end message
        while await get_end_elem_count() == 0:
            await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
            await wait_sec_range(0.1, 0.1)
    
    def _get_vhid(self, url: str, args: ArgumentsContainer[GoogleJobsSpecificArgs]) -> str | None:
        """
        Extract the vhid from a Google Jobs URL for deduplication.
        
        The vhid is used to uniquely identify jobs across page loads
        and is more stable than other URL parameters.
        """
        try:
            fixed_url = self._fix_malformed_url(url, args)
            if fixed_url is None:
                return None
            
            parsed_url = from_url_parts(fixed_url)
            vhid_list = parsed_url.fragment.get("vhid")
            return vhid_list[0] if vhid_list else None
        except:
            return None
    
    def _fix_malformed_url(self, url: str, args: ArgumentsContainer[GoogleJobsSpecificArgs]) -> str | None:
        """
        Fix malformed Google Jobs URLs by reconstructing missing 'q' parameter.
        
        Google Jobs sometimes returns URLs with empty 'q' parameters which
        break URL parsing. This reconstructs the query from the original args.
        """
        try:
            # Try parsing first to see if URL is already valid
            from_url_parts(url)
            return url  # URL is valid, return as-is
        except ValueError:
            # URL is malformed, try to fix it
            try:
                # Reconstruct the original query string
                query_string = build_main_query_text(
                    QueryDetails(
                        base_query=args.specific.query,
                        location_name=args.specific.location,
                        commitment_constraints=args.specific.commitment_list,
                        date_posted_constraint=args.specific.posted_within,
                        radius_constraint=args.specific.radius_key,
                        industry=args.specific.industry,
                    )
                )
                
                # Parse and fix the URL
                parsed = urlparse(url)
                query_params = parse_qs(parsed.query, strict_parsing=False)
                
                # Fix the 'q' parameter
                if 'q' in query_params:
                    q_values = query_params['q']
                    if not q_values or (len(q_values) == 1 and q_values[0] == ''):
                        query_params['q'] = [query_string]
                else:
                    query_params['q'] = [query_string]
                
                # Rebuild the URL
                new_query = urlencode(query_params, doseq=True)
                new_parsed = parsed._replace(query=new_query)
                return urlunparse(new_parsed)
                
            except Exception:
                return None
    
    async def _find_job_card_by_vhid(
        self,
        page: Page,
        vhid: str | None,
        args: ArgumentsContainer[GoogleJobsSpecificArgs],
    ) -> ElementHandle | None:
        """Find a job card element by its vhid."""
        if not vhid:
            return None
        
        # Get all job cards and find the one with matching vhid
        side_cards = await page.query_selector_all(GoogleJobsPageSelectors.side_cards)
        
        for card in side_cards:
            href = await card.get_attribute("href")
            assert href is not None
            fixed_href = self._fix_malformed_url(href, args)
            if fixed_href is None:
                continue
            if self._get_vhid_from_href(fixed_href) == vhid:
                return card
        
        return None
    
    def _get_vhid_from_href(self, href: str) -> str | None:
        """Extract vhid from href without needing args (simplified version)."""
        try:
            parsed_url = from_url_parts(href)
            vhid_list = parsed_url.fragment.get("vhid")
            return vhid_list[0] if vhid_list else None
        except:
            return None
    
    async def _get_preview_div(self, page: Page, card: ElementHandle) -> ElementHandle | None:
        """Click a job card and wait for the preview div to load."""
        result: ElementHandle | None = None

        for _ in range(2):
            if not await self._try_click(card, 5000):
                continue

            for _ in range(50):
                result = await page.query_selector(GoogleJobsPageSelectors.preview_div)
                if result is not None:
                    return result
                await wait_sec_range(0.1, 0.1)

            for _ in range(50):
                result = await page.query_selector(
                    GoogleJobsPageSelectors.preview_div_async
                )
                if result is not None:
                    return result
                await wait_sec_range(0.1, 0.1)
        
        return None
    
    async def _try_click(self, elem: ElementHandle, timeout_ms: float) -> bool:
        try:
            await elem.click(timeout=timeout_ms)
            return True
        except PlaywrightTimeoutError:
            return False

    async def _expand_preview_content(self, preview_div: ElementHandle) -> bool:
        """Expand any collapsible content in the job preview."""
        expanders = await preview_div.query_selector_all(
            GoogleJobsPreviewSelectors.preview_expander_buttons
        )

        expansion_failed = False

        for expander in expanders:
            if await expander.is_visible():
                click_failed = True
                for _ in range(3):
                    if await self._try_click(expander, 3000):
                        click_failed = False
                        break
                if click_failed:
                    expansion_failed = True
                await wait_sec_range(0.4, 1.1)

        return not expansion_failed
    
    async def _scrape_job_from_preview(
        self,
        page: Page,
        preview_div: ElementHandle,
        domain_link_elem: ElementHandle | None,
    ) -> JobDetails:
        """Extract job details from the loaded preview div."""
        # Extract the listing URL from the page
        listing_url = page.url
        # Extract job title (with healing)
        title_elem = await _try_select_with_healing(
            root=preview_div,
            page=page,
            selector_from_root=GoogleJobsPreviewSelectors.job_title,
            selector_name_for_cache="job_title",
            healing_coordinator=self.healing_coordinator,
            failure_context_explanation="Job title h1 element missing in loaded job preview"
        )
        assert title_elem is not None, "Could not find job title element even after healing"
        title = await title_elem.inner_text()
        assert title is not None, "Job title is empty"

        # Extract company details (name and location)
        company_details_elem = await preview_div.query_selector(
            GoogleJobsPreviewSelectors.company_details
        )
        assert company_details_elem is not None, "Could not find company details element"
        company_details_text = await company_details_elem.inner_text()
        assert company_details_text is not None, "Company details text is empty"

        # Split company name and location (separated by •)
        company_details = company_details_text.split("\u2022")

        # Extract job attributes (employment type, posted date, etc.)
        info_item_list: list[ElementHandle] = await preview_div.query_selector_all(
            GoogleJobsPreviewSelectors.info_items
        )
        job_attributes = JobDetailsAttributes()

        for info_item in info_item_list:
            info_text = await info_item.inner_text()
            if info_text is None:
                continue

            self._parse_and_assign_attribute(info_text, job_attributes)

        # Extract job description (with healing)
        description = ""
        description_span = await _try_select_with_healing(
            root=preview_div,
            page=page,
            selector_from_root=GoogleJobsPreviewSelectors.description_span,
            selector_name_for_cache="description_span",
            healing_coordinator=self.healing_coordinator,
            failure_context_explanation="Job description span with class 'hkXmid' not found in preview"
        )
        if description_span:
            desc_text = await self._text_content_or_none(description_span)
            if desc_text:
                description = desc_text
        inner_description_span = await preview_div.query_selector(
            GoogleJobsPreviewSelectors.inner_description_span
        )
        if inner_description_span:
            inner_desc_text = await self._text_content_or_none(inner_description_span)
            if inner_desc_text:
                description += " " + inner_desc_text

        # Process company location
        company_location: str | None = None
        if len(company_details) >= 2:
            company_location = company_details[1].strip()
            checking_location_name = company_location.lower()

            if checking_location_name == "anywhere":
                company_location = "REMOTE"
            elif checking_location_name.startswith("via "):
                # "via " means we got a job board name instead of location
                company_location = None

        # Extract application URLs
        most_relevant_url, all_job_board_urls = await self._scrape_most_relevant_job_url(
            listing_url, preview_div
        )

        company_domain = None
        if domain_link_elem is not None:
            company_domain = await self._get_company_domain(domain_link_elem)

        return JobDetails(
            listing_url=most_relevant_url.listing_url,
            job_board_urls=sorted([url.listing_url for url in all_job_board_urls]),
            title=title,
            description=description if description.strip() else None,
            company_name=company_details[0].strip(),
            company_location=company_location,
            company_domain=company_domain,
            attributes=job_attributes,
        )
    
    # Additional helper methods for job extraction
    
    async def _text_content_or_none(self, elem: ElementHandle | None) -> str | None:
        """Get text content from element, returning None if element is None."""
        if elem is None:
            return None
        return await elem.inner_text()
    
    def _parse_and_assign_attribute(self, raw_info_str: str, attributes: JobDetailsAttributes) -> None:
        """
        Parse job info text to extract structured attributes.
        
        Handles employment type, posted date, and other job attributes.
        """
        info = raw_info_str.lower().strip()

        # Job type keywords mapping
        job_type_keywords = {
            "full-time": "FULL_TIME",
            "part-time": "PART_TIME",
            "contractor": "CONTRACT",
            "temp work": "TEMPORARY",
            "internship": "INTERNSHIP",
        }

        # Check for job commitment types
        if any(keyword in info for keyword in job_type_keywords.keys()):
            result = []
            for keyword, job_type in job_type_keywords.items():
                if keyword in info:
                    result.append(job_type)
            attributes.job_type = result
            return

        # Check for posted date ("X hours/days/months ago")
        if info.endswith("ago"):
            now = datetime.now(timezone.utc)
            
            time_keywords = {
                "hour": lambda n: timedelta(hours=n),
                "day": lambda n: timedelta(days=n),
                "month": lambda n: timedelta(days=n * 30),  # Approximate
            }
            
            for keyword, make_timedelta in time_keywords.items():
                if keyword in info:
                    try:
                        # Extract the number (first word)
                        quantity_str = info.split()[0]
                        quantity = int(quantity_str)
                        posted_at = now - make_timedelta(quantity)
                        attributes.posted_on = posted_at.isoformat()
                        return
                    except (ValueError, IndexError):
                        continue
    
    async def _scrape_most_relevant_job_url(
        self, 
        listing_url: str, 
        preview_div: ElementHandle
    ) -> tuple[ApplyOnData, list[ApplyOnData]]:
        """
        Extract application URLs from job preview, prioritizing by site preference.
        """
        link_elems = await preview_div.query_selector_all(
            GoogleJobsPreviewSelectors.apply_on_links
        )
        
        link_info_list = await asyncio.gather(
            *[self._extract_application_site_info(elem) for elem in link_elems]
        )

        link_info_list.append(ApplyOnData(site_name="google jobs", listing_url=listing_url))

        filtered_list = [info for info in link_info_list if info is not None]
        filtered_list.sort(
            reverse=True,
            key=lambda info: self._get_priority_for_site(info.site_name)
        )

        return (filtered_list[0], filtered_list)
    
    async def _extract_application_site_info(
        self, 
        link_elem: ElementHandle
    ) -> ApplyOnData | None:
        """Extract site name and URL from an application link element."""
        text = await link_elem.inner_text()
        if text is None:
            return None

        text = text.lower().strip()

        if not text.startswith("apply"):
            return None

        search_str = " on "
        on_index = text.index(search_str)
        assert on_index >= 0

        application_url = await link_elem.get_attribute("href")
        assert application_url is not None

        return ApplyOnData(
            site_name=text[on_index + len(search_str):],
            listing_url=application_url
        )
    
    def _get_priority_for_site(self, site_name: str) -> int:
        """Get priority score for job application sites (higher = better)."""
        try:
            return len(site_name) - _APPLICATION_SITE_PRIORITIES.index(site_name)
        except ValueError:
            return -1  # Unknown sites get lowest priority
    
    async def _get_company_domain(self, domain_link_elem: ElementHandle) -> str | None:
        """Extract company domain from domain link element."""
        maybe_domain = await domain_link_elem.get_attribute("title")
        
        if not maybe_domain:
            return None

        maybe_domain = maybe_domain.strip()

        # Check if it looks like a domain
        if is_domain_format(maybe_domain):
            return maybe_domain.lower()
        return None
    
    def parse_impl_specific_args(self, data: Any, common_args: GeneralScrapeArgs) -> ArgumentsContainer[GoogleJobsSpecificArgs]:
        """
        Parse Google Jobs specific arguments and return an ArgumentsContainer.
        
        This method parses only Google Jobs specific fields and combines them
        with the already-parsed general engine arguments.
        
        Args:
            data: JSON request data
            common_args: Already-parsed general engine arguments
            
        Returns:
            ArgumentsContainer with common args and Google Jobs specific args
        """
        specific_args = parse_google_jobs_specific_args(data)
        return ArgumentsContainer(common=common_args, specific=specific_args)
