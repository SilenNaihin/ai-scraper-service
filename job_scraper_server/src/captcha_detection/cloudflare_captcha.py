"""
Cloudflare Turnstile captcha detection and resolution.
"""

from playwright.async_api import Page
from captcha_detection.detection_common import (
    CloudflareCaptcha,
    check_for_script_with_src_url,
)


async def detect_cloudflare(page: Page) -> CloudflareCaptcha | None:
    """
    Alternative detection methods not implemented (less reliable or prone to false positives):
    - window._cf_chl_opt JavaScript variable (reliable but may vary across CF versions)
    - input[name="cf-turnstile-response"] element (reliable but widget-specific)
    - Page title "Just a moment..." (too generic, easily spoofed)
    - "Ray ID:" text in footer (present on non-blocking pages too)
    """
    cloudflare_script_patterns = [
        # TODO: Might need to comment this out. This may be present on legitimate pages
        # without a captcha because it represents the general Cloudflare challenge platform.
        '/cdn-cgi/challenge-platform/',
        
        # Indicates Turnstile challenge widget. Generally reliable for detecting the blocking
        # captcha component.
        # TODO: Do I have to wait for the component JS to finish rendering, or do I just have to
        # wait for the page `load` event? I'll assume waiting for the page load is enough for now.
        'challenges.cloudflare.com/turnstile',
    ]
    
    script_match = await check_for_script_with_src_url(page, cloudflare_script_patterns)
    if not script_match:
        return None  # No Cloudflare scripts
    
    # Guards against false positives - only say we detected a captcha if it's a full-page
    # blocking one.
    try:
        blocking_element = await page.query_selector('body [role="main"] .main-content input[name="cf-turnstile-response"]')
        if blocking_element:
            return CloudflareCaptcha()
    except:
        pass
    
    # Has Cloudflare scripts but no blocking page structure - likely embedded widget
    return None

