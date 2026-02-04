# text-to-filters

This module implements a basic system that uses LLMs to convert arbitrary plaintext user
input into a structured, predefined query format directly usable with with the
[job_scraper_server](../../../job_scraper_server/).

The system isn't generalized, but can serve as a decent example for how to handle
this process in practice.

Additionally, this module extracts enrichment requests from user queries using a similar LLM-based approach.

## Quick Start

```typescript
import { convertUserInputToScrapeConfig } from './job-api-filter-adapter';
import { OpenAILLMImpl } from '../../service-modules/concrete-implementations/llm/openai';

// Initialize LLM service
const llmImpl = new OpenAILLMImpl();

// Convert natural language to structured config
const config = await convertUserInputToScrapeConfig(
  "remote React developer jobs posted this week",
  llmImpl
);

console.log(config);
// Output: {
//   searching_for: "React developer",
//   posted_within: "1-week",
//   location: "remote",
//   commitment: ["FULL_TIME", "CONTRACT"]
// }
```

## Purpose in Pipeline

The **text-to-filters** module implements three things:

- Conversion from user input into scrape query JSON (`convertUserInputToScrapeConfig`)
- Extraction of basic enrichment definitions from natural language user input (`extractEnrichmentsFromUserInput`)
- Conversion from high-level enrichment definitions into comprehensive crawling strategies (`planEnrichmentCrawlStrategies`)

## Entrypoints

### `convertUserInputToScrapeConfig()`

```typescript
async function convertUserInputToScrapeConfig(
  userInput: string,
  llmImpl: LLMImpl
): Promise<JobScrapeConfig>
```

**Input**: Natural language query (e.g., "remote React developer jobs posted this week")

**Output**: Structured `JobScrapeConfig` object with:

- `searching_for` (required): Job title or role
- `posted_within` (required): Time range ("1-day" | "3-days" | "1-week" | "1-month")
- `location` (optional): Geographic location or "remote"
- `commitment` (optional): Employment types (full-time, contract, part-time, internship)
- `distance_from_location` (optional): Distance radius
- `industry` (optional): Industry or company type

**Example**:

```typescript
import { convertUserInputToScrapeConfig } from './job-api-filter-adapter';
import { OpenAILLMImpl } from '../../service-modules/concrete-implementations/llm/openai';

const llm = new OpenAILLMImpl();
const config = await convertUserInputToScrapeConfig(
  "software developer jobs in Texas posted today",
  llm
);

// Result:
// {
//   searching_for: "software developer",
//   posted_within: "1-day",
//   location: "Texas"
// }
```

### `extractEnrichmentsFromUserInput()`

Extracts a list of high-level enrichment definitions from user input.
This is done after extracting the list of filters (text-to-filters)
to ensure extracted enrichments don't overlap with the filters.
If `planEnrichmentCrawlStrategies()` is considered a pre-planning phase,
then this is the function that decides what we need to plan for.

```typescript
async function extractEnrichmentsFromUserInput(
  userInput: string,
  generatedFilters: JobScrapeConfig,
  llmImpl: LLMImpl
): Promise<Result<EnrichmentDefinition[], GeneralErrorValue>>
```

**Example**:

```typescript
import { extractEnrichmentsFromUserInput } from './enrichment-extraction';
import { convertUserInputToScrapeConfig } from './job-api-filter-adapter';
import { OpenAILLMImpl } from '../../service-modules/concrete-implementations/llm/openai';

const llm = new OpenAILLMImpl();
const userInput = "React developer jobs in Austin and show me their tech stack and funding info";

// First extract filters
const filters = await convertUserInputToScrapeConfig(userInput, llm);

// Then extract enrichments (filters are passed to avoid overlap)
const { data: enrichments, error } = await extractEnrichmentsFromUserInput(
  userInput,
  filters,
  llm
);

if (enrichments) {
  console.log(enrichments);
  // [
  //   { newColumnName: "tech_stack", description: "Technologies...", entityTypeEnriching: "COMPANY" },
  //   { newColumnName: "funding_info", description: "Funding rounds...", entityTypeEnriching: "COMPANY" }
  // ]
}
```

**Filter Overlap Prevention**: If the user asks for something already captured by a filter (e.g., "show me where each company is located" when `location` is already in filters), no enrichment is created for that field.

### `planEnrichmentCrawlStrategies()`

Converts high-level enrichment definitions into concrete web crawling strategies.
This is a **pre-planning phase** executed once per pipeline run before processing any
jobs. In other words, this expands the vague enrichment definitions given by the
user (and extracted via `extractEnrichmentsFromUserInput()`) into more comprehensive
prompts and a search strategy.

```typescript
async function planEnrichmentCrawlStrategies(
  llmImpl: LLMImpl,
  enrichments: EnrichmentDefinition[]
): Promise<EnrichmentDefinitionWithSerpStrategy[]>
```

**Input**: Array of `EnrichmentDefinition` objects specifying what information to gather:

```typescript
interface EnrichmentDefinition {
  newColumnName: string;        // Field name for results (e.g., "founder_info")
  description: string;           // What information to retrieve
  entityTypeEnriching: EntityType;   // Currently only "COMPANY" supported
}
```

**Output**: Array of `EnrichmentDefinitionWithSerpStrategy` containing:

```typescript
interface EnrichmentDefinitionWithSerpStrategy {
  definition: EnrichmentDefinition;
  serpStrategy: {
    lookingFor: string;          // Detailed extraction instructions for crawler
    serpQueryTemplate: string;   // Search query template with placeholders
  };
}
```

**Example**:

```typescript
import { planEnrichmentCrawlStrategies } from './define-enrichments';

const enrichments = [
  {
    newColumnName: "founder_info",
    description: "Information about company founders including names and backgrounds",
    entityTypeEnriching: "COMPANY"
  },
  {
    newColumnName: "tech_stack",
    description: "Technologies, programming languages, and frameworks used by the company",
    entityTypeEnriching: "COMPANY"
  }
];

const strategies = await planEnrichmentCrawlStrategies(llm, enrichments);

// Result for "founder_info":
// {
//   definition: { ... },
//   serpStrategy: {
//     lookingFor: "Information about the company's founders and founding team...",
//     serpQueryTemplate: "{companyName} founders CEO executive team contact"
//   }
// }
```
