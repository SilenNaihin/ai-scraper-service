"""
Solution appliers for different captcha types.

This module contains the logic for applying solved captcha solutions
to pages for different captcha types.
"""

from captcha_solver.solution_appliers.recaptcha_solution_applier import apply_recaptcha_solution

__all__ = [
    'apply_recaptcha_solution',
]

