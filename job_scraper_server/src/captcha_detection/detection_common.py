"""
Common types and utilities for captcha detection.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from playwright.async_api import Page


class _CaptchaDescriptor(ABC):
    """
    Abstract base class for all captcha descriptor types.
    """
    @abstractmethod
    def variant_name_for_logs(self) -> str:
        """Return the captcha variant name for logging purposes."""
        pass


@dataclass
class RecaptchaCaptcha(_CaptchaDescriptor):
    """
    Descriptor for reCAPTCHA v2 challenges.
    """
    site_key: str
    original_target_url: str
    s_value: str | None

    # Called the "page action" in some documentation:
    # https://docs.capsolver.com/en/guide/captcha/ReCaptchaV2/
    sa_value: str | None
    is_enterprise: bool
    is_invisible: bool

    def variant_name_for_logs(self) -> str:
        return "recaptcha"


@dataclass
class CloudflareCaptcha(_CaptchaDescriptor):
    """
    Descriptor for Cloudflare challenges.
    """
    def variant_name_for_logs(self) -> str:
        return "cloudflare"


CaptchaDescriptor = RecaptchaCaptcha | CloudflareCaptcha


@dataclass
class ScriptSrcMatchResult:
  matched_url: str


def extract_optional_query_param_str(query_params: dict[str, list[str]], key: str) -> str | None:
    values = query_params.get(key)
    if values:
        return values[0]
    return None


def extract_required_query_param_str(query_params: dict[str, list[str]], key: str) -> str:
    value = extract_optional_query_param_str(query_params, key)
    assert value is not None, f"Required query parameter '{key}' not found"
    return value


async def check_for_script_with_src_url(page: Page, url_patterns: list[str]) -> ScriptSrcMatchResult | None:
    for script in await page.query_selector_all('script[src]'):
        src = await script.get_attribute('src')
        if not src:
            continue
        
        src_lower = src.lower()
        
        for pattern in url_patterns:
            if pattern in src_lower:
                return ScriptSrcMatchResult(matched_url=pattern)
    
    return None

