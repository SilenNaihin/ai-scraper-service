"""
Selector healing system for automatically repairing broken CSS selectors.

This module provides LLM-powered healing when page structure changes break existing selectors.
The system detects failures, analyzes the page HTML, generates new selectors, and validates them.
"""

from .types import SelectorFailure, HealingResult, HealingStatus
from .coordinator import HealingCoordinator

__all__ = [
    'SelectorFailure',
    'HealingResult', 
    'HealingStatus',
    'HealingCoordinator',
]

