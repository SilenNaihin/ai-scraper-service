import { LLMImpl } from "../../service-modules/llm-interface";
import { z } from "zod";

/**
 * Valid entity types for enrichment operations.
 * Currently only COMPANY is supported. JOB and PERSON are reserved for future use.
 */
export type EntityType = "COMPANY";

/**
 * Defines what information should be enriched for a given entity type.
 * This is the input configuration that describes high-level enrichment goals.
 */
export interface EnrichmentDefinition {
  /** The name of the column/field where enrichment results will be stored */
  newColumnName: string;
  
  /** Human-readable description of what information we want to retrieve */
  description: string;
  
  /** The type of entity being enriched - will be uppercased */
  entityTypeEnriching: EntityType;
  
  /** 
   * Optional confidence score (0-100) indicating how confident we are that the user requested this enrichment.
   * Used during extraction phase; typically omitted when passing enrichments to planning phase.
   */
  confidence?: number;
}

/**
 * The SERP-based strategy for crawling enrichment data.
 * Generated from an EnrichmentDefinition during the pre-planning phase.
 */
export interface EnrichmentSerpStrategy {
  /** The detailed prompt used by the crawler to extract relevant information */
  lookingFor: string;
  
  /** Template string for generating search queries per entity (e.g., "{companyName} founder contact information") */
  serpQueryTemplate: string;
}

/**
 * This is the output of the pre-planning phase and input to the enrichment execution phase.
 * Grouping using composition this way to make it easier to pass the appropriate portion around.
 */
export interface EnrichmentDefinitionWithSerpStrategy {
  definition: EnrichmentDefinition;
  serpStrategy: EnrichmentSerpStrategy;
}

// Zod schema for validating LLM-generated enrichment strategies
const EnrichmentSerpStrategySchema = z.object({
  lookingFor: z.string().min(1, "lookingFor must be a non-empty string"),
  serpQueryTemplate: z.string().min(1, "serpQueryTemplate must be a non-empty string"),
});

interface PromptExample {
  input: EnrichmentDefinition;
  output: EnrichmentSerpStrategy;
}

/**
 * Generates a user prompt for converting an enrichment definition into a crawl strategy.
 */
