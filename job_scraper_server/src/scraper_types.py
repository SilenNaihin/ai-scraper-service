"""
Generic type definitions for the scraping engine.

This module contains the generic response types and base classes that
work with any scraper implementation.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Generic, Any
from uuid import UUID

# Import shared type variables and protocol from scraper_interface
from scraper_interface import JsonSerializableResult


class GeneralScrapeResponse(ABC):
    """
    Abstract base class for all scrape responses.
    
    This is the common interface that both success and failure responses
    implement, allowing the engine to handle them uniformly.
    """
    
    @abstractmethod
    def is_error(self) -> bool:
        """Return True if this represents an error response."""
        pass

    @abstractmethod
    def to_json(self) -> dict:
        """Convert the response to a JSON-serializable dictionary."""
        pass


@dataclass
class GeneralScrapeSuccess(GeneralScrapeResponse, Generic[JsonSerializableResult]):
    """
    Generic success response for scraping operations.
    
    This replaces the job-specific OnDemandScrapeSuccess and can work
    with any result type from any scraper implementation.
    """
    
    results: list[JsonSerializableResult]
    scrape_id: UUID
    batch_id: str | None
    from_definition_id: int | None
    custom_data: dict[str, Any] | None
    total_work_units_found: int
    num_work_units_successfully_processed: int
    num_work_units_skipped: int
    
    # This should be defined if the scrape job was provided an intermediate callback URL.
    # In this case, the results will be sent to the intermediate URL. Then the server/process
    # which receives results at that URL will eventually forward data to this final destination
    # callback URL.
    callback_url: str | None
    skip_message: str | None = None

    def is_error(self) -> bool:
        return False

    def _get_response_type(self) -> str:
        """
        Determine response type based on skip status.
        
        Returns "success_skipped" if all work units were skipped,
        otherwise returns "success".
        """
        if self.num_work_units_skipped > 0 and self.num_work_units_successfully_processed == 0:
            return "success_skipped"
        return "success"

    def to_json(self) -> dict:
        """
        Convert to JSON dictionary.
        
        The JsonSerializableResult type constraint guarantees that all results
        have a to_json() method, so we can safely call it.
        """
        return {
            "type": self._get_response_type(),
            "results": [result.to_json() for result in self.results],
            "scrape_id": str(self.scrape_id),
            "batch_id": self.batch_id,
            "from_definition_id": self.from_definition_id,
            "custom_data": self.custom_data,
            "callback_url": self.callback_url,
            "total_work_units_found": self.total_work_units_found,
            "num_work_units_successfully_processed": self.num_work_units_successfully_processed,
            "num_work_units_skipped": self.num_work_units_skipped,
            "skip_message": self.skip_message,
        }


@dataclass
class GeneralScrapeFailure(GeneralScrapeResponse):
    """
    Generic failure response for scraping operations.
    
    This replaces the job-specific OnDemandScrapeFailure and works
    with any scraper implementation.
    """
    
    message: str
    scrape_id: UUID
    batch_id: str | None
    from_definition_id: int | None
    custom_data: dict[str, Any] | None

    # This should be defined if the scrape job was provided an intermediate callback URL.
    # In this case, the results will be sent to the intermediate URL. Then the server/process
    # which receives results at that URL will eventually forward data to this final destination
    # callback URL.
    callback_url: str | None

    def is_error(self) -> bool:
        return True

    def to_json(self) -> dict:
        return {
            "type": "error",
            "scrape_id": str(self.scrape_id),
            "message": self.message,
            "batch_id": self.batch_id,
            "from_definition_id": self.from_definition_id,
            "custom_data": self.custom_data,
            "callback_url": self.callback_url,
        }


@dataclass
class WebhookImmediateResponse(GeneralScrapeResponse):
    """
    Immediate response for webhook-based scraping requests.
    
    This is returned immediately when a scraping request is queued
    for asynchronous processing via webhook callback.
    """
    
    scrape_id: UUID
    batch_id: str | None
    from_definition_id: int | None

    def is_error(self) -> bool:
        return False

    def to_json(self) -> dict:
        return {
            "type": "webhook",
            "scrape_id": str(self.scrape_id),
            "batch_id": self.batch_id,
            "from_definition_id": self.from_definition_id,
        }


@dataclass
class ScraperEngineError(Exception):
    """
    Exception type for internal scraper engine errors.
    
    This is used for errors that occur within the engine itself,
    separate from scraper implementation errors.
    """
    
    message: str
    scrape_id: UUID | None = None
    
    def __str__(self) -> str:
        if self.scrape_id:
            return f"Scraper Engine Error (ID: {self.scrape_id}): {self.message}"
        return f"Scraper Engine Error: {self.message}"


# Type aliases for common response patterns
ScrapeResponse = GeneralScrapeSuccess[JsonSerializableResult] | GeneralScrapeFailure
WebhookResponse = WebhookImmediateResponse
