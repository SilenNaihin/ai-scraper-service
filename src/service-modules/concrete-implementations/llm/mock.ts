import { LLMImpl } from "../../llm-interface";

/**
 * A mock LLM implementation that returns placeholder responses.
 * Useful for testing and development without making actual API calls.
 */
class MockLLMImpl extends LLMImpl {
  async doOneShotCompletion(_: string | null, input: string): Promise<string> {
    return Promise.resolve(`((MOCKED)): ${input}`);
  }
}

export const MockLLM = new MockLLMImpl();
