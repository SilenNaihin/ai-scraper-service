"""
LLM-powered selector healing using OpenAI API.

This module provides the core LLM integration for analyzing broken selectors
and generating new ones based on page HTML structure.
"""

import json
import os
import sys
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any

# Add parent directory to path to import llm_client
sys.path.insert(0, str(Path(__file__).parent.parent))

from llm_client import LLMClient, OpenAIClient, MockLLMClient
from .types import SelectorFailure, HealingProposal

class SelectorHealer(ABC):
    @abstractmethod
    async def heal_selector(
        self,
        failure: SelectorFailure,
        page_html: str,
        previous_attempt_context: str | None = None
    ) -> HealingProposal:
        """
        Analyze the failure and generate a new selector.
        
        Args:
            failure: Information about the failed selector
            page_html: Full HTML of the page where selector failed
            previous_attempt_context: If this is a retry, context from previous failure
            
        Returns:
            HealingProposal with new selector and reasoning
        """
        pass


class LLMHealer(SelectorHealer):
    llm_client: LLMClient

    def __init__(self, llm_client: LLMClient):
        self.llm_client = llm_client
    
    async def heal_selector(
        self,
        failure: SelectorFailure,
        page_html: str,
        previous_attempt_context: str | None = None
    ) -> HealingProposal:
        """
        Use LLM to analyze the page HTML and generate a new selector.
        
        Process:
        1. Extract relevant HTML fragment (reduce token usage)
        2. Build prompt with failure context
        3. Call LLM API
        4. Parse JSON response into HealingProposal
        """
        # Extract relevant HTML fragment to reduce tokens
        relevant_html = self._extract_relevant_html(page_html, max_chars=8000)
        
        # Build the prompt
        system_prompt = self._build_system_prompt()
        user_prompt = self._build_user_prompt(failure, relevant_html, previous_attempt_context)
        
        # Call LLM API
        response_text = await self.llm_client.generate_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=1000,
            temperature=0.1
        )
        
        # Parse response
        return self._parse_response(response_text, failure.selector_name)
    
    def _build_system_prompt(self) -> str:
        """Build the system prompt that defines the LLM's role."""
        return """You are an expert web scraping engineer specializing in CSS selectors.
Your task is to analyze broken selectors and generate new, robust selectors that will work with updated page structures.

Guidelines:
- Prefer selectors that are resilient to cosmetic changes (avoid relying on exact class names that look auto-generated)
- Use structural relationships (parent/child, sibling) when appropriate
- Consider using attribute selectors [attribute^="value"] for stability
- Provide clear reasoning for your choices
- Always suggest 2-3 alternatives in case the primary selector doesn't work
- Return valid JSON only, no markdown formatting

Response format:
{
    "new_selector": "your css selector here",
    "reasoning": "explanation of what likely changed and why this selector should work",
    "confidence": 0.85,
    "alternatives": ["alternative1", "alternative2"]
}"""
    
    def _build_user_prompt(
        self,
        failure: SelectorFailure,
        html: str,
        previous_attempt_context: str | None
    ) -> str:
        """Build the user prompt with failure details and HTML."""
        prompt = f"""A CSS selector has stopped working. Help me fix it.

**Failed Selector:**
Name: {failure.selector_name}
Selector: {failure.selector_value}

**Failure Details:**
- Reason: {failure.failure_reason}
- Expected elements: {failure.expected_count_range[0] if failure.expected_count_range else 'any'} to {failure.expected_count_range[1] if failure.expected_count_range else 'any'}
- Actually found: {failure.actual_count}
- Page URL: {failure.page_url}
"""
        
        if previous_attempt_context:
            prompt += f"""
**Previous Healing Attempt Failed:**
{previous_attempt_context}

Please try a different approach.
"""
        
        prompt += f"""
**Current Page HTML:**
```html
{html}
```

Analyze the HTML and generate a new CSS selector that will correctly find the intended elements.
Return only valid JSON with the format specified in the system prompt."""
        
        return prompt
    
    def _extract_relevant_html(self, html: str, max_chars: int = 8000) -> str:
        """
        Extract a relevant fragment of HTML to reduce token usage.
        
        For now, just truncate intelligently. 
        TODO: Use BeautifulSoup to extract only body content and remove scripts/styles.
        """
        if len(html) <= max_chars:
            return html
        
        # Try to find body tag and extract from there
        body_start = html.find("<body")
        if body_start != -1:
            html = html[body_start:]
        
        # Truncate but try to keep it valid
        truncated = html[:max_chars]
        
        # Try to end at a tag boundary
        last_close = truncated.rfind(">")
        if last_close > max_chars * 0.8:  # At least 80% of max
            truncated = truncated[:last_close + 1]
        
        return truncated + "\n<!-- HTML truncated for brevity -->"
    
    def _parse_response(self, response_text: str, selector_name: str) -> HealingProposal:
        """
        Parse the LLM response into a HealingProposal.
        
        Handles JSON parsing and validation.
        """
        # Strip markdown code blocks if present
        response_text = response_text.strip()
        if response_text.startswith("```"):
            # Remove ```json or ``` from start
            response_text = response_text.split("\n", 1)[1]
        if response_text.endswith("```"):
            response_text = response_text.rsplit("\n", 1)[0]
        
        try:
            data = json.loads(response_text)
        except json.JSONDecodeError as e:
            raise Exception(f"Failed to parse LLM response as JSON: {e}\nResponse: {response_text}")
        
        # Validate required fields
        required_fields = ["new_selector", "reasoning", "confidence", "alternatives"]
        for field in required_fields:
            if field not in data:
                raise Exception(f"LLM response missing required field: {field}")
        
        return HealingProposal(
            selector_name=selector_name,
            new_selector=data["new_selector"],
            reasoning=data["reasoning"],
            confidence=float(data["confidence"]),
            alternative_selectors=data["alternatives"]
        )


class MockLLMHealer(SelectorHealer):
    """
    Mock LLM healer for testing.
    
    Returns predefined responses instead of calling an actual LLM.
    Uses MockLLMClient internally.
    """
    
    def __init__(self, mock_response: dict[str, Any] | None = None):
        """
        Initialize with optional mock response.
        
        Args:
            mock_response: Dict with keys: new_selector, reasoning, confidence, alternatives
        """
        self.mock_response = mock_response or {
            "new_selector": "div.mock-selector a[href]",
            "reasoning": "Mock reasoning for testing",
            "confidence": 0.95,
            "alternatives": ["div.fallback1 a", "article.fallback2 a"]
        }
        
        # Use MockLLMClient for consistency
        mock_json = json.dumps(self.mock_response)
        self.llm_client = MockLLMClient(mock_response=mock_json)
    
    async def heal_selector(
        self,
        failure: SelectorFailure,
        page_html: str,
        previous_attempt_context: str | None = None
    ) -> HealingProposal:
        """Return the mock response as a HealingProposal."""
        return HealingProposal(
            selector_name=failure.selector_name,
            new_selector=self.mock_response["new_selector"],
            reasoning=self.mock_response["reasoning"],
            confidence=self.mock_response["confidence"],
            alternative_selectors=self.mock_response["alternatives"]
        )

