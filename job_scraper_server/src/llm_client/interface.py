"""
Abstract interface for LLM API clients.

This module defines the contract for LLM implementations used by
the selector healing system and other LLM-powered features.
"""

from abc import ABC, abstractmethod


class LLMClient(ABC):
    """Abstract interface for LLM API clients."""
    
    @staticmethod
    @abstractmethod
    def are_prerequisites_satisfied() -> bool:
        """
        Check if all prerequisites for this LLM client are satisfied.
        
        This is a static method so it can be called before instantiation
        to determine if the client can be used.
        
        Returns:
            True if the client can operate, False otherwise.
        """
        pass
    
    @abstractmethod
    async def generate_completion(
        self,
        system_prompt: str | None,
        user_prompt: str,
        max_tokens: int = 1000,
        temperature: float = 0.1
    ) -> str:
        """
        Generate a text completion from the LLM.
        
        Args:
            system_prompt: System prompt defining the LLM's role
            user_prompt: User's prompt/question
            max_tokens: Maximum tokens in response
            temperature: Sampling temperature (0.0 = deterministic, 1.0 = creative)
            
        Returns:
            The LLM's text response
        """
        pass

