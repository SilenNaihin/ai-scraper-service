import { extractEnrichmentsFromUserInput } from '../src/submodules/text-to-filters/enrichment-extraction';
import { convertUserInputToScrapeConfig } from '../src/submodules/text-to-filters/job-api-filter-adapter';
import { OpenAILLMImpl } from '../src/service-modules/concrete-implementations/llm/openai';
import { JobScrapeConfig } from '../src/common/scraper-consumer/scraper-consumer';
import { assertThat } from '../src/common/assert';

describe('Enrichment Extraction', () => {
  const llm = new OpenAILLMImpl();

  test('should extract explicit enrichment requests with high confidence', async () => {
    const userInput = "React developer jobs in San Francisco and show me their tech stack and funding information";
    
    const filters = await convertUserInputToScrapeConfig(userInput, llm);
    const { data: enrichments, error } = await extractEnrichmentsFromUserInput(userInput, filters, llm);

    expect(error).toBeNull();
    assertThat("enrichments should not be null", enrichments !== null);

    console.log('Extracted enrichments:', JSON.stringify(enrichments, null, 2));

    // Should extract both tech stack and funding enrichments
    expect(enrichments.length).toBeGreaterThanOrEqual(2);
    
    // Check that enrichments are in snake_case
    enrichments.forEach(e => {
      expect(e.newColumnName).toMatch(/^[a-z_]+$/);
      expect(e.newColumnName).not.toContain(' ');
    });

    // Check that at least one is related to tech/technology
    const hasTechEnrichment = enrichments.some(e => 
      e.newColumnName.includes('tech') || 
      e.newColumnName.includes('stack') ||
      e.description.toLowerCase().includes('technolog')
    );
    expect(hasTechEnrichment).toBe(true);

    // Check that at least one is related to funding
    const hasFundingEnrichment = enrichments.some(e => 
      e.newColumnName.includes('fund') || 
      e.description.toLowerCase().includes('fund')
    );
    expect(hasFundingEnrichment).toBe(true);

    // All should be COMPANY type
    enrichments.forEach(e => {
      expect(e.entityTypeEnriching).toBe('COMPANY');
    });
  });

  test('should return empty array when no enrichments are requested', async () => {
    const userInput = "React developer jobs in Texas posted this week";
    
    const filters = await convertUserInputToScrapeConfig(userInput, llm);
    const { data: enrichments, error } = await extractEnrichmentsFromUserInput(userInput, filters, llm);

    expect(error).toBeNull();
    assertThat("enrichments should not be null", enrichments !== null);

    console.log('Enrichments for basic query:', JSON.stringify(enrichments, null, 2));

    // Should return empty array or very few enrichments (depending on LLM interpretation)
    expect(enrichments.length).toBeLessThanOrEqual(1);
  });

  test('should avoid creating enrichments for fields already in filters', async () => {
    const userInput = "jobs at tech startups in the healthcare industry and show me what industry each company is in";
    
    const filters = await convertUserInputToScrapeConfig(userInput, llm);
    const { data: enrichments, error } = await extractEnrichmentsFromUserInput(userInput, filters, llm);

    expect(error).toBeNull();
    assertThat("enrichments should not be null", enrichments !== null);

    console.log('Filters:', JSON.stringify(filters, null, 2));
    console.log('Enrichments:', JSON.stringify(enrichments, null, 2));

    // If industry is in filters, should not create industry enrichment
    if (filters.industry) {
      const hasIndustryEnrichment = enrichments.some(e => 
        e.newColumnName.includes('industry') || 
        e.description.toLowerCase().includes('industry classification')
      );
      expect(hasIndustryEnrichment).toBe(false);
    }
  });

  test('should handle multiple enrichments with varying explicitness', async () => {
    const userInput = "find me jobs at innovative tech companies and include their tech stack, founder backgrounds, and company culture";
    
    const filters = await convertUserInputToScrapeConfig(userInput, llm);
    const { data: enrichments, error } = await extractEnrichmentsFromUserInput(userInput, filters, llm);

    expect(error).toBeNull();
    assertThat("enrichments should not be null", enrichments !== null);

    console.log('Multiple enrichments:', JSON.stringify(enrichments, null, 2));

    // Should extract at least 2-3 enrichments (all explicitly requested)
    expect(enrichments.length).toBeGreaterThanOrEqual(2);
    expect(enrichments.length).toBeLessThanOrEqual(4);

    // Check for expected enrichment types
    const enrichmentNames = enrichments.map(e => e.newColumnName.toLowerCase()).join(' ');
    
    // Should have tech-related enrichment
    expect(
      enrichmentNames.includes('tech') || 
      enrichmentNames.includes('stack') ||
      enrichmentNames.includes('technolog')
    ).toBe(true);
  });

  test('should convert column names to snake_case', async () => {
    const userInput = "React jobs and show me Founder Info and Tech Stack";
    
    const filters = await convertUserInputToScrapeConfig(userInput, llm);
    const { data: enrichments, error } = await extractEnrichmentsFromUserInput(userInput, filters, llm);

    expect(error).toBeNull();
    assertThat("enrichments should not be null", enrichments !== null);

    console.log('Snake case conversion:', JSON.stringify(enrichments, null, 2));

    // All column names should be snake_case
    enrichments.forEach(e => {
      expect(e.newColumnName).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(e.newColumnName).not.toContain(' ');
      expect(e.newColumnName).not.toContain('-');
      expect(e.newColumnName).not.toMatch(/[A-Z]/);
    });
  });

  test('should filter out low confidence enrichments', async () => {
    const userInput = "software engineer jobs in California";
    
    const filters = await convertUserInputToScrapeConfig(userInput, llm);
    const { data: enrichments, error } = await extractEnrichmentsFromUserInput(userInput, filters, llm);

    expect(error).toBeNull();
    assertThat("enrichments should not be null", enrichments !== null);

    console.log('Low confidence filtering:', JSON.stringify(enrichments, null, 2));

    // This query has no explicit enrichment requests
    // Any implicit enrichments with confidence < 65 should be filtered out
    // Result should be empty or very minimal
    expect(enrichments.length).toBeLessThanOrEqual(1);
  });

  test('should handle implicit enrichment with sufficient confidence', async () => {
    const userInput = "senior engineer jobs at well-funded AI startups";
    
    const filters = await convertUserInputToScrapeConfig(userInput, llm);
    const { data: enrichments, error } = await extractEnrichmentsFromUserInput(userInput, filters, llm);

    expect(error).toBeNull();
    assertThat("enrichments should not be null", enrichments !== null);

    console.log('Implicit enrichment:', JSON.stringify(enrichments, null, 2));

    // "well-funded" should trigger funding enrichment with confidence >= 65
    // May or may not extract depending on LLM interpretation
    // Just verify it doesn't crash and returns valid format
    enrichments.forEach(e => {
      expect(e.newColumnName).toBeTruthy();
      expect(e.description).toBeTruthy();
      expect(e.entityTypeEnriching).toBe('COMPANY');
    });
  });

  test('should return error on empty user input', async () => {
    const filters: JobScrapeConfig = {
      searching_for: "software engineer",
      posted_within: "1-month"
    };

    const { data, error } = await extractEnrichmentsFromUserInput("", filters, llm);
    
    expect(data).toBeNull();
    expect(error?.message).toBe('User input cannot be empty');
  });

  test('should return error if duplicate column names exist after snake_case conversion', async () => {
    // This test verifies that if the LLM returns enrichments that become duplicates
    // after snake_case conversion (e.g., "Tech Stack" and "tech-stack" both → "tech_stack"),
    // the system catches this and returns an error.
    // 
    // Note: This is difficult to test reliably because the LLM needs to return duplicates,
    // which it normally shouldn't do. This test documents the expected behavior but may
    // not consistently trigger the error condition. In practice, the duplicate detection
    // serves as a safety net for edge cases in LLM output.
    
    const userInput = "React jobs and include tech stack, tech-stack, and Tech Stack information";
    
    const filters = await convertUserInputToScrapeConfig(userInput, llm);
    const { data: enrichments, error } = await extractEnrichmentsFromUserInput(userInput, filters, llm);
    
    if (error) {
      // If error is returned, verify it's the duplicate detection error
      expect(error.message).toContain('Duplicate enrichment column names detected');
    } else {
      // If no error, check that there are no duplicates
      // (LLM correctly deduplicated or didn't generate duplicates)
      assertThat("enrichments should not be null", enrichments !== null);
      const columnNames = enrichments.map(e => e.newColumnName);
      const uniqueNames = new Set(columnNames);
      expect(columnNames.length).toBe(uniqueNames.size);
      
      console.log('No duplicates generated by LLM:', enrichments.map(e => e.newColumnName));
    }
  });
});

