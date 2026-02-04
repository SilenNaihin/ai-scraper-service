"""
Context pool management for browser contexts.

This module provides a pooling system for browser contexts to enable:
- Reusing contexts across multiple tabs and tasks
- Coordinating warming phases across tabs
- Efficient resource management
"""

import asyncio
import json
import hashlib
from dataclasses import dataclass, field
from datetime import datetime
from typing import Optional, TypedDict, NotRequired, Literal, Sequence, Dict, Union, Pattern
import pathlib
from playwright.async_api import (
    BrowserContext, 
    Browser, 
    Route, 
    Request as PlaywrightRequest,
    ViewportSize,
    Geolocation,
    HttpCredentials,
    ProxySettings,
    StorageState
)
from observable import Observable


class BrowserContextOptions(TypedDict):
    """
    Type definition for browser context creation options.
    
    Matches the parameters accepted by Browser.new_context().
    
    Required fields (always provided):
    - viewport: Window viewport size
    - proxy: Proxy settings for the context
    - user_agent: Browser user agent string
    - locale: Browser locale (e.g., "en-US")
    - timezone_id: Timezone identifier (e.g., "America/Chicago")
    - ignore_https_errors: Whether to ignore HTTPS errors
    
    All other fields are optional (marked with NotRequired).
    """
    # Required fields (always provided)
    viewport: ViewportSize
    proxy: ProxySettings
    user_agent: str
    locale: str
    timezone_id: str
    ignore_https_errors: bool
    
    # Optional fields (may be provided)
    storage_state: NotRequired[Union[StorageState, str, pathlib.Path]]
    screen: NotRequired[ViewportSize]
    no_viewport: NotRequired[bool]
    java_script_enabled: NotRequired[bool]
    bypass_csp: NotRequired[bool]
    geolocation: NotRequired[Geolocation]
    permissions: NotRequired[Sequence[str]]
    extra_http_headers: NotRequired[Dict[str, str]]
    offline: NotRequired[bool]
    http_credentials: NotRequired[HttpCredentials]
    device_scale_factor: NotRequired[float]
    is_mobile: NotRequired[bool]
    has_touch: NotRequired[bool]
    color_scheme: NotRequired[Literal["dark", "light", "no-preference", "null"]]
    reduced_motion: NotRequired[Literal["no-preference", "null", "reduce"]]
    forced_colors: NotRequired[Literal["active", "none", "null"]]
    contrast: NotRequired[Literal["more", "no-preference", "null"]]
    accept_downloads: NotRequired[bool]
    default_browser_type: NotRequired[str]
    record_har_path: NotRequired[Union[pathlib.Path, str]]
    record_har_omit_content: NotRequired[bool]
    record_video_dir: NotRequired[Union[pathlib.Path, str]]
    record_video_size: NotRequired[ViewportSize]
    base_url: NotRequired[str]
    strict_selectors: NotRequired[bool]
    service_workers: NotRequired[Literal["allow", "block"]]
    record_har_url_filter: NotRequired[Union[Pattern[str], str]]
    record_har_mode: NotRequired[Literal["full", "minimal"]]
    record_har_content: NotRequired[Literal["attach", "embed", "omit"]]


# Routing filter for scraping contexts
async def _route_filter_base(route: Route, request: PlaywrightRequest, resource_types: list[str]):
    """Base routing filter that blocks specified resource types."""
    if request.resource_type in resource_types:
        await route.abort()
    else:
        await route.continue_()


async def _route_filter_during_scrapes(route: Route, request: PlaywrightRequest):
    """
    Routing filter used during scraping to block media and fonts.
    
    Note: Images are currently allowed because they're needed for CAPTCHA solving.
    TODO: In the future, implement separate routing for warming vs scraping phases
    to block images during normal scraping and save proxy bandwidth, while allowing
    them during warming/CAPTCHA solving.
    """
    await _route_filter_base(route, request, ["media", "font"])


