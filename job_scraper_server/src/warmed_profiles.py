"""
Warmed profile management for Google Jobs scraper.

A warmed profile contains:
- Browser persona (user_agent, locale, timezone_id) 
- Playwright storage_state (cookies, localStorage, etc.)

This allows reusing authenticated/challenge-solved sessions across scrapes.
"""

import json
import os
from pathlib import Path
from typing import Any, Optional
from playwright.async_api import StorageState
from scraper_engine_context_pool import BrowserContextOptions


class WarmedProfile:
    """
    A warmed profile containing browser persona and storage state.
    
    This represents a "solved" browser session that has passed CAPTCHAs
    and consent flows, ready for reuse in headless scraping.
    """
    
    def __init__(self, context_options: BrowserContextOptions, storage_state: StorageState):
        """
        Create a warmed profile from browser context options.
        
        Extracts the persona settings from the context options
        and uses the provided storage state.
        
        Args:
            context_options: Browser context options containing persona settings
            storage_state: Playwright storage state (cookies, localStorage, etc.)
        """
        # Extract persona from the context options
        self.user_agent = context_options['user_agent']
        self.locale = context_options['locale']
        self.timezone_id = context_options['timezone_id']
        self.storage_state = storage_state
    
    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            'user_agent': self.user_agent,
            'locale': self.locale,
            'timezone_id': self.timezone_id,
            'storage_state': self.storage_state
        }
    
    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> 'WarmedProfile':
        """
        Create from dictionary loaded from JSON.
        
        Builds a minimal BrowserContextOptions from the saved data.
        """
        # Build minimal context options from saved data
        context_options: BrowserContextOptions = {
            'viewport': {'width': 1280, 'height': 720},  # Default viewport
            'proxy': {'server': ''},  # Placeholder proxy
            'user_agent': data['user_agent'],
            'locale': data['locale'],
            'timezone_id': data['timezone_id'],
            'ignore_https_errors': True
        }
        return cls(context_options, data['storage_state'])


# Default profile storage constants
# TODO: Remove all the defaults. This should be determined entirely by scraper
# implementation and other application context.
DEFAULT_PROFILE_BASE_DIR = Path("private_config/warmed_profiles")
DEFAULT_PROFILE_NAME = "profile-0.json"

# Legacy path for backwards compatibility
DEFAULT_PROFILE_PATH = DEFAULT_PROFILE_BASE_DIR / "google_jobs.profile-0.json"

# TODO: Multi-region profile support - Future enhancements needed:
# - Separate profile files per region/locale (e.g., google_jobs_us_en.profile.json)
# - Profile rotation strategy to prevent overuse of single profile
# - Automatic profile selection based on job search parameters
# - Profile expiration and automatic refresh based on age/success rate

# Default persona settings
DEFAULT_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
DEFAULT_LOCALE = "en-US"
DEFAULT_TIMEZONE_ID = "America/Chicago"


def ensure_profile_dir_exists(profile_path: Path) -> None:
    profile_path.parent.mkdir(parents=True, exist_ok=True)


def load_warmed_profile(profile_path: Path = DEFAULT_PROFILE_PATH) -> Optional[WarmedProfile]:
    try:
        if not profile_path.exists():
            return None
            
        with open(profile_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
            
        return WarmedProfile.from_dict(data)
    except (FileNotFoundError, json.JSONDecodeError, KeyError) as e:
        print(f"Warning: Could not load warmed profile from {profile_path}: {e}")
        return None


def save_warmed_profile(profile: WarmedProfile, profile_path: Path = DEFAULT_PROFILE_PATH) -> None:
    try:
        ensure_profile_dir_exists(profile_path)
        
        with open(profile_path, 'w', encoding='utf-8') as f:
            json.dump(profile.to_dict(), f, indent=2)
            
        print(f"Successfully saved warmed profile to {profile_path}")
    except Exception as e:
        print(f"Error: Could not save warmed profile to {profile_path}: {e}")
        raise


def has_warmed_profile(profile_path: Path = DEFAULT_PROFILE_PATH) -> bool:
    return profile_path.exists() and profile_path.is_file()


def create_default_persona() -> tuple[str, str, str]:
    return DEFAULT_USER_AGENT, DEFAULT_LOCALE, DEFAULT_TIMEZONE_ID


def get_persona_from_profile_or_default(profile: Optional[WarmedProfile]) -> tuple[str, str, str]:
    if profile:
        return profile.user_agent, profile.locale, profile.timezone_id
    else:
        return create_default_persona()


def get_profile_path(scraper_dir_name: str, profile_name: str = DEFAULT_PROFILE_NAME) -> Path:
    return DEFAULT_PROFILE_BASE_DIR / scraper_dir_name / profile_name


def load_warmed_profile_for_scraper(scraper_dir_name: str, profile_name: str = DEFAULT_PROFILE_NAME) -> Optional[WarmedProfile]:
    profile_path = get_profile_path(scraper_dir_name, profile_name)
    return load_warmed_profile(profile_path)


def save_warmed_profile_for_scraper(
    profile: WarmedProfile, 
    scraper_dir_name: str, 
    profile_name: str = DEFAULT_PROFILE_NAME
) -> None:
    profile_path = get_profile_path(scraper_dir_name, profile_name)
    save_warmed_profile(profile, profile_path)


def has_warmed_profile_for_scraper(scraper_dir_name: str, profile_name: str = DEFAULT_PROFILE_NAME) -> bool:
    profile_path = get_profile_path(scraper_dir_name, profile_name)
    return has_warmed_profile(profile_path)
