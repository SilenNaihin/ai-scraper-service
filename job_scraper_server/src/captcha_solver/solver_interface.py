"""
Abstract interface for captcha solver implementations.

This module defines the contract between the scraping engine and specific
captcha solver services (2Captcha, CapSolver, etc.).
"""

from abc import ABC, abstractmethod
from playwright.async_api import Page
from captcha_detection import CaptchaDescriptor
from scraper_config import ProxyProfile
from captcha_solver.RecaptchaSolution import CaptchaSolution, RecaptchaSolution
from captcha_solver.CaptchaSolvePipelineOutcome import CaptchaSolvePipelineOutcome


class CaptchaSolverInterface(ABC):
    """
    Abstract interface that all captcha solver implementations must implement.
    
    This defines the contract between the scraping engine and specific
    captcha solver services. The engine handles captcha detection and
    page management, while implementations handle the specifics of
    submitting captchas to solving services and retrieving solutions.
    """
    
    @abstractmethod
    async def solve_captcha(
        self, 
        captcha_descriptor: CaptchaDescriptor,
        page: Page,
        proxy_profile: ProxyProfile
    ) -> CaptchaSolvePipelineOutcome:
        pass

