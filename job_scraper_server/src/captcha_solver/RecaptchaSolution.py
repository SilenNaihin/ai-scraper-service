"""
reCAPTCHA solution type definition.
"""

from dataclasses import dataclass


@dataclass
class RecaptchaSolution:
    """
    Standardized reCAPTCHA v2 solution format.
    
    All reCAPTCHA solvers (CapSolver, 2Captcha, etc.) must parse their
    API responses into this format.
    """
    gRecaptchaResponse: str
    userAgent: str | None = None
    secChUa: str | None = None
    createTime: int | None = None
    recaptcha_ca_t: str | None = None
    recaptcha_ca_e: str | None = None


# Future: CloudflareSolution will be added here as a sibling to RecaptchaSolution
# When that happens, update this union type:
CaptchaSolution = RecaptchaSolution  # | CloudflareSolution

