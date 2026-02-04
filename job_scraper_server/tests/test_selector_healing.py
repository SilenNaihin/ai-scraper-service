#!/usr/bin/env python3
"""
Test script for selector healing system.

This script validates that the healing system can:
1. Generate new selectors using LLM
2. Validate selectors against pages
3. Retry with failure context
4. Coordinate the full healing flow

Usage:
    python tests/test_selector_healing.py
"""

import sys
import os
import asyncio
from datetime import datetime, timezone

# Add src directory to Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

try:
    from selector_healing.types import SelectorFailure, HealingStatus
    from selector_healing.llm_healer import MockLLMHealer
    from selector_healing.validator import SelectorValidator
    from selector_healing.coordinator import HealingCoordinator
    from playwright.async_api import async_playwright
    print("✅ Successfully imported selector healing modules")
except ImportError as e:
    print(f"❌ Failed to import modules: {e}")
    sys.exit(1)


def create_test_html_old_structure() -> str:
    """Create HTML with old selector structure."""
    return """
<!DOCTYPE html>
<html>
<head><title>Test Page - Old Structure</title></head>
<body>
    <div class="old-container">
        <infinity-scrolling>
            <a href="https://example.com/job1">Job 1</a>
            <a href="https://example.com/job2">Job 2</a>
            <a href="https://example.com/job3">Job 3</a>
        </infinity-scrolling>
    </div>
</body>
</html>
"""


def create_test_html_new_structure() -> str:
    """Create HTML with new selector structure (simulating a page change)."""
    return """
<!DOCTYPE html>
<html>
<head><title>Test Page - New Structure</title></head>
<body>
    <div class="jobs-container">
        <div class="job-card">
            <a href="https://example.com/job1">Job 1</a>
        </div>
        <div class="job-card">
            <a href="https://example.com/job2">Job 2</a>
        </div>
        <div class="job-card">
            <a href="https://example.com/job3">Job 3</a>
        </div>
    </div>
</body>
</html>
"""


async def test_mock_llm_healer():
    """Test that MockLLMHealer returns expected responses."""
    print("\n📝 Testing MockLLMHealer...")
    
    mock_response = {
        "new_selector": "div.test a[href]",
        "reasoning": "Test reasoning",
        "confidence": 0.9,
        "alternatives": ["a.test", "div a"]
    }
    
    healer = MockLLMHealer(mock_response)
    
    failure = SelectorFailure(
        selector_name="test.selector",
        selector_value="old.selector a",
        failure_reason="Found 0 elements, expected 1+",
        page_url="http://test.com",
        expected_count_range=(1, 100),
        actual_count=0,
        timestamp=datetime.now(timezone.utc)
    )
    
    proposal = await healer.heal_selector(failure, "<html></html>")
    
    assert proposal.selector_name == "test.selector"
    assert proposal.new_selector == "div.test a[href]"
    assert proposal.reasoning == "Test reasoning"
    assert proposal.confidence == 0.9
    assert len(proposal.alternative_selectors) == 2
    
    print("✅ MockLLMHealer test passed")


async def test_selector_validator():
    """Test that SelectorValidator correctly validates selectors."""
    print("\n🔍 Testing SelectorValidator...")
    
    async with async_playwright() as p:
        browser = await p.firefox.launch(headless=True)
        page = await browser.new_page()
        
        # Load test HTML
        await page.set_content(create_test_html_new_structure())
        
        validator = SelectorValidator(page)
        
        # Test 1: Valid selector
        is_valid, reason, count = await validator.validate_selector(
            "div.job-card a[href]",
            expected_count_range=(1, 10)
        )
        assert is_valid, f"Expected valid but got: {reason}"
        assert count == 3, f"Expected 3 elements, got {count}"
        print(f"   ✅ Valid selector test passed: {reason}")
        
        # Test 2: Invalid selector (finds nothing)
        is_valid, reason, count = await validator.validate_selector(
            "span.nonexistent",
            expected_count_range=(1, 10)
        )
        assert not is_valid, "Expected invalid for nonexistent selector"
        assert count == 0
        print(f"   ✅ Invalid selector test passed: {reason}")
        
        # Test 3: Selector finds too few
        is_valid, reason, count = await validator.validate_selector(
            "div.job-card a[href]",
            expected_count_range=(5, 10)
        )
        assert not is_valid, "Expected invalid for too few elements"
        print(f"   ✅ Too few elements test passed: {reason}")
        
        # Test 4: Required attributes check
        is_valid, reason, count = await validator.validate_selector(
            "div.job-card a",
            expected_count_range=(1, 10),
            required_attributes=["href"]
        )
        assert is_valid, f"Expected valid with required attribute: {reason}"
        print(f"   ✅ Required attributes test passed: {reason}")
        
        await browser.close()
    
    print("✅ SelectorValidator tests passed")


async def test_validator_retry_context():
    """Test that validator generates useful retry context."""
    print("\n🔄 Testing retry context generation...")
    
    async with async_playwright() as p:
        browser = await p.firefox.launch(headless=True)
        page = await browser.new_page()
        await page.set_content(create_test_html_new_structure())
        
        validator = SelectorValidator(page)
        
        # Build retry context for a failed selector
        context = validator.build_retry_context(
            failed_selector="div.wrong a",
            failure_reason="Found 0 elements, expected at least 1",
            actual_count=0
        )
        
        assert "div.wrong a" in context
        assert "Found 0 elements" in context or "0" in context
        assert len(context) > 50  # Should be reasonably detailed
        
        print(f"   Generated context ({len(context)} chars)")
        print(f"   Preview: {context[:100]}...")
        
        await browser.close()
    
    print("✅ Retry context test passed")


