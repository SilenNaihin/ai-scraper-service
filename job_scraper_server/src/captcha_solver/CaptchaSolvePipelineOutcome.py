"""
Captcha solve pipeline outcome types.

This module defines the possible outcomes of the captcha solving pipeline.
"""

from dataclasses import dataclass

from captcha_detection import CaptchaDescriptor
from captcha_solver.RecaptchaSolution import CaptchaSolution


@dataclass
class WillAlwaysFailEvenWithIntervention:
    """
    Captcha cannot be bypassed even with human intervention.
    
    Used for captcha types like Cloudflare where even manual solving
    is unreliable and the page should be skipped entirely.
    """
    captcha_descriptor: CaptchaDescriptor


@dataclass
class SolveSuccess:
    """
    Captcha was successfully solved.
    """
    solution: CaptchaSolution


@dataclass
class FailedToSolve:
    """
    Solver failed to solve or doesn't support this captcha type.
    
    Engine should fall back to profile warming where human intervention
    may be able to solve it.
    """
    pass


CaptchaSolvePipelineOutcome = WillAlwaysFailEvenWithIntervention | SolveSuccess | FailedToSolve