function makeEnrichmentPlanningUserPrompt(enrichment: EnrichmentDefinition): string {
  const normalizedEntityType: string = enrichment.entityTypeEnriching.toUpperCase();
  const examples: PromptExample[] = [
    {
      input: {
        newColumnName: "founder_info",
        description: "Information about company founders including their names, backgrounds, and contact details",
        entityTypeEnriching: "COMPANY"
      },
      output: {
        lookingFor: "Information about the company's founders and founding team. This includes (but is not limited to):\n- Full names of founders and co-founders\n- Professional backgrounds and previous roles\n- Educational background\n- Current roles and titles\n- Publicly available contact information (email, LinkedIn, Twitter)\n\nThis does NOT include information about current non-founding executives unless they are explicitly mentioned as co-founders. When evaluating sufficiency, founder names and basic backgrounds are essential; contact information and detailed histories are ideal but not required. Look for founder bios, about pages, press releases, and team pages.",
        serpQueryTemplate: "{companyName} founders CEO executive team contact"
      }
    },
    {
      input: {
        newColumnName: "tech_stack",
        description: "Technologies, programming languages, and frameworks used by the company",
        entityTypeEnriching: "COMPANY"
      },
      output: {
        lookingFor: "Information about the company's technical infrastructure and technology stack. This includes:\n- Programming languages (e.g., Python, JavaScript, Go, Java)\n- Frameworks and libraries (e.g., React, Django, Node.js, Spring)\n- Databases (e.g., PostgreSQL, MongoDB, MySQL)\n- Cloud providers and infrastructure (AWS, Azure, GCP)\n- Development and deployment tools\n\nThis does NOT include information about technologies used by the company's clients or partners, only what the company itself uses internally. When evaluating sufficiency, at least 2-3 core technologies are essential; comprehensive stack details are ideal but not required. Look for engineering blogs, job postings, tech talks, and developer documentation.",
        serpQueryTemplate: "{companyName} technology stack engineering blog tools"
      }
    },
    {
      input: {
        newColumnName: "recent_funding",
        description: "Recent funding rounds, investment amounts, and investor information",
        entityTypeEnriching: "COMPANY"
      },
      output: {
        lookingFor: "Information about the company's recent fundraising activities. This includes:\n- Funding round types (seed, Series A, B, C, etc.)\n- Amounts raised in each round\n- Company valuation (if disclosed)\n- Lead investors and participating investors\n- Dates of funding announcements\n- Total funding raised to date\n\nThis does NOT include funding information about the company's portfolio companies or investments the company has made in others. When evaluating sufficiency, at least one recent funding round with amount and date is essential; investor details and valuations are ideal but not required. Look for press releases, news articles from tech publications (TechCrunch, VentureBeat), and investor announcements.",
        serpQueryTemplate: "{companyName} funding Series A investment raised"
      }
    },
    {
      input: {
        newColumnName: "culture_benefits",
        description: "Information about company culture, work environment, and employee benefits",
        entityTypeEnriching: "COMPANY"
      },
      output: {
        lookingFor: "Information about the company's workplace culture and employee benefits. This includes:\n- Core company values and mission\n- Work environment type (remote, hybrid, in-office)\n- Employee benefits packages (health, retirement, etc.)\n- Perks and amenities\n- Professional development opportunities\n- Work-life balance policies\n- Diversity and inclusion initiatives\n- Employee testimonials and reviews\n\nThis does NOT include information about the company's customer service culture or client-facing values, only internal workplace culture. When evaluating sufficiency, basic culture description and work environment type are essential; detailed benefits and employee testimonials are ideal but not required. Look for careers pages, employee reviews on Glassdoor/Indeed, benefits descriptions, and culture statements on the company website.",
        serpQueryTemplate: "{companyName} culture benefits perks employee reviews"
      }
    }
  ];
  
  // Generate example sections using map
  const exampleSectionsWithHeaders = examples.map((example, index) => `
# EXAMPLE INPUT ${index + 1}

${JSON.stringify(example.input, null, 2)}

# EXAMPLE OUTPUT ${index + 1}

${JSON.stringify(example.output, null, 2)}`).join('\n');
  
  return `
# INSTRUCTIONS

Given an enrichment definition, convert it into a concrete web crawling strategy. The output must be in
strict JSON format: {"lookingFor": string, "serpQueryTemplate": string}.

The **lookingFor** field should be a comprehensive crawling instruction that includes:
- Opening statement of what information to gather
- Specific data points to extract (use bullet format or inline list)
- Exclusion criteria (what to ignore or avoid)
- Source hints (where this information is typically found)
- Evaluation guidance (what's essential vs optional, helps the evaluator know when to stop)

The lookingFor prompt must be entity-agnostic (use placeholders like "the company" not specific names),
detailed enough for both extraction AND evaluation, and clearly distinguish between required and
nice-to-have information.

The **serpQueryTemplate** field should be a short, effective search query (3-8 words) with placeholders
like {companyName}, {companyDomain}, {personName}, etc. Design it to return highly relevant results
from search engines while being specific enough to avoid irrelevant results.

${exampleSectionsWithHeaders}

# REAL INPUT

${JSON.stringify({
  newColumnName: enrichment.newColumnName,
  description: enrichment.description,
  entityTypeEnriching: normalizedEntityType
}, null, 2)}

# REAL OUTPUT

{
`;
}

/**
 * Pre-planning phase: Converts enrichment definitions into crawl strategies using LLM.
 * This is executed once per pipeline run, before processing any jobs.
 * 
 * For each enrichment definition, the LLM generates:
 * - lookingFor: A detailed prompt for the crawler to extract relevant information
 * - serpQueryTemplate: A search query template for finding relevant pages via SERP
 * 
 * @throws Error if LLM fails to generate valid strategies
 */
export function planEnrichmentCrawlStrategies(
  llmImpl: LLMImpl,
  enrichments: EnrichmentDefinition[]
): Promise<EnrichmentDefinitionWithSerpStrategy[]> {
  return Promise.all(
    enrichments.map((enrichment) => planSingleEnrichmentCrawlStrategy(llmImpl, enrichment))
  );
}

async function planSingleEnrichmentCrawlStrategy(
  llmImpl: LLMImpl,
  enrichment: EnrichmentDefinition
): Promise<EnrichmentDefinitionWithSerpStrategy> {
  try {
    return {
      definition: enrichment,
      serpStrategy: await llmImpl.doOneShotCompletionToStructuredJson(
        null,
        makeEnrichmentPlanningUserPrompt(enrichment),
        EnrichmentSerpStrategySchema
      ),
    };
  }
  catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error(`  ✗ Failed to plan strategy for "${enrichment.newColumnName}": ${errorMessage}`);
    throw new Error(
      `Failed to plan enrichment strategy for "${enrichment.newColumnName}": ${errorMessage}`
    );
  }
}