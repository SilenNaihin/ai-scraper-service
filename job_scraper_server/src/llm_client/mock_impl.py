from .interface import LLMClient


class MockLLMClient(LLMClient):
    mock_response: str
    
    @staticmethod
    def are_prerequisites_satisfied() -> bool:
        return True
    
    def __init__(self, mock_response: str = "Mock LLM response"):
        self.mock_response = mock_response
    
    async def generate_completion(
        self,
        system_prompt: str | None,
        user_prompt: str,
        max_tokens: int = 1000,
        temperature: float = 0.1
    ) -> str:
        return self.mock_response

