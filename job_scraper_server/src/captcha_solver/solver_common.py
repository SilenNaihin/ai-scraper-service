"""
Common types and utilities for captcha solving.

This module contains standardized solution types and application logic
that are shared across all solver implementations.
"""

from playwright.async_api import Page

from captcha_detection import CaptchaDescriptor
from captcha_solver.CaptchaSolvePipelineOutcome import (
    CaptchaSolvePipelineOutcome,
    WillAlwaysFailEvenWithIntervention,
    SolveSuccess,
    FailedToSolve,
)
from captcha_solver.solver_interface import CaptchaSolverInterface
from scraper_config import ProxyProfile
from captcha_solver.RecaptchaSolution import CaptchaSolution, RecaptchaSolution
from captcha_solver.solution_appliers import apply_recaptcha_solution


async def _apply_solution(page: Page, solution: CaptchaSolution) -> bool:
    match solution:
        case RecaptchaSolution():
            await apply_recaptcha_solution(page, solution)
            return True


async def solve_and_apply_captcha(
    solver: CaptchaSolverInterface,
    captcha_descriptor: CaptchaDescriptor,
    page: Page,
    proxy_profile: ProxyProfile
) -> CaptchaSolvePipelineOutcome:
    """
    Complete pipeline: solve captcha and apply solution to page.
    
    Args:
        solver: Captcha solver implementation to use
        captcha_descriptor: Detected captcha information
        page: Playwright page to apply solution to
        proxy_profile: Proxy configuration for solving
        
    Returns:
        CaptchaSolvePipelineOutcome indicating success, skip, or failure
    """
    print(f"Attempting to solve {captcha_descriptor.variant_name_for_logs()} captcha...")
    
    outcome = await solver.solve_captcha(captcha_descriptor, page, proxy_profile)

    match outcome:
        case SolveSuccess(solution=solution):
            print("Successfully solved - applying solution...")
            if not await _apply_solution(page, solution):
                print(f"Error: Got solution but no applier for {type(solution).__name__}")
                return FailedToSolve()
            return outcome
        
        case FailedToSolve():
            return FailedToSolve()
        
        case WillAlwaysFailEvenWithIntervention():
            return WillAlwaysFailEvenWithIntervention(captcha_descriptor=captcha_descriptor)
