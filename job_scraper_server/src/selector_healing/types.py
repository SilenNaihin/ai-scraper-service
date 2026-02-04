"""
Data structures for the selector healing system.
"""

from dataclasses import dataclass
from datetime import datetime
from enum import Enum


class HealingStatus(Enum):
    """Status of a healing attempt."""
    SUCCESS = "success"
    FAILED = "failed"
    VALIDATION_FAILED = "validation_failed"
    DISABLED = "disabled"


@dataclass
class SelectorFailure:
    """
    Information about a failed selector.
    
    Captures the context needed to understand why a selector failed
    and help the LLM generate a better replacement.
    """
    selector_name: str          # e.g., "GoogleJobsPageSelectors.side_cards"
    selector_value: str         # e.g., "infinity-scrolling a[href...]"
    failure_reason: str         # Description of what went wrong
    page_url: str              # URL where failure occurred
    expected_count_range: tuple[int, int] | None  # Expected (min, max) elements
    actual_count: int          # How many elements were actually found
    timestamp: datetime


@dataclass
class HealingProposal:
    """
    LLM-generated proposal for healing a selector.
    
    Contains the new selector and reasoning from the LLM.
    """
    selector_name: str
    new_selector: str
    reasoning: str
    confidence: float  # 0.0 to 1.0
    alternative_selectors: list[str]  # Fallback options if primary fails


@dataclass
class HealingResult:
    """
    Result of a healing attempt.
    
    Stored in-memory for the duration of the scraper run.
    TODO: In production, persist to database for tracking and rollback.
    """
    status: HealingStatus
    original_selector: str
    healed_selector: str | None
    failure_reason: str | None  # Only set if status is FAILED or VALIDATION_FAILED
    attempts: int  # Number of healing attempts made
    timestamp: datetime

