"""
OpenAI API client implementation.

Provides a lightweight wrapper around aiohttp for calling OpenAI's API.
Used by the selector healing system and potentially other LLM-powered features.
"""

import os
import aiohttp
from .interface import LLMClient


class OpenAIClient(LLMClient):
    """
    OpenAI API client using aiohttp.
    
    Supports both standard OpenAI and Azure OpenAI endpoints.
    Uses the chat completions API for GPT-4 and newer models.
    """

    model: str
    base_url: str
    api_key: str
    
    @staticmethod
    def are_prerequisites_satisfied() -> bool:
        """
        Check if OpenAI API key is available.
        
        Returns:
            True if OPENAI_API_KEY environment variable is set, False otherwise.
        """
        return os.getenv("OPENAI_API_KEY") is not None
    
    def __init__(self, model: str | None = None):
        """
        Initialize OpenAI client.
        
        Args:
            model: Model to use (defaults to OPENAI_MODEL env var or gpt-4o)
        """
        api_key = os.getenv("OPENAI_API_KEY")
        if not api_key:
            raise ValueError("OPENAI_API_KEY must be set")
        self.api_key = api_key
        
        self.model = model or os.getenv("OPENAI_MODEL", "gpt-4o")
        self.base_url = "https://api.openai.com/v1/chat/completions"
        
        # Handle Azure OpenAI if configured
        azure_endpoint = os.getenv("AZURE_OPENAI_ENDPOINT")
        if azure_endpoint:
            self.base_url = f"{azure_endpoint}/openai/deployments/{self.model}/chat/completions"
    
    async def generate_completion(
        self,
        system_prompt: str | None,
        user_prompt: str,
        max_tokens: int = 1000,
        temperature: float = 0.1
    ) -> str:
        """
        Call OpenAI API to generate a completion.
        
        Uses aiohttp for async HTTP requests, following the pattern
        from scraper_engine.py's webhook callback system.
        """
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}"
        }
        
        # Handle Azure OpenAI headers (different auth format)
        if os.getenv("AZURE_OPENAI_ENDPOINT"):
            headers["api-key"] = self.api_key
            del headers["Authorization"]
        
        # Build messages array
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": user_prompt})
        
        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                self.base_url,
                headers=headers,
                json=payload,
                timeout=aiohttp.ClientTimeout(total=30)
            ) as response:
                if response.status != 200:
                    error_text = await response.text()
                    raise Exception(f"OpenAI API error ({response.status}): {error_text}")
                
                data = await response.json()
                
                # Extract the content from the response
                if "choices" not in data or len(data["choices"]) == 0:
                    raise Exception(f"Unexpected OpenAI response format: {data}")
                
                content = data["choices"][0]["message"]["content"]
                return content

