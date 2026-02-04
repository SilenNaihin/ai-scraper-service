"""
Selector validation with retry context generation.

This module validates that generated selectors actually work on the page
and provides detailed failure context for retry attempts.
"""

from playwright.async_api import Page, TimeoutError as PlaywrightTimeoutError

from .types import HealingProposal


class SelectorValidator:
    """
    Validates that a selector works correctly on a page.
    
    Runs in-memory validation - results are not persisted.
    TODO: In production, track validation metrics to database for selector performance analysis.
    """
    
    def __init__(self, page: Page):
        """
        Initialize validator with a Playwright page.
        
        Args:
            page: The page to validate selectors against
        """
        self.page = page
    
    async def validate_selector(
        self,
        selector: str,
        expected_count_range: tuple[int, int] | None = None,
        required_attributes: list[str] | None = None
    ) -> tuple[bool, str, int]:
        """
        Validate that a selector works correctly.
        
        Args:
            selector: CSS selector to test
            expected_count_range: Optional (min, max) expected element count
            required_attributes: Optional list of attributes elements should have
            
        Returns:
            Tuple of (is_valid, reason, actual_count)
            - is_valid: True if selector is valid
            - reason: Human-readable explanation
            - actual_count: Number of elements found
        """
        try:
            # Try to query the selector
            elements = await self.page.query_selector_all(selector)
            actual_count = len(elements)
            
            if actual_count == 0:
                return (False, "Selector found no elements", 0)
            
            # Check count is in expected range if provided
            if expected_count_range:
                min_expected, max_expected = expected_count_range
                if actual_count < min_expected:
                    return (
                        False,
                        f"Found {actual_count} elements, expected at least {min_expected}",
                        actual_count
                    )
                if actual_count > max_expected:
                    return (
                        False,
                        f"Found {actual_count} elements, expected at most {max_expected}",
                        actual_count
                    )
            
            # Check required attributes if provided
            if required_attributes and actual_count > 0:
                first_element = elements[0]
                for attr in required_attributes:
                    try:
                        value = await first_element.get_attribute(attr)
                        if not value:
                            return (
                                False,
                                f"Element missing required attribute: {attr}",
                                actual_count
                            )
                    except Exception as e:
                        return (
                            False,
                            f"Error checking attribute {attr}: {str(e)}",
                            actual_count
                        )
            
            # All checks passed
            return (True, f"Selector valid, found {actual_count} elements", actual_count)
            
        except PlaywrightTimeoutError:
            return (False, "Timeout while querying selector", 0)
        except Exception as e:
            return (False, f"Error validating selector: {str(e)}", 0)
    
    async def validate_proposal(
        self,
        proposal: HealingProposal,
        expected_count_range: tuple[int, int] | None = None,
        required_attributes: list[str] | None = None
    ) -> tuple[bool, str, str | None, int]:
        """
        Validate a healing proposal, trying alternatives if primary fails.
        
        Args:
            proposal: The HealingProposal to validate
            expected_count_range: Optional (min, max) expected element count
            required_attributes: Optional list of required attributes
            
        Returns:
            Tuple of (is_valid, reason, working_selector, actual_count)
            - is_valid: True if any selector worked
            - reason: Human-readable explanation
            - working_selector: The selector that worked (or None if all failed)
            - actual_count: Number of elements found with working selector
        """
        # Try primary selector
        is_valid, reason, actual_count = await self.validate_selector(
            proposal.new_selector,
            expected_count_range,
            required_attributes
        )
        
        if is_valid:
            return (True, reason, proposal.new_selector, actual_count)
        
        # Primary failed, build context for alternatives
        primary_failure = f"Primary selector '{proposal.new_selector}' failed: {reason}"
        
        # Try alternatives
        for i, alt_selector in enumerate(proposal.alternative_selectors):
            is_valid, reason, actual_count = await self.validate_selector(
                alt_selector,
                expected_count_range,
                required_attributes
            )
            if is_valid:
                return (
                    True,
                    f"Alternative {i+1} worked: {reason}",
                    alt_selector,
                    actual_count
                )
        
        # All failed
        all_failures = f"{primary_failure}. All {len(proposal.alternative_selectors)} alternatives also failed."
        return (False, all_failures, None, 0)
    
    def build_retry_context(
        self,
        failed_selector: str,
        failure_reason: str,
        actual_count: int
    ) -> str:
        """
        Build detailed context for retry attempts.
        
        This context helps the LLM understand why its previous attempt failed
        so it can try a different approach.
        
        Args:
            failed_selector: The selector that failed validation
            failure_reason: Why it failed
            actual_count: How many elements it found
            
        Returns:
            Formatted context string for the LLM
        """
        return f"""The selector you generated didn't work:
Selector: {failed_selector}
Problem: {failure_reason}
Elements found: {actual_count}

Please analyze the HTML more carefully and try a different approach. Consider:
- Using more specific parent/child relationships
- Looking for unique attributes that won't change
- Using structural patterns instead of class names
"""

