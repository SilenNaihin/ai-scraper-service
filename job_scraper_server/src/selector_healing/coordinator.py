"""
Healing coordinator that orchestrates the full healing process.

This is the main entry point for selector healing, coordinating between
the LLM healer and validator with retry logic.
"""

from datetime import datetime, timezone
from playwright.async_api import Page

from .types import SelectorFailure, HealingResult, HealingStatus
from .llm_healer import SelectorHealer
from .validator import SelectorValidator


class HealingCoordinator:
    """
    Coordinates the complete selector healing process.
    
    Flow:
    1. Capture page HTML
    2. Call LLM healer to generate new selector
    3. Validate new selector
    4. If validation fails, retry with failure context (up to max attempts)
    5. Store successful result in memory
    
    Storage is in-memory only for this example implementation.
    TODO: In production, persist results to database for:
    - Tracking selector performance over time
    - Rolling back to previous versions if needed
    - A/B testing different selectors
    - Analytics on healing success rates
    """
    
    def __init__(
        self,
        llm_healer: SelectorHealer,
        max_retry_attempts: int = 3,
        enable_healing: bool = True
    ):
        """
        Initialize the healing coordinator.
        
        Args:
            llm_healer: The LLM healer to use for generating new selectors
            max_retry_attempts: Maximum number of healing attempts (including first try)
            enable_healing: Whether healing is enabled (allows easy disable via config)
        """
        self.llm_healer = llm_healer
        self.max_retry_attempts = max_retry_attempts
        self.enable_healing = enable_healing
        
        # In-memory storage of healed selectors for this run
        # Key: selector_name, Value: HealingResult
        self._healed_selectors: dict[str, HealingResult] = {}
    
    async def attempt_healing(
        self,
        page: Page,
        failure: SelectorFailure,
        expected_count_range: tuple[int, int] | None = None,
        required_attributes: list[str] | None = None
    ) -> HealingResult:
        """
        Main entry point for healing a failed selector.
        
        This method orchestrates the full healing process with retry logic.
        
        Args:
            page: The Playwright page where selector failed
            failure: Information about the failure
            expected_count_range: Optional (min, max) expected element count
            required_attributes: Optional list of required attributes
            
        Returns:
            HealingResult with status and healed selector (if successful)
        """
        if not self.enable_healing:
            return HealingResult(
                status=HealingStatus.DISABLED,
                original_selector=failure.selector_value,
                healed_selector=None,
                failure_reason="Healing is disabled",
                attempts=0,
                timestamp=datetime.now(timezone.utc)
            )
        
        print(f"🔧 Attempting to heal selector: {failure.selector_name}")
        print(f"   Original: {failure.selector_value}")
        print(f"   Reason: {failure.failure_reason}")
        
        # Capture page HTML
        page_html = await page.content()
        
        validator = SelectorValidator(page)
        previous_attempt_context: str | None = None
        
        # Try healing with retries
        for attempt in range(1, self.max_retry_attempts + 1):
            print(f"   Attempt {attempt}/{self.max_retry_attempts}...")
            
            try:
                # Generate new selector proposal
                proposal = await self.llm_healer.heal_selector(
                    failure,
                    page_html,
                    previous_attempt_context
                )
                
                print(f"   Generated: {proposal.new_selector}")
                print(f"   Reasoning: {proposal.reasoning[:100]}...")
                
                # Validate the proposal
                is_valid, reason, working_selector, actual_count = await validator.validate_proposal(
                    proposal,
                    expected_count_range,
                    required_attributes
                )
                
                if is_valid and working_selector:
                    # Success!
                    print(f"   ✅ Healing successful! New selector: {working_selector}")
                    print(f"   Found {actual_count} elements")
                    
                    result = HealingResult(
                        status=HealingStatus.SUCCESS,
                        original_selector=failure.selector_value,
                        healed_selector=working_selector,
                        failure_reason=None,
                        attempts=attempt,
                        timestamp=datetime.now(timezone.utc)
                    )
                    
                    # Store in memory for this run
                    self._healed_selectors[failure.selector_name] = result
                    
                    return result
                
                # Validation failed - prepare retry context
                print(f"   ❌ Validation failed: {reason}")
                previous_attempt_context = validator.build_retry_context(
                    working_selector or proposal.new_selector,
                    reason,
                    actual_count
                )
                
            except Exception as e:
                print(f"   ❌ Error during healing attempt {attempt}: {str(e)}")
                previous_attempt_context = f"Previous attempt failed with error: {str(e)}"
        
        # All attempts exhausted
        print(f"   ❌ Healing failed after {self.max_retry_attempts} attempts")
        
        result = HealingResult(
            status=HealingStatus.FAILED,
            original_selector=failure.selector_value,
            healed_selector=None,
            failure_reason=f"All {self.max_retry_attempts} healing attempts failed",
            attempts=self.max_retry_attempts,
            timestamp=datetime.now(timezone.utc)
        )
        
        return result
    
    def get_healed_selector(self, selector_name: str) -> str | None:
        """
        Get a previously healed selector from in-memory storage.
        
        Args:
            selector_name: Name of the selector to retrieve
            
        Returns:
            The healed selector value, or None if not found
        """
        result = self._healed_selectors.get(selector_name)
        if result and result.status == HealingStatus.SUCCESS:
            return result.healed_selector
        return None
    
    def has_healed_selector(self, selector_name: str) -> bool:
        """
        Check if a selector has been successfully healed in this run.
        
        Args:
            selector_name: Name of the selector to check
            
        Returns:
            True if selector was healed successfully
        """
        result = self._healed_selectors.get(selector_name)
        return result is not None and result.status == HealingStatus.SUCCESS
    
    def get_healing_stats(self) -> dict[str, int]:
        """
        Get statistics about healing attempts in this run.
        
        Returns:
            Dict with counts of successful, failed, and total attempts
        """
        total = len(self._healed_selectors)
        successful = sum(
            1 for r in self._healed_selectors.values()
            if r.status == HealingStatus.SUCCESS
        )
        failed = total - successful
        
        return {
            "total": total,
            "successful": successful,
            "failed": failed
        }

