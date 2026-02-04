"""
Abstract interface for scraper implementations.

This module defines the contract between the scraping engine and specific
scraper implementations (Google Jobs, content scraping, etc.).
"""

from abc import ABC, abstractmethod
from typing import Generic, TypeVar, Any, Protocol, TYPE_CHECKING
from playwright.async_api import Page, Response, ElementHandle, BrowserContext
from dataclasses import dataclass
from enum import Enum

from scraper_engine_args import GeneralScrapeArgs, ArgumentsContainer
from scraper_engine_context_pool import ContextContainer
from captcha_detection import (
    CaptchaDescriptor,
    detect_captcha_generic,
)
from common import JsonSerializable


# Type variables for generic scraper implementations
WorkUnit = TypeVar('WorkUnit')
JsonSerializableResult = TypeVar('JsonSerializableResult', bound=JsonSerializable)
SpecificArgsType = TypeVar('SpecificArgsType')


@dataclass
class DummyPage:
    url: str


@dataclass
class PageDetails:
    instance: Page | DummyPage
    context_container: ContextContainer

    def has_dummy_page(self) -> bool:
        return isinstance(self.instance, DummyPage)
    
    @property
    def context(self) -> BrowserContext:
        """Get the browser context from the container."""
        return self.context_container.context
    
    @property
    def context_key(self) -> str:
        """Get the context key from the container."""
        return self.context_container.context_key


# Type alias removed - now using ArgumentsContainer composition


class ScrapeInterface(ABC, Generic[WorkUnit, JsonSerializableResult, SpecificArgsType]):
    """
    Abstract interface that all scraper implementations must implement.
    
    This defines the contract between the scraping engine and specific
    scraper implementations. The engine handles browser management, tab
    allocation, and work distribution, while implementations handle the
    specifics of discovering work and processing individual units.
    """
    
    @abstractmethod
    async def discover_work_units(self, initial_page: PageDetails, args: ArgumentsContainer[SpecificArgsType]) -> list[WorkUnit]:
        """
        Discover all work units from the initial page load.
        
        This method is called once per scraping task to determine how much
        work needs to be done. The engine uses the count of work units to
        allocate the appropriate number of tabs.
        
        Args:
            initial_page: The loaded initial page for this scraping task
            args: Task-specific arguments for this scrape
            
        Returns:
            List of work units to be processed. Each unit represents one
            atomic piece of work that can be processed independently.
            
        Examples:
            - Google Jobs: List of job listing URLs to scrape
            - Content Scraper: Single unit representing the page itself
            - E-commerce: List of product IDs to scrape
        """
        pass
    
    @abstractmethod
    async def process_work_unit(
        self, 
        page: PageDetails, 
        unit: WorkUnit, 
        args: ArgumentsContainer[SpecificArgsType]
    ) -> JsonSerializableResult:
        """
        Process a single unit of work and return the result.
        
        This method is called for each work unit discovered by discover_work_units().
        It should extract the relevant data from the page and return a structured result.
        
        Args:
            page: Browser page to use for processing
            unit: The specific work unit to process
            args: Task-specific arguments for this scrape
            
        Returns:
            Structured result data for this work unit
        """
        pass
    
    @abstractmethod
    def calculate_ideal_maximum_num_units_per_tab(self) -> int:
        """
        Calculate the ideal maximum number of work units per tab.
        
        This is used by the engine's tab allocation algorithm to determine
        how many tabs to create for a given amount of work. Higher values
        mean fewer tabs but more work per tab.
        
        Returns:
            Ideal maximum number of work units that should be processed per tab
            
        Examples:
            - Google Jobs: 25-50 (many small units, can batch efficiently)
            - Content Scraper: 1 (single page, needs dedicated tab)
            - Heavy processing: 5-10 (fewer units per tab to avoid timeouts)
        """
        pass
    
    @abstractmethod
    def warmed_profile_dir_name(self) -> str:
        """
        Get the directory name for storing warmed profiles for this scraper.
        
        Profiles are stored in private_config/warmed_profiles/{dir_name}/
        This allows different scrapers to maintain separate profile stores
        to avoid cross-contamination.
        
        Returns:
            Directory name for this scraper's profiles (no slashes)
            
        Examples:
            - Google Jobs: "google-jobs"
            - Content Scraper: "general-scraping"
            - E-commerce: "ecommerce-scraping"
        """
        pass
    
    async def detect_captcha(self, page: Page) -> CaptchaDescriptor | None:
        """
        Check if the page has a CAPTCHA or requires human interaction.
        
        This is used during the profile warming process to determine if
        the page needs human intervention before it can be scraped.
        
        Args:
            page: Browser page to check for CAPTCHAs
            
        Returns:
            CaptchaDescriptor with variant information if CAPTCHA detected,
            None if page appears normal
        """
        return await detect_captcha_generic(page)
    
    @abstractmethod
    async def is_page_valid(self, page: Page, response: Response | None) -> bool:
        """
        Check if the page loaded successfully and is ready for scraping.
        
        This is used both during initial page loading and after profile
        warming to verify that the page is in a scrapeable state.
        
        Args:
            page: Browser page to validate
            
        Returns:
            True if page is valid and ready for scraping, False otherwise
        """
        pass
    
    @abstractmethod
    async def build_initial_url(self, args: ArgumentsContainer[SpecificArgsType]) -> str:
        """
        Build the initial URL to navigate to for this scraping task.
        
        This constructs the URL that will be loaded in the initial page
        before work discovery begins. The URL should be built from the
        task arguments.
        
        Args:
            args: Task-specific arguments containing URL parameters
            
        Returns:
            Complete URL to navigate to
            
        Examples:
            - Google Jobs: Construct search URL with query parameters
            - Content Scraper: Return the target URL directly
            - E-commerce: Build category or search URL
        """
        pass
    
    @abstractmethod
    def parse_impl_specific_args(self, data: Any, common_args: GeneralScrapeArgs) -> ArgumentsContainer[SpecificArgsType]:
        """
        Parse implementation-specific arguments and return an ArgumentsContainer.
        
        This method allows each scraper implementation to define its own
        argument parsing logic while reusing the centralized general argument
        parsing from the engine.
        
        Args:
            data: JSON request data
            common_args: Already-parsed general engine arguments
            
        Returns:
            ArgumentsContainer with common args and implementation-specific args
            
        Examples:
            - Google Jobs: Parse query, location, filters, etc.
            - Content Scraper: Parse target URL, extraction options, etc.
        """
        pass


