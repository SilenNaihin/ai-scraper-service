import { z } from 'zod';
import { LLMImpl } from '../../service-modules/llm-interface';
import { JobScrapeConfig } from '../../common/scraper-consumer/scraper-consumer';

// Zod schema for ScrapeConfig validation (excluding dry_run)
const ScrapeConfigSchema = z.object({
  searching_for: z.string().min(1, "searching_for is required and cannot be empty"),
  posted_within: z.enum(["1-day", "3-days", "1-week", "1-month"]),
  location: z.string().optional(),
  commitment: z.array(z.enum(["full-time", "contract", "part-time", "internship"])).optional(),
  distance_from_location: z.string().optional(),
  industry: z.string().optional(),
});

type ValidatedScrapeConfig = z.infer<typeof ScrapeConfigSchema>;

// System prompt for converting natural language to ScrapeConfig
const SYSTEM_PROMPT = `# Job Search Query to ScrapeConfig Conversion System

You are an expert at converting natural language job search queries into structured ScrapeConfig objects.
Your goal is to generate filters that find exactly what the user requested.

## CORE CONSTRAINTS
- All fields must match the exact schema provided
- searching_for and posted_within are REQUIRED fields
- Use appropriate values for each field type
- Return valid JSON only

## FIELD STRATEGY GUIDE

### Required Fields:
- **searching_for**: The main job title, role, or skill being searched for (e.g., "software developer", "data scientist", "React developer")
- **posted_within**: How recently the job was posted. Must be one of: "1-day", "3-days", "1-week", "1-month"

### Optional Fields:
- **location**: Geographic location (city, state, country, or "remote")
- **commitment**: Array of employment types. Valid values: "full-time", "contract", "part-time", "internship"
- **distance_from_location**: Distance radius from location (e.g., "25 miles", "50km")
- **industry**: Industry or company type (e.g., "tech", "healthcare", "finance", "startup")

## DOMAIN-SPECIFIC GUIDELINES

### Time Period Mapping:
- "today" or "posted today" → "1-day"
- "this week" or "recent" → "1-week"  
- "past few days" → "3-days"
- "this month" or unspecified → "1-month"

### Location Handling:
- Cities: Use full city names ("San Francisco", "New York")
- States: Use full state names ("California", "Texas")
- Remote work: Use "remote"
- Multiple locations: Choose the primary one mentioned

### Job Title Processing:
- Extract the core role/skill from the query
- Include relevant technologies if mentioned (e.g., "React developer", "Python engineer")
- Keep it concise but descriptive

## EXAMPLES

Input: "software developer jobs in texas posted today"
Output: {
  "searching_for": "software developer",
  "posted_within": "1-day",
  "location": "Texas"
}

Input: "remote project manager in US"
Output: {
  "searching_for": "project manager",
  "posted_within": "1-month",
  "location": "remote"
}

Input: "full-time data scientist positions in California"
Output: {
  "searching_for": "data scientist",
  "posted_within": "1-month",
  "location": "California",
  "commitment": ["full-time"]
}

Input: "contract frontend developer jobs posted this week"
Output: {
  "searching_for": "frontend developer",
  "posted_within": "1-week",
  "commitment": ["contract"]
}

Input: "senior React engineer at tech startups in San Francisco"
Output: {
  "searching_for": "senior React engineer",
  "posted_within": "1-month",
  "location": "San Francisco",
  "industry": "tech startup"
}

## AVAILABLE FIELDS
- searching_for (required string): Job title, role, or primary skill
- posted_within (required enum): "1-day" | "3-days" | "1-week" | "1-month"
- location (optional string): Geographic location or "remote"
- commitment (optional array): ["full-time", "contract", "part-time", "internship"]
- distance_from_location (optional string): Distance radius from location
- industry (optional string): Industry type or company category

## OUTPUT FORMAT
Return a JSON object with the fields above. Ensure all required fields are present and all values match the expected types and constraints.

## VALIDATION CHECKLIST
1. ✓ searching_for is present and non-empty
2. ✓ posted_within is one of the valid enum values
3. ✓ commitment array contains only valid enum values if present
4. ✓ All field names match exactly
5. ✓ JSON is properly formatted`;

/**
 * Formats user input to match the style of examples in the prompt for better LLM adherence
 */
function formatUserInputForPrompt(userInput: string): string {
  return userInput.trim().toLowerCase()
    .replace(/[.!?]+$/, '');
}

/**
 * Converts natural language user input into a structured ScrapeConfig object
 * @param userInput - Natural language job search query
 * @param llmImpl - LLM implementation to use for conversion
 * @returns Promise<ScrapeConfig> - Validated ScrapeConfig object
 * @throws Error - When conversion fails for any reason
 */
export async function convertUserInputToScrapeConfig(
  userInput: string, 
  llmImpl: LLMImpl
): Promise<JobScrapeConfig> {
  if (!userInput || userInput.trim().length === 0) {
    throw new Error('ValueError: User input cannot be empty');
  }

  try {
    return await llmImpl.doOneShotCompletionToStructuredJson(
      SYSTEM_PROMPT,
      formatUserInputForPrompt(userInput),
      ScrapeConfigSchema
    );
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`ValueError: Failed to convert user input to ScrapeConfig: ${error.message}`);
    } else {
      throw new Error('ValueError: Failed to convert user input to ScrapeConfig: Unknown error');
    }
  }
}
