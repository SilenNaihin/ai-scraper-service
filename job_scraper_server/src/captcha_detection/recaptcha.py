"""
reCAPTCHA detection and resolution.
"""

from urllib.parse import urlparse, parse_qs

from playwright.async_api import Page
from captcha_detection.detection_common import (
    RecaptchaCaptcha,
    ScriptSrcMatchResult,
    check_for_script_with_src_url,
    extract_optional_query_param_str,
    extract_required_query_param_str,
)


async def _get_original_target_url(page: Page) -> str:
    captcha_form = await page.query_selector('form#captcha-form')
    assert captcha_form is not None, "Captcha form must be present if captcha is detected"
    
    continue_input = await captcha_form.query_selector('input[name="continue"]')
    assert continue_input is not None, "Continue input must be present in captcha form"
    
    original_target_url = await continue_input.get_attribute('value')
    assert original_target_url is not None, "Original target URL must be present in continue input"
    
    return original_target_url


async def _calculate_recaptcha_details(page: Page, script_match: ScriptSrcMatchResult) -> RecaptchaCaptcha:
    recaptcha_element = await page.query_selector('#recaptcha')
    assert recaptcha_element is not None, "reCAPTCHA element must be present if captcha is detected"
    
    site_key = await recaptcha_element.get_attribute('data-sitekey')
    assert site_key is not None, "reCAPTCHA site key must be present if captcha is detected"
    
    # Extract details from the iframe src URL
    iframe = await recaptcha_element.query_selector('iframe[title="reCAPTCHA"]')
    is_invisible: bool = False
    s_value: str | None = None
    sa_value: str | None = None
    
    if iframe:
        iframe_src = await iframe.get_attribute('src')
        if iframe_src:
            parsed_url = urlparse(iframe_src)
            query_params = parse_qs(parsed_url.query)
            
            s_value = extract_optional_query_param_str(query_params, 's')
            sa_value = extract_optional_query_param_str(query_params, 'sa')
            size = extract_required_query_param_str(query_params, 'size')
            is_invisible = size == 'invisible'
    
    return RecaptchaCaptcha(
        site_key=site_key,
        original_target_url=await _get_original_target_url(page),
        s_value=s_value,
        sa_value=sa_value,
        is_enterprise="enterprise.js" in script_match.matched_url,
        is_invisible=is_invisible
    )


async def detect_recaptcha(page: Page) -> RecaptchaCaptcha | None:
    """
    Alternative detection methods not implemented:
    - iframe URL patterns alone (too prone to false positives from embedded widgets)
    - DOM selectors alone (.g-recaptcha, #captcha-form) (appear on non-blocking pages)
    - Visibility-based iframe checks (unreliable during warming/solving states)
    """

    # Order is important here. We check for enterprise first to determine if the page is
    # using an enterprise captcha.
    recaptcha_script_patterns = [
        'google.com/recaptcha/enterprise.js',   # reCAPTCHA Enterprise API
        'google.com/recaptcha/api.js',          # reCAPTCHA standard API
        'gstatic.com/recaptcha/releases/',      # reCAPTCHA core releases script (most distinctive)
    ]
    
    script_match = await check_for_script_with_src_url(page, recaptcha_script_patterns)
    if not script_match:
        return None
    
    # Check for captcha full page structure. Ensures we don't have false positives when
    # a page contains an embedded captcha (for a login form or something).
    try:
        info_div = await page.query_selector('#infoDiv')
        if info_div:
            info_text = await info_div.inner_text()
            if info_text and 'this page appears when google automatically detects requests coming from your computer network which appear to be in violation' in info_text.lower():
                return await _calculate_recaptcha_details(page, script_match)
    except:
        pass
    
    # Has reCAPTCHA scripts but no blocking page structure - likely an embedded widget
    return None

