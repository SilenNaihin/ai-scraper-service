import { convertUserInputToScrapeConfig } from '../src/submodules/text-to-filters/job-api-filter-adapter';
import { OpenAILLMImpl } from '../src/llm-impls/openai';

describe('Text to Filters Conversion', () => {
  test('should convert realistic user input to proper ScrapeConfig using OpenAI', async () => {
    const llm = new OpenAILLMImpl();
    
    const result = await convertUserInputToScrapeConfig(
      "jobs this week senior react dev at SF startups", 
      llm
    );

    // Print the actual result for visibility
    console.log('Generated ScrapeConfig:', JSON.stringify(result, null, 2));

    // Verify the expected conversion
    expect(result.searching_for.toLowerCase()).toContain("react");
    expect(result.searching_for.toLowerCase()).toContain("senior");
    expect(result.posted_within).toBe("1-week");
    expect(result.location).toContain("San Francisco");
    expect(result.industry).toContain("startup");
    expect(result.dry_run).toBeUndefined(); // Should not be set by LLM
  });
});
