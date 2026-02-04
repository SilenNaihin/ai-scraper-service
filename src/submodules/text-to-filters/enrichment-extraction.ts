import { z } from 'zod';
import { LLMImpl } from '../../service-modules/llm-interface';
import { EnrichmentDefinition } from './define-enrichments';
import { JobScrapeConfig } from '../../common/scraper-consumer/scraper-consumer';
import { toSnakeCase } from '../../common/general-helpers';
import { Result, success, failure } from '../../common/Result';
import { GeneralErrorValue } from '../../common/GeneralErrorValue';

/**
 * Confidence threshold for filtering enrichments.
 * Enrichments with confidence scores below this threshold will be excluded.
 */
export const ENRICHMENT_CONFIDENCE_THRESHOLD = 65;

/**
 * Zod schema for validating enrichment definitions with confidence scores.
 * Only COMPANY entity type is currently supported.
 */
const EnrichmentWithConfidenceSchema = z.object({
  newColumnName: z.string().min(1, "newColumnName must be a non-empty string"),
  description: z.string().min(1, "description must be a non-empty string"),
  entityTypeEnriching: z.enum(["COMPANY"], {
    errorMap: () => ({ message: "Only COMPANY entity type is currently supported" })
  }),
  confidence: z.number().min(0).max(100, "confidence must be between 0 and 100"),
});

const EnrichmentsArraySchema = z.array(EnrichmentWithConfidenceSchema);

interface EnrichmentExtractionExample {
  input: {
    userQuery: string;
    generatedFilters: Record<string, unknown>;
  };
  output: Array<{
    newColumnName: string;
    description: string;
    entityTypeEnriching: string;
    confidence: number;
  }>;
}

function formatUserInputForPrompt(userInput: string): string {
  return userInput.trim().toLowerCase()
    .replace(/[.!?]+$/, '');
}

/**
 * Creates the user prompt that includes both the original query and generated filters.
 * This allows the LLM to avoid creating enrichments for fields already in filters.
 */
function makeEnrichmentExtractionUserPrompt(
  userInput: string,
  generatedFilters: JobScrapeConfig
): string {
  const examples: EnrichmentExtractionExample[] = [
    {
      input: {
        userQuery: "react developer jobs in san francisco and show me their tech stack and funding information",
        generatedFilters: {
          searching_for: "React developer",
          posted_within: "1-month",
          location: "San Francisco"
        }
      },
      output: [
        {
          newColumnName: "tech stack",
          description: "Technologies, programming languages, frameworks, and tools used by the company",
          entityTypeEnriching: "COMPANY",
          confidence: 95
        },
        {
          newColumnName: "funding information",
          description: "Information about company funding rounds, investors, amounts raised, and current funding stage",
          entityTypeEnriching: "COMPANY",
          confidence: 95
        }
      ]
    },
    {
      input: {
        userQuery: "senior engineer jobs at well-funded ai startups",
        generatedFilters: {
          searching_for: "senior engineer",
          posted_within: "1-month",
          industry: "AI startup"
        }
      },
      output: [
        {
          newColumnName: "funding details",
          description: "Recent funding rounds, investment amounts, lead investors, and total funding raised",
          entityTypeEnriching: "COMPANY",
          confidence: 78
        }
      ]
    },
    {
      input: {
        userQuery: "react developer jobs in texas posted this week and show me where each company is located",
        generatedFilters: {
          searching_for: "React developer",
          posted_within: "1-week",
          location: "Texas"
        }
      },
      output: []
    },
    {
      input: {
        userQuery: "find me full-time jobs at fast-growing tech companies and include their tech stack and founder backgrounds",
        generatedFilters: {
          searching_for: "software engineer",
          posted_within: "1-month",
          industry: "tech",
          commitment: ["full-time"]
        }
      },
      output: [
        {
          newColumnName: "technology stack",
          description: "Programming languages, frameworks, databases, and development tools used by the company",
          entityTypeEnriching: "COMPANY",
          confidence: 95
        },
        {
          newColumnName: "founder information",
          description: "Information about company founders including names, professional backgrounds, and previous experience",
          entityTypeEnriching: "COMPANY",
          confidence: 95
        },
        {
          newColumnName: "growth metrics",
          description: "Company growth indicators including revenue growth, employee headcount growth, and market expansion",
          entityTypeEnriching: "COMPANY",
          confidence: 72
        }
      ]
    },
    {
      input: {
        userQuery: "jobs at tech startups in the healthcare industry and show me what industry each company is in",
        generatedFilters: {
          searching_for: "software engineer",
          posted_within: "1-month",
          industry: "healthcare tech startup"
        }
      },
      output: []
    }
  ];

  const exampleSections = examples.map((example, index) => `
# EXAMPLE INPUT ${index + 1}

${JSON.stringify(example.input, null, 2)}

# EXAMPLE OUTPUT ${index + 1}

${JSON.stringify(example.output, null, 2)}`).join('\n');

  return `
# INSTRUCTIONS

Extract enrichment requests from natural language job search queries. Enrichments are additional company data users want beyond basic job search filters.

## OUTPUT FORMAT

Return a JSON array of enrichment objects. Each object must have:
- **newColumnName**: Short descriptive name (e.g., "founder info", "tech stack")
- **description**: Detailed explanation of what information to retrieve
- **entityTypeEnriching**: Must be "COMPANY" (only supported type currently)
- **confidence**: Integer 0-100 based on how explicitly the user requested this enrichment

Return an empty array [] if no enrichments are requested.

## CONFIDENCE SCORING GUIDELINES

- **90-100**: User explicitly asks for this data ("show me their funding info", "include tech stack")
- **70-89**: Strong implicit need based on context ("well-funded startups" suggests funding info)
- **50-69**: Moderate implicit connection ("fast-growing companies" might suggest growth metrics)
- **30-49**: Weak implicit connection (speculative enrichments)
- **0-29**: Very speculative or tangential

## CRITICAL RULES

**Filter Overlap Prevention**: DO NOT create enrichments for fields already in the generated filters. Filters already constrain the search; enrichments provide ADDITIONAL information not captured by filters.

For example:
- If filters include \`industry: "tech startup"\`, DO NOT create an industry enrichment
- If filters include \`location: "San Francisco"\`, DO NOT create a location enrichment
- If filters include \`commitment: ["full-time"]\`, DO NOT create a job type enrichment

${exampleSections}

# REAL INPUT

${JSON.stringify({
  userQuery: formatUserInputForPrompt(userInput),
  generatedFilters: generatedFilters
}, null, 2)}

# REAL OUTPUT

[
`;
}

