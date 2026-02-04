# job-workflows

This module contains a reference implementation for the complete enrichment and processing of
job listing records. It's mostly an intelligent wrapper around enrichment definitions, web
crawler functionality, and a "people search" module.

See the [job-workflows writeup](../../../writing/job-workflows.md) for more of the decision-making process that went into this
implementation.

## Quick Start

```typescript
import { processJob } from './process-job';
import { planEnrichmentCrawlStrategies } from '../text-to-filters/define-enrichments';
import { OpenAILLMImpl } from '../../service-modules/concrete-implementations/llm/openai';
import { BraveSerpImpl } from '../../service-modules/concrete-implementations/serp/brave';
import { EnrichmentCache } from '../../enrichment-cache';
import { ApolloPeopleSearch } from './service-modules/concrete-implementations/people-search/ApolloPeopleSearch';
import { MockNotifier } from '../../service-modules/concrete-implementations/notifier/mock';

// Initialize services
const llmImpl = new OpenAILLMImpl();
const serpImpl = new BraveSerpImpl();
const notifier = new MockNotifier();
const enrichmentCache = new EnrichmentCache();
const peopleSearchImpl = new ApolloPeopleSearch(llmImpl, notifier);

// Define what additional info you want
const enrichments = [
  {
    newColumnName: "tech_stack",
    description: "Technologies and programming languages used by the company",
    entityTypeEnriching: "COMPANY"
  }
];

// Plan enrichment strategies (once per pipeline run)
const plannedEnrichments = await planEnrichmentCrawlStrategies(llmImpl, enrichments);

// Process a job (add company info + contacts)
const rawJob = {
  listing_url: "https://example.com/job/123",
  title: "Senior React Developer",
  company_name: "Acme Corp",
  company_domain: "acme.com",
  // ... other job fields
};

const enrichedJob = await processJob(
  llmImpl, serpImpl, enrichmentCache, peopleSearchImpl,
  rawJob, plannedEnrichments
);

console.log(`Found ${enrichedJob.contacts.length} contacts at ${enrichedJob.hiringCompany.name}`);
console.log(`Tech stack: ${enrichedJob.hiringCompany.enrichments.tech_stack}`);
```

## Purpose in Pipeline

The job workflow reference implementation takes the minimal job details we retrieve
from a listing, crawls for additional company information, and retrieves a list of people at
the company a hiring firm is most likely to find success by contacting.

## Entrypoints

### `processJob()`

```typescript
async function processJob(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  enrichmentCache: EnrichmentCache,
  peopleSearchImpl: PeopleSearchImpl,
  job: JobResult,
  plannedEnrichments: EnrichmentDefinitionWithSerpStrategy[]
): Promise<ProcessedJobResult>
```

`plannedEnrichments` is the set of enrichment definitions to be instantiated using
`generateSearchQueryFromTemplate(...)`. See the [ai-web-crawler README](../ai-web-crawler/README.md) for more details.

## The Processing Pipeline

The `processJob()` function executes a multi-stage enrichment pipeline:

1. **Enrichment Planning**: Enrichments are planned once for the whole batch of jobs. This is done internally using an LLM - it fleshes out a more complete prompt for the crawler to use directly.

2. **Domain Discovery** (if needed): If the job listing doesn't include a company domain, the system searches via SERP and uses an LLM to identify the official company website with a confidence threshold (70%).

3. **Base Company Enrichment**: Crawl the company's website for initial company information (description, industry, employee count, etc.). It isn't always present in job listings.

4. **Dynamic Enrichments**: Execute a crawl for each planned enrichment. The actual SERP request is built using `generateSearchQueryFromTemplate(...)` for each company, per enrichment. Results are cached to avoid duplicate crawls.

5. **People Search**: Find up to 5 high-quality contacts at the company. Since the reference implementation is targeted toward staffing firms, we search for hiring managers, recruiters, and other potential decision-makers.

## Usage Example

