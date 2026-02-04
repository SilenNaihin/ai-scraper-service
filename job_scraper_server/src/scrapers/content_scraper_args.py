"""
Content scraper specific arguments.

This module defines the arguments specific to content scraping,
containing only content scraper specific parameters (no inheritance).
"""

from dataclasses import dataclass
from typing import Any, TypeVar, Optional, Tuple
from urllib.parse import ParseResult, urlparse

# Import shared utilities and base class
from scraper_engine_args import value_or_throw, optional_item

T = TypeVar("T")
Result = Tuple[Optional[T], Optional[str]]


def _parse_url_with_scheme(url: str) -> Tuple[str, ParseResult]:
    parsed = urlparse(url)

    # urlparse puts the domain in `path` if no schema is provided.
    needs_scheme: bool = bool(parsed.path and not parsed.netloc)

    # If we have a domain but no scheme, prepend https://
    if not parsed.scheme and needs_scheme:
        print("reached here - has netloc, no scheme")
        fixed_url = f"https://{url}"
        return fixed_url, urlparse(fixed_url)
    
    return url, parsed


def get_url(data: Any) -> Result[str]:
    """Extract and validate target URL from request data."""
    if "url" not in data:
        return None, 'Must specify a "url" string. Example: "https://example.com"'
    
    url = data["url"]
    if not isinstance(url, str):
        return None, '"url" must be a string, but isn\'t.'
    
    # Basic URL validation
    try:
        fixed_url, parsed = _parse_url_with_scheme(url)
        
        if not parsed.scheme or not parsed.netloc:
            return None, 'URL must be a valid HTTP/HTTPS URL with scheme and domain.'
        if parsed.scheme not in ['http', 'https']:
            return None, 'URL must use HTTP or HTTPS scheme.'

        return fixed_url, None
    except Exception as e:
        return None, f'Invalid URL format: {str(e)}'


@dataclass
class ContentSpecificArgs:
    """
    Arguments specific to content scraping only.
    
    Contains only content scraper specific parameters like target URL.
    Does not inherit from GeneralScrapeArgs - uses composition instead.
    """
    
    # Content scraping specific fields
    url: str  # The target URL to scrape


def parse_content_specific_args(data: Any) -> ContentSpecificArgs:
    """
    Parse content scraper specific arguments from JSON request data.
    
    This function only parses content scraper specific fields, not general
    engine arguments. The general arguments are handled separately.
    
    Args:
        data: JSON request data
        
    Returns:
        ContentSpecificArgs instance
        
    Raises:
        ValueError: If required fields are missing or invalid
    """
    # Parse content scraper specific fields only
    url: str = value_or_throw(get_url(data))
    
    return ContentSpecificArgs(url=url)
