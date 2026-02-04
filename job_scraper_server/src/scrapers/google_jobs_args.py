"""
Google Jobs specific scraper arguments.

This module defines the arguments specific to Google Jobs scraping,
containing only Google Jobs specific parameters (no inheritance).
"""

from dataclasses import dataclass
from typing import Any, TypeVar, Optional, Tuple

# Import shared utilities and base class
from scraper_engine_args import value_or_throw, optional_item
from search_capabilities import EMPLOYMENT_CONSTRAINTS, DATE_POSTED_CONSTRAINTS

T = TypeVar("T")
Result = Tuple[Optional[T], Optional[str]]


def _transform_for_commitment(commitment_in: str) -> str:
    """Transform commitment string to standardized format."""
    return commitment_in.lower().replace(" ", "-").replace("_", "-")


def get_commitment_list(data: Any) -> Result[list[str]]:
    """Extract and validate commitment list from request data."""
    if not "commitment" in data:
        return [], None

    commitment_list = data["commitment"]
    if not isinstance(commitment_list, list):
        return None, "commitment must be specified as a list of strings."
    for maybe_str in commitment_list:
        if not isinstance(maybe_str, str):
            return None, f"commitment item '{maybe_str}' is not a string."

        if _transform_for_commitment(maybe_str) not in EMPLOYMENT_CONSTRAINTS:
            return None, f'"{maybe_str}" is not a valid commitment value.'
    return [
        _transform_for_commitment(commitment_str) for commitment_str in commitment_list
    ], None


def get_location(data: Any) -> Result[str]:
    """Extract location from request data."""
    if not "location" in data:
        return "United States", None
    location = data["location"]
    if not isinstance(location, str):
        return None, "location must be a string, but isn't."
    return location, None


def get_posted_within_key(data: Any) -> Result[str]:
    """Extract posted_within filter from request data."""
    if not "posted_within" in data:
        return (
            None,
            "Must specify 'posted_within' string in order to filter results by recency.",
        )
    posted_within = data["posted_within"]
    if (
        not isinstance(posted_within, str)
        or posted_within not in DATE_POSTED_CONSTRAINTS
    ):
        return None, 'Given value for "posted_within" is invalid.'
    return posted_within, None


def get_searching_for(data: Any) -> Result[str]:
    """Extract search query from request data."""
    if not "searching_for" in data:
        return (
            None,
            'Must specify a "searching_for" string. Example: "Frontend web developer"',
        )
    searching_for = data["searching_for"]
    if not isinstance(searching_for, str):
        return None, '"searching_for" must be a string, but isn\'t.'
    return searching_for, None


def get_distance_from_location(data: Any) -> Result[str]:
    """Extract distance/radius filter from request data."""
    if not "distance_from_location" in data:
        return "anywhere", None
    distance_from_location = data["distance_from_location"]
    if not isinstance(distance_from_location, str):
        return None, '"distance_from_location" must be a string, but isn\'t'
    return distance_from_location, None


def get_industry_name(data: Any) -> Result[str]:
    """Extract industry filter from request data."""
    return optional_item(data, "industry", str)


@dataclass
class GoogleJobsSpecificArgs:
    """
    Arguments specific to Google Jobs scraping only.
    
    Contains only Google Jobs specific parameters like query terms,
    location, employment type filters, etc. Does not inherit from
    GeneralScrapeArgs - uses composition instead.
    """
    
    # Job search specific fields
    query: str  # The job search query (e.g., "software engineer")
    posted_within: str  # Date filter (e.g., "week", "month")
    commitment_list: list[str]  # Employment types (e.g., ["full-time", "part-time"])
    location: str  # Location to search (e.g., "San Francisco, CA")
    radius_key: str  # Search radius (e.g., "25mi", "anywhere")
    industry: str | None  # Industry filter (optional)
    limit: int  # Maximum number of results to return


def parse_google_jobs_specific_args(data: Any) -> GoogleJobsSpecificArgs:
    """
    Parse Google Jobs specific arguments from JSON request data.
    
    This function only parses Google Jobs specific fields, not general
    engine arguments. The general arguments are handled separately.
    
    Args:
        data: JSON request data
        
    Returns:
        GoogleJobsSpecificArgs instance
        
    Raises:
        ValueError: If required fields are missing or invalid
    """
    # Parse Google Jobs specific fields only
    commitment_list: list[str] = value_or_throw(get_commitment_list(data))
    location: str = value_or_throw(get_location(data))
    posted_within_key: str = value_or_throw(get_posted_within_key(data))
    searching_for: str = value_or_throw(get_searching_for(data))
    radius_key: str = value_or_throw(get_distance_from_location(data))
    
    # Parse optional Google Jobs fields
    industry, industry_issue = get_industry_name(data)
    if industry_issue is not None:
        raise ValueError(industry_issue)

    return GoogleJobsSpecificArgs(
        query=searching_for,
        posted_within=posted_within_key,
        commitment_list=commitment_list,
        location=location,
        radius_key=radius_key,
        industry=industry,
        limit=0,  # Default limit
    )