```typescript
import { processJob } from './process-job';
import { OpenAILLMImpl } from '../../service-modules/concrete-implementations/llm/openai';
import { BraveSerpImpl } from '../../service-modules/concrete-implementations/serp/brave';
import { EnrichmentCache } from '../../enrichment-cache';
import { ApolloPeopleSearch } from './service-modules/concrete-implementations/people-search/ApolloPeopleSearch';
import { MockNotifier } from '../../service-modules/concrete-implementations/notifier/mock';
import { planEnrichmentCrawlStrategies } from '../text-to-filters/define-enrichments';

// Initialize services
const llmImpl = new OpenAILLMImpl();
const serpImpl = new BraveSerpImpl();
const notifier = new MockNotifier();
const enrichmentCache = new EnrichmentCache();
const peopleSearchImpl = new ApolloPeopleSearch(llmImpl, notifier);

// Define enrichments
const enrichmentDefinitions = [
  {
    newColumnName: "funding_info",
    description: "Recent funding rounds, investment amounts, and investor information",
    entityTypeEnriching: "COMPANY"
  }
];

// Plan enrichment strategies (once per pipeline run)
const plannedEnrichments = await planEnrichmentCrawlStrategies(
  llmImpl,
  enrichmentDefinitions
);

// Process a job
const rawJob = {
  listing_url: "https://example.com/job/123",
  job_board_urls: ["https://linkedin.com/jobs/123"],
  title: "Senior Software Engineer",
  company_name: "Acme Corp",
  company_location: "San Francisco, CA",
  company_domain: "acme.com",
  attributes: { 
    job_type: ["FULL_TIME"],
    posted_on: "2025-11-04T17:08:14.036488+00:00"
  },
  description: "We're looking for a senior engineer..."
};

const enrichedJob = await processJob(
  llmImpl,
  serpImpl,
  enrichmentCache,
  peopleSearchImpl,
  rawJob,
  plannedEnrichments
);

console.log(enrichedJob.hiringCompany.description);
console.log(enrichedJob.hiringCompany.enrichments.funding_info);
console.log(`Found ${enrichedJob.contacts.length} contacts`);
```

## Output Types

### `ProcessedJobResult`

The main return type from `processJob()`:

```typescript
class ProcessedJobResult {
  title: string;
  description: string | null;
  listing_url: string;
  job_board_urls: string[];
  company_location: string | null;
  attributes: ProcessedJobResultAttributes;
  hiringCompany: EnrichedCompany;
  contacts: Contact[];
}
```

### `EnrichedCompany`

Contains all gathered company information:

```typescript
type EnrichedCompany = {
  // Required
  name: string;
  
  // Basic info (populated from company website crawl)
  website: string | null;
  linkedinUrl: string | null;
  fullLocation: string | null;
  description: string | null;
  tagline: string | null;
  logoUrl: string | null;
  primaryIndustry: string | null;
  
  // Location
  headquartersCountry: string | null;
  
  // Size info
  employeeCountExact: number | null;
  companySizeCategory: 
    | "SOLO"           // 1 employee
    | "STARTUP"        // 2-10 employees
    | "SMALL"          // 11-50 employees
    | "MIDSIZE"        // 51-200 employees
    | "LARGE"          // 201-500 employees
    | "ENTERPRISE_SMALL"   // 501-1000 employees
    | "ENTERPRISE_MEDIUM"  // 1001-5000 employees
    | "ENTERPRISE_LARGE"   // 5001-10000 employees
    | "ENTERPRISE_XL"      // 10000+ employees
    | null;
  
  // Classification
  companyCategory: "FRANCHISE" | null;
  
  // Dynamic enrichments (from user-requested enrichments)
  enrichments: Record<string, EnrichmentResult>;
};
```

### `EnrichmentResult`

The result of a single enrichment crawl:

```typescript
interface EnrichmentResult {
  value: string | null;  // null if information was not found
}
```
