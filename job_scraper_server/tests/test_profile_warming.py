#!/usr/bin/env python3
"""
Test script for validating profile warming functionality.

This script helps test the warmed profile system by:
1. Checking if the warmed_profiles module loads correctly
2. Testing profile save/load operations
3. Validating profile directory creation
4. Simulating the warming workflow

Usage:
    python tests/test_profile_warming.py
"""

import sys
import os
import json
import tempfile
from pathlib import Path

# Add src directory to Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

try:
    from warmed_profiles import (
        WarmedProfile,
        load_warmed_profile,
        save_warmed_profile,
        has_warmed_profile,
        get_persona_from_profile_or_default,
        create_default_persona,
        DEFAULT_PROFILE_PATH
    )
    print("✅ Successfully imported warmed_profiles module")
except ImportError as e:
    print(f"❌ Failed to import warmed_profiles module: {e}")
    sys.exit(1)


def test_profile_creation():
    """Test creating and serializing a warmed profile."""
    print("\n📝 Testing profile creation...")
    
    test_storage_state = {
        "cookies": [
            {
                "name": "test_cookie",
                "value": "test_value", 
                "domain": ".google.com",
                "path": "/",
                "httpOnly": False,
                "secure": True,
                "sameSite": "Lax"
            }
        ],
        "origins": []
    }
    
    profile = WarmedProfile(
        user_agent="Mozilla/5.0 Test Agent",
        locale="en-US",
        timezone_id="America/Chicago",
        storage_state=test_storage_state
    )
    
    # Test serialization
    profile_dict = profile.to_dict()
    assert "user_agent" in profile_dict
    assert "storage_state" in profile_dict
    assert profile_dict["locale"] == "en-US"
    
    # Test deserialization
    restored_profile = WarmedProfile.from_dict(profile_dict)
    assert restored_profile.user_agent == profile.user_agent
    assert restored_profile.storage_state == profile.storage_state
    
    print("✅ Profile creation and serialization tests passed")


def test_persona_functions():
    """Test persona creation and selection functions."""
    print("\n👤 Testing persona functions...")
    
    # Test default persona creation
    ua, locale, tz = create_default_persona()
    assert ua and locale and tz
    assert "Mozilla" in ua
    assert locale == "en-US"
    print(f"   Default persona: {ua[:50]}..., {locale}, {tz}")
    
    # Test persona extraction from None profile
    ua2, locale2, tz2 = get_persona_from_profile_or_default(None)
    assert ua == ua2 and locale == locale2 and tz == tz2
    
    # Test persona extraction from actual profile
    test_profile = WarmedProfile(
        user_agent="Custom Agent",
        locale="fr-FR", 
        timezone_id="Europe/Paris",
        storage_state={}
    )
    ua3, locale3, tz3 = get_persona_from_profile_or_default(test_profile)
    assert ua3 == "Custom Agent"
    assert locale3 == "fr-FR"
    assert tz3 == "Europe/Paris"
    
    print("✅ Persona function tests passed")


def test_profile_persistence():
    """Test saving and loading profiles to/from disk."""
    print("\n💾 Testing profile persistence...")
    
    # Create temporary file for testing
    with tempfile.TemporaryDirectory() as temp_dir:
        test_profile_path = Path(temp_dir) / "test_profile.json"
        
        # Test profile doesn't exist initially
        assert not has_warmed_profile(test_profile_path)
        assert load_warmed_profile(test_profile_path) is None
        
        # Create and save test profile
        test_profile = WarmedProfile(
            user_agent="Test Agent",
            locale="en-US",
            timezone_id="UTC",
            storage_state={"cookies": [], "origins": []}
        )
        
        save_warmed_profile(test_profile, test_profile_path)
        
        # Test profile now exists
        assert has_warmed_profile(test_profile_path)
        assert test_profile_path.exists()
        
        # Test loading the profile back
        loaded_profile = load_warmed_profile(test_profile_path)
        assert loaded_profile is not None
        assert loaded_profile.user_agent == "Test Agent"
        assert loaded_profile.locale == "en-US"
        assert loaded_profile.timezone_id == "UTC"
        
    print("✅ Profile persistence tests passed")


def test_default_profile_path():
    """Test that default profile path handling works correctly."""
    print("\n📂 Testing default profile path...")
    
    print(f"   Default profile directory: {DEFAULT_PROFILE_PATH.parent}")
    print(f"   Default profile file: {DEFAULT_PROFILE_PATH.name}")
    
    # Check if default profile exists (don't create it)
    if has_warmed_profile(DEFAULT_PROFILE_PATH):
        print("   ℹ️  Default profile already exists")
        profile = load_warmed_profile(DEFAULT_PROFILE_PATH)
        if profile:
            print(f"   📋 Existing profile persona: {profile.user_agent[:50]}...")
    else:
        print("   ℹ️  No default profile exists (this is expected for first run)")
    
    print("✅ Default profile path tests passed")


def main():
    """Run all tests."""
    print("🧪 Testing Profile Warming System")
    print("=" * 50)
    
    try:
        test_profile_creation()
        test_persona_functions()
        test_profile_persistence()
        test_default_profile_path()
        
        print("\n" + "=" * 50)
        print("🎉 All tests passed! Profile warming system is ready.")
        print("\n📋 Next steps for manual testing:")
        print("   1. Start the server with: python src/server.py")
        print("   2. Send a POST request to trigger scraping")
        print("   3. Watch for profile warming messages in console")
        print("   4. Solve any CAPTCHAs when prompted")
        print(f"   5. Check that profile is saved to: {DEFAULT_PROFILE_PATH}")
        
    except Exception as e:
        print(f"\n❌ Test failed with error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    main()