@dataclass
class ContextContainer:
    context: BrowserContext
    context_options: BrowserContextOptions
    last_used_at: datetime
    warming_solved_observable: Observable
    context_key: str
    
    def update_last_used(self):
        self.last_used_at = datetime.now()
    
    def key_name_for_logs(self) -> str:
        return self.context_key[:8]


def create_dummy_context_container() -> ContextContainer:
    """
    Create a dummy context container for dry run mode.
    
    This function creates a fake ContextContainer that can be used when running
    in dry run mode where no real browser context is needed. All dry run pages
    share the same dummy context key, allowing them to be reused for other dry
    run tasks but preventing them from being reused for real scraping tasks.
    
    Returns:
        ContextContainer with dummy values suitable for dry run mode
    """
    # Use a constant, recognizable context key for all dry run contexts
    dummy_context_key = "DRY_RUN_DUMMY_CONTEXT"
    
    # Create minimal context options (empty dict cast to the type)
    dummy_options: BrowserContextOptions = {
        "viewport": {"width": 1280, "height": 720},
        "proxy": {"server": "http://dummy:8080"},
        "user_agent": "DryRunAgent/1.0",
        "locale": "en-US",
        "timezone_id": "America/New_York",
        "ignore_https_errors": True
    }
    
    return ContextContainer(
        context=None,  # type: ignore - No real context needed for dry runs
        context_options=dummy_options,
        last_used_at=datetime.now(),
        warming_solved_observable=Observable(),
        context_key=dummy_context_key
    )


class ContextPool:
    def __init__(self):
        self._contexts: dict[str, ContextContainer] = {}
        self._lock = asyncio.Lock()
    
    def compute_context_key(self, context_options: BrowserContextOptions) -> str:
        # Extract identity fields
        identity = {}
        
        # Proxy settings (exclude password for identity)
        # ProxySettings is a TypedDict, so we access it like a dict
        proxy = context_options['proxy']
        identity['proxy'] = {
            'server': proxy.get('server'),
            'username': proxy.get('username')
        }
        
        # Persona settings (all required fields)
        identity['user_agent'] = context_options['user_agent']
        identity['locale'] = context_options['locale']
        identity['timezone_id'] = context_options['timezone_id']
        
        # Create deterministic JSON string with sorted keys
        json_str = json.dumps(identity, sort_keys=True)
        
        # Hash with SHA-1 (fast, non-cryptographic)
        return hashlib.sha1(json_str.encode('utf-8')).hexdigest()
    
    async def get_or_create(
        self, 
        browser: Browser, 
        context_options: BrowserContextOptions
    ) -> ContextContainer:
        context_key = self.compute_context_key(context_options)
        
        async with self._lock:
            # Check if context exists
            if context_key in self._contexts:
                container = self._contexts[context_key]
                container.update_last_used()
                print(f"Reusing existing context with key {container.key_name_for_logs()}...")
                return container
            
            # Create new context
            print(f"Creating new context with key {context_key[:8]}...")
            context = await browser.new_context(**context_options)
            
            # Add routing filter to block unnecessary resources
            await context.route("**/*", _route_filter_during_scrapes)
            
            # Store in pool
            container = ContextContainer(
                context=context,
                context_options=context_options,
                last_used_at=datetime.now(),
                warming_solved_observable=Observable(),
                context_key=context_key
            )
            self._contexts[context_key] = container
            
            return container
    
    async def cleanup(self):
        async with self._lock:
            print(f"Cleaning up {len(self._contexts)} contexts...")
            
            for context_key, container in self._contexts.items():
                try:
                    await container.context.close()
                    print(f"Closed context {context_key[:8]}")
                except Exception as e:
                    print(f"Error closing context {context_key[:8]}: {e}")
            
            self._contexts.clear()
            print("Context pool cleanup complete")
    
    def get_pool_stats(self) -> dict:
        return {
            'total_contexts': len(self._contexts)
        }
