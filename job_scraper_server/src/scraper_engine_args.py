"""
Engine-level argument parsing utilities and base argument types.

This module contains the shared argument parsing utilities that can be reused
by all scraper implementations, as well as the base GeneralScrapeArgs class
that defines common fields across all scrapers.
"""

from dataclasses import dataclass
from typing import Any, Type, TypeVar, Optional, Tuple, Generic

T = TypeVar("T")
SpecificArgsType = TypeVar("SpecificArgsType")
Result = Tuple[Optional[T], Optional[str]]


def value_or_throw(return_value: Result[T]) -> T:
    """
    Extract value from Result tuple or raise ValueError with error message.
    
    Args:
        return_value: Tuple of (value, error_message)
        
    Returns:
        The value if present
        
    Raises:
        ValueError: If value is None, using the error message
    """
    value, err_message = return_value
    if value is None:
        raise ValueError(err_message)
    return value


def optional_item(data: Any, key: str, expected_type: Type[T]) -> Result[T]:
    """
    Extract optional item from data dictionary with type checking.
    
    Args:
        data: Dictionary to extract from
        key: Key to look for
        expected_type: Expected type of the value
        
    Returns:
        Result tuple of (value, error_message)
    """
    if key in data and data[key] is not None:
        value = data[key]
        if not isinstance(value, expected_type):
            return None, f'The provided "{key}" is not a {expected_type.__name__}.'
        return expected_type(value), None  # type: ignore
    return None, None


def get_callback_url(data: Any) -> Result[str]:
    """Extract callback_url from request data."""
    # TODO: Check if it's a valid URL.
    return optional_item(data, "callback_url", str)


def get_intermediate_callback_url(data: Any) -> Result[str]:
    """Extract intermediate_callback_url from request data."""
    # TODO: Check if it's a valid URL.
    return optional_item(data, "intermediate_callback_url", str)


def get_batch_id(data: Any) -> Result[str]:
    """Extract batch_id from request data."""
    return optional_item(data, "batch_id", str)


def get_definition_id(data: Any) -> Result[int]:
    """Extract from_definition_id from request data."""
    if "from_definition_id" in data:
        from_definition_id = data["from_definition_id"]
        if not isinstance(from_definition_id, int):
            return None, "The provided from_definition_id is not an integer."
        return int(from_definition_id), None
    return None, None


def get_is_dry_run(data: Any) -> Result[bool]:
    """Extract dry_run flag from request data."""
    return optional_item(data, "dry_run", bool)


def get_custom_data(data: Any) -> Result[dict[str, Any]]:
    """Extract custom_data from request data."""
    return optional_item(data, "custom_data", dict)


@dataclass
class GeneralScrapeArgs:
    """
    Base class for all scraper arguments.
    
    Contains the common fields that all scraper implementations need,
    such as callback URLs, debug flags, and metadata.
    """
    
    # Common fields that all scrapers need
    is_dry_run: bool
    callback_url: str | None
    intermediate_callback_url: str | None
    is_debug_mode: bool
    batch_id: str | None
    from_definition_id: int | None
    custom_data: dict[str, Any] | None


@dataclass
class ArgumentsContainer(Generic[SpecificArgsType]):
    """
    Container for both common engine arguments and implementation-specific arguments.
    
    This composition-based approach clearly separates engine concerns from
    implementation concerns, making argument access explicit and preventing
    duplication of general argument parsing logic.
    """
    
    common: GeneralScrapeArgs  # Engine-level arguments
    specific: SpecificArgsType  # Implementation-specific arguments


def parse_general_engine_args(data: Any, is_debug_mode: bool) -> GeneralScrapeArgs:
    """
    Parse general engine arguments from JSON request data.
    
    This function centralizes all common argument parsing logic that would
    otherwise be duplicated across scraper implementations.
    
    Args:
        data: JSON request data
        is_debug_mode: Whether debug mode is enabled
        
    Returns:
        GeneralScrapeArgs instance with all common fields populated
        
    Raises:
        ValueError: If required fields are missing or invalid
    """
    # Parse shared engine fields
    callback_url, callback_issue = get_callback_url(data)
    if callback_issue is not None:
        raise ValueError(callback_issue)

    intermediate_callback_url, intermediate_callback_issue = get_intermediate_callback_url(data)
    if intermediate_callback_issue is not None:
        raise ValueError(intermediate_callback_issue)

    if intermediate_callback_url and not callback_url:
        raise ValueError(
            "`callback_url` is required when `intermediate_callback_url` is defined."
        )

    batch_id, batch_issue = get_batch_id(data)
    if batch_issue is not None:
        raise ValueError(batch_issue)

    from_definition_id, definition_id_issue = get_definition_id(data)
    if definition_id_issue is not None:
        raise ValueError(definition_id_issue)

    is_dry_run, dry_run_issue = get_is_dry_run(data)
    if dry_run_issue:
        raise ValueError(dry_run_issue)

    custom_data, custom_data_issue = get_custom_data(data)
    if custom_data_issue:
        raise ValueError(custom_data_issue)

    return GeneralScrapeArgs(
        is_dry_run=is_dry_run or False,
        callback_url=callback_url,
        intermediate_callback_url=intermediate_callback_url,
        is_debug_mode=is_debug_mode,
        batch_id=batch_id,
        from_definition_id=from_definition_id,
        custom_data=custom_data,
    )
