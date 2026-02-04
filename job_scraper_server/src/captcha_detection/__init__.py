"""
Captcha detection module.

This module provides detection and resolution capabilities for various
captcha types (reCAPTCHA, Cloudflare Turnstile, etc.).
"""

from captcha_detection.detection_common import (
    CaptchaDescriptor,
    RecaptchaCaptcha,
    CloudflareCaptcha,
)
from captcha_detection.recaptcha import detect_recaptcha
from captcha_detection.cloudflare_captcha import detect_cloudflare

from playwright.async_api import Page


async def detect_captcha_generic(page: Page) -> CaptchaDescriptor | None:
    # TODO: Add optional "conservative_mode" parameter for headless environments.
    # In conservative mode, treat present-but-hidden challenge iframes (bframe/captcha)
    # as active challenges, since some vendors purposely hide popups in headless browsers.
    # This trades precision for earlier detection in automation-hostile environments.
    # Implementation: Pass flag to _detect_recaptcha, check iframe src without visibility req.
    
    # Make sure to always check for Cloudflare first. The checkers implementations are distinct
    # enough now to where the check order probably doesn't matter. However, we currently skip
    # pages with the cloudflare captcha, so I want to ensure that in some weird case where both
    # are detected, the Cloudflare captcha is the variant that's reported.
    for detect_captcha in [detect_cloudflare, detect_recaptcha]:
        result = await detect_captcha(page)
        if result is not None:
            return result
    
    return None


__all__ = [
    'CaptchaDescriptor',
    'RecaptchaCaptcha',
    'CloudflareCaptcha',
    'detect_captcha_generic',
]

