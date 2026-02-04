"""
Captcha solver module.

This module provides an interface for captcha solving services and
concrete implementations for various captcha types.
"""

from captcha_solver.solver_interface import CaptchaSolverInterface
from captcha_solver.RecaptchaSolution import CaptchaSolution, RecaptchaSolution
from captcha_solver.CaptchaSolvePipelineOutcome import (
    CaptchaSolvePipelineOutcome,
    WillAlwaysFailEvenWithIntervention,
    SolveSuccess,
    FailedToSolve,
)
from captcha_solver.solver_common import solve_and_apply_captcha
from captcha_solver.solution_appliers import apply_recaptcha_solution

__all__ = [
    'CaptchaSolverInterface',
    'CaptchaSolution',
    'RecaptchaSolution',
    'CaptchaSolvePipelineOutcome',
    'WillAlwaysFailEvenWithIntervention',
    'SolveSuccess',
    'FailedToSolve',
    'apply_recaptcha_solution',
    'solve_and_apply_captcha',
]