async def test_healing_coordinator_with_mock():
    """Test HealingCoordinator with MockLLMHealer."""
    print("\n🎯 Testing HealingCoordinator...")
    
    async with async_playwright() as p:
        browser = await p.firefox.launch(headless=True)
        page = await browser.new_page()
        await page.set_content(create_test_html_new_structure())
        
        # Create mock healer that returns a valid selector
        mock_response = {
            "new_selector": "div.job-card a[href]",
            "reasoning": "Changed from infinity-scrolling to job-card divs",
            "confidence": 0.9,
            "alternatives": ["div.jobs-container a", "a[href^='https://example.com']"]
        }
        healer = MockLLMHealer(mock_response)
        
        coordinator = HealingCoordinator(
            llm_healer=healer,
            max_retry_attempts=3,
            enable_healing=True
        )
        
        # Create a failure
        failure = SelectorFailure(
            selector_name="test.side_cards",
            selector_value="infinity-scrolling a[href]",
            failure_reason="Found 0 elements, expected 3+",
            page_url=page.url,
            expected_count_range=(3, 100),
            actual_count=0,
            timestamp=datetime.now(timezone.utc)
        )
        
        # Attempt healing
        result = await coordinator.attempt_healing(
            page,
            failure,
            expected_count_range=(1, 10),
            required_attributes=["href"]
        )
        
        assert result.status == HealingStatus.SUCCESS, f"Expected success, got {result.status}"
        assert result.healed_selector == "div.job-card a[href]"
        assert result.attempts == 1
        print(f"   ✅ Healed selector: {result.healed_selector}")
        
        # Test retrieval from coordinator
        healed = coordinator.get_healed_selector("test.side_cards")
        assert healed == "div.job-card a[href]"
        
        # Test stats
        stats = coordinator.get_healing_stats()
        assert stats["total"] == 1
        assert stats["successful"] == 1
        assert stats["failed"] == 0
        
        await browser.close()
    
    print("✅ HealingCoordinator test passed")


async def test_end_to_end_healing_flow():
    """
    End-to-end test of the complete healing flow.
    
    Simulates:
    1. A page structure change (old selector breaks)
    2. Healing system generates new selector
    3. Validation passes
    4. New selector works correctly
    """
    print("\n🚀 Testing end-to-end healing flow...")
    
    async with async_playwright() as p:
        browser = await p.firefox.launch(headless=True)
        page = await browser.new_page()
        
        # Load new structure (simulating that page changed)
        await page.set_content(create_test_html_new_structure())
        print("   📄 Loaded page with new structure")
        
        # Old selector that used to work but now doesn't
        old_selector = "infinity-scrolling a[href^='https://']"
        
        # Verify old selector is indeed broken
        old_results = await page.query_selector_all(old_selector)
        print(f"   ❌ Old selector '{old_selector}' finds {len(old_results)} elements (expected 3)")
        assert len(old_results) == 0, "Old selector should be broken"
        
        # Set up healing system
        # Mock returns the correct new selector
        mock_response = {
            "new_selector": "div.job-card a[href]",
            "reasoning": "Site changed from infinity-scrolling to job-card divs",
            "confidence": 0.95,
            "alternatives": ["div.jobs-container a[href]", "a[href*='example.com']"]
        }
        healer = MockLLMHealer(mock_response)
        coordinator = HealingCoordinator(healer, enable_healing=True)
        
        # Create failure
        failure = SelectorFailure(
            selector_name="GoogleJobsPageSelectors.side_cards",
            selector_value=old_selector,
            failure_reason=f"Found 0 elements, expected 3+",
            page_url=page.url,
            expected_count_range=(3, 100),
            actual_count=0,
            timestamp=datetime.now(timezone.utc)
        )
        
        print("   🔧 Attempting to heal selector...")
        
        # Heal the selector
        result = await coordinator.attempt_healing(
            page,
            failure,
            expected_count_range=(1, 10),
            required_attributes=["href"]
        )
        
        print(f"   Status: {result.status.value}")
        print(f"   Attempts: {result.attempts}")
        print(f"   Healed selector: {result.healed_selector}")
        
        # Verify healing succeeded
        assert result.status == HealingStatus.SUCCESS
        assert result.healed_selector is not None
        
        # Verify new selector actually works
        new_results = await page.query_selector_all(result.healed_selector)
        print(f"   ✅ New selector finds {len(new_results)} elements (expected 3)")
        assert len(new_results) == 3, f"Expected 3 elements, got {len(new_results)}"
        
        # Verify we can extract data with new selector
        first_link = new_results[0]
        href = await first_link.get_attribute("href")
        text = await first_link.inner_text()
        print(f"   ✅ First job: {text} -> {href}")
        assert "https://example.com/job1" in href
        assert "Job 1" in text
        
        await browser.close()
    
    print("✅ End-to-end healing flow test passed")


async def run_async_tests():
    """Run all async tests."""
    try:
        await test_mock_llm_healer()
        await test_selector_validator()
        await test_validator_retry_context()
        await test_healing_coordinator_with_mock()
        await test_end_to_end_healing_flow()
    except Exception as e:
        print(f"\n❌ Test failed with error: {e}")
        import traceback
        traceback.print_exc()
        return False
    return True


def main():
    """Run all tests."""
    print("🧪 Testing Selector Healing System")
    print("=" * 60)
    
    success = asyncio.run(run_async_tests())
    
    if success:
        print("\n" + "=" * 60)
        print("🎉 All tests passed! Selector healing system is ready.")
        print("\n📋 Integration steps:")
        print("   1. Set ENABLE_SELECTOR_HEALING=true in .env")
        print("   2. Set OPENAI_API_KEY in .env")
        print("   3. Integrate with scrapers via HealingCoordinator")
        print("   4. Test with actual scraper")
    else:
        sys.exit(1)


if __name__ == "__main__":
    main()

