#!/usr/bin/env python3
"""
Integration test for selector healing with Google Jobs scraper.

This test verifies that the healing system integrates correctly with
the actual scraper without needing to start the full server.
"""

import sys
import os

# Add src directory to Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

def test_imports():
    """Test that all imports work correctly."""
    print("🧪 Testing selector healing integration")
    print("=" * 60)
    print("\n📦 Testing imports...")
    
    try:
        from scrapers.google_jobs_scraper import GoogleJobsScraper
        print("   ✅ GoogleJobsScraper imported")
        
        from selector_healing import HealingCoordinator, SelectorFailure, HealingStatus
        print("   ✅ Healing system imported")
        
        from selector_healing.llm_healer import LLMHealer, MockLLMHealer
        print("   ✅ LLM healers imported")
        
        return True
    except ImportError as e:
        print(f"   ❌ Import failed: {e}")
        return False


def test_scraper_initialization():
    """Test that scraper can be initialized with healing disabled."""
    print("\n🔧 Testing scraper initialization (healing disabled)...")
    
    try:
        # Make sure healing is disabled
        os.environ.pop("ENABLE_SELECTOR_HEALING", None)
        
        from scrapers.google_jobs_scraper import GoogleJobsScraper
        
        scraper = GoogleJobsScraper()
        
        assert scraper.healing_coordinator is None
        assert scraper.healing_enabled is False
        
        print("   ✅ Scraper initializes correctly with healing disabled")
        return True
    except Exception as e:
        print(f"   ❌ Failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_scraper_with_mock_healing():
    """Test that scraper can be initialized with mock healing enabled."""
    print("\n✨ Testing scraper initialization (mock healing enabled)...")
    
    try:
        # Enable healing without OpenAI key (uses mock)
        os.environ["ENABLE_SELECTOR_HEALING"] = "true"
        os.environ.pop("OPENAI_API_KEY", None)
        
        # Need to reimport to pick up env changes
        import importlib
        import scrapers.google_jobs_scraper
        importlib.reload(scrapers.google_jobs_scraper)
        
        from scrapers.google_jobs_scraper import GoogleJobsScraper
        
        scraper = GoogleJobsScraper()
        
        assert scraper.healing_coordinator is not None
        assert scraper.healing_enabled is True
        
        print("   ✅ Scraper initializes correctly with mock healing")
        
        # Test that coordinator has expected methods
        assert hasattr(scraper.healing_coordinator, 'attempt_healing')
        assert hasattr(scraper.healing_coordinator, 'get_healed_selector')
        print("   ✅ Healing coordinator has expected methods")
        
        # Clean up
        os.environ.pop("ENABLE_SELECTOR_HEALING", None)
        
        return True
    except Exception as e:
        print(f"   ❌ Failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_backward_compatibility():
    """Test that existing scraper functionality is not affected."""
    print("\n⏮️  Testing backward compatibility...")
    
    try:
        # Make sure healing is disabled
        os.environ.pop("ENABLE_SELECTOR_HEALING", None)
        
        # Reimport with healing disabled
        import importlib
        import scrapers.google_jobs_scraper
        importlib.reload(scrapers.google_jobs_scraper)
        
        from scrapers.google_jobs_scraper import GoogleJobsScraper
        
        scraper = GoogleJobsScraper()
        
        # Test that core scraper properties still work
        assert scraper.calculate_ideal_maximum_num_units_per_tab() == 25
        assert scraper.warmed_profile_dir_name() == "google-jobs"
        
        print("   ✅ Core scraper functionality unchanged")
        return True
    except Exception as e:
        print(f"   ❌ Failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def main():
    """Run all integration tests."""
    all_passed = True
    
    all_passed = test_imports() and all_passed
    all_passed = test_scraper_initialization() and all_passed
    all_passed = test_scraper_with_mock_healing() and all_passed
    all_passed = test_backward_compatibility() and all_passed
    
    print("\n" + "=" * 60)
    if all_passed:
        print("🎉 All integration tests passed!")
        print("\n📋 Healing system is properly integrated:")
        print("   • Imports work correctly")
        print("   • Scraper works with healing disabled (default)")
        print("   • Scraper can enable mock healing for testing")
        print("   • Backward compatibility maintained")
        print("\n✨ To enable healing in production:")
        print("   export ENABLE_SELECTOR_HEALING=true")
        print("   export OPENAI_API_KEY=your-key-here")
    else:
        print("❌ Some integration tests failed")
        sys.exit(1)


if __name__ == "__main__":
    main()