function checkForDuplicateEnrichmentColumnNames(enrichments: EnrichmentDefinition[]): string[] {
  const seenNames = new Set<string>();
  const duplicates = new Set<string>();
  
  for (const {newColumnName} of enrichments) {
    if (seenNames.has(newColumnName)) {
      duplicates.add(newColumnName);
    } else {
      seenNames.add(newColumnName);
    }
  }

  return Array.from(duplicates).sort();
}

export async function extractEnrichmentsFromUserInput(
  userInput: string,
  generatedFilters: JobScrapeConfig,
  llmImpl: LLMImpl
): Promise<Result<EnrichmentDefinition[], GeneralErrorValue>> {
  if (userInput.trim().length === 0) {
    return failure({ message: 'User input cannot be empty' });
  }

  try {
    const enrichmentsWithConfidence: EnrichmentDefinition[] = 
      await llmImpl.doOneShotCompletionToStructuredJson(
        null,
        makeEnrichmentExtractionUserPrompt(userInput, generatedFilters),
        EnrichmentsArraySchema
      );

    // Only run enrichments which meet the confidence threshold
    const filteredEnrichments: EnrichmentDefinition[] = enrichmentsWithConfidence
      .filter(rawEnrichment => (rawEnrichment.confidence ?? 0) >= ENRICHMENT_CONFIDENCE_THRESHOLD)
      .map(rawEnrichment => ({
        // Mapping the key here is important. While probably not an issue in practice,
        // this catches the case where LLM returns a non-snake-case kay.
        newColumnName: toSnakeCase(rawEnrichment.newColumnName),
        description: rawEnrichment.description,
        entityTypeEnriching: rawEnrichment.entityTypeEnriching,
      }));

    const duplicates: string[] = checkForDuplicateEnrichmentColumnNames(filteredEnrichments);
    
    if (duplicates.length > 0) {
      return failure({
        message: `Duplicate enrichment column names detected after conversion: ${duplicates.join(', ')}`
      });
    }

    return success(filteredEnrichments);
  } catch (error) {
    const message: string = error instanceof Error ? error.message : 'Unknown error';
    return failure({ message: `Failed to extract enrichments from user input: ${message}` });
  }
}
