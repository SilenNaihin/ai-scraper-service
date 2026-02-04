# ai-web-crawler

This module implements a crawling system on top of the [job_scraper_server](../../../job_scraper_server) single-page scraper.
It provides a single generalized function `agenticCrawl` a system can use to retrieve unstructured information about "any" topic whose
information is reasonably and freely available on the open web.

See the [ai-web-crawler writeup](../../../writing/ai-web-crawler.md) for more information about the implementation.

## Purpose in Pipeline

In a job processing pipeline, the **ai-web-crawler** module is used to enrich an existing job listing with additional information
that wasn't readily available in the listing. The example implementation uses it to retrieve additional details about a company.

## Quick Start

```typescript
import { agenticCrawl } from './crawler';
import { OpenAILLMImpl } from '../../service-modules/concrete-implementations/llm/openai';
import { BraveSerpImpl } from '../../service-modules/concrete-implementations/serp/brave';

const llmImpl = new OpenAILLMImpl();
const serpImpl = new BraveSerpImpl();

// Define what we're looking for
const lookingFor = `
Information about the company's technology stack.

<essential>
- At least 2-3 core programming languages
- Primary framework or platform
</essential>

<optional>
- Databases and cloud providers
- Development tools
</optional>
`;

// Crawl starting from a known URL
const { data: techStack, error } = await agenticCrawl(
  llmImpl,
  serpImpl,
  lookingFor,
  { type: 'given-urls', urls: ['https://acme.com'] }
);

if (error) {
  console.error('Failed:', error.message);
} else {
  console.log(techStack);
}
```

## Entrypoints

### `agenticCrawl(...)`

```typescript
async function agenticCrawl(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  lookingFor: string,
  startingPoint: CrawlStartingPoint
): Promise<Result<string, GeneralErrorValue>>;
```

**Starting Point Types**:

```typescript
type CrawlStartingPoint =
  | { type: 'given-urls'; urls: string[] }           // Start from known URLs
  | { type: 'serp-find-urls'; query: string; resultLimit: number };  // Search first
```

## Usage Example: Complete Flow

```typescript
import { agenticCrawl, CrawlStartingPoint } from './crawler';
import { OpenAILLMImpl } from '../../service-modules/concrete-implementations/llm/openai';
import { BraveSerpImpl } from '../../service-modules/concrete-implementations/serp/brave';

const llmImpl = new OpenAILLMImpl();
const serpImpl = new BraveSerpImpl();

function determineStartingPoint(
  companyUrl: string | null,
  companyName: string
): CrawlStartingPoint {
  if (companyUrl) {
    return { type: 'given-urls', urls: [companyUrl] };
  }

  return {
    type: 'serp-find-urls',
    query: `${companyName} technology stack engineering blog tools`,
    resultLimit: 5,
  };
}

// Define what we're looking for with clear sufficiency criteria
const lookingFor = `
Information about the company's technology stack. This includes the programming languages they use, frameworks and libraries, databases, and cloud providers. This does NOT include technologies used by their clients or partners. Look for engineering blogs, job postings, and tech talks.

<essential>
- At least 2-3 core programming languages (e.g., Python, JavaScript, Go)
- Primary framework or platform (e.g., React, Django, Node.js)
</essential>

<optional>
- Databases (e.g., PostgreSQL, MongoDB)
- Cloud providers (AWS, Azure, GCP)
- Development tools and infrastructure
- Complete technology stack details
</optional>
`;

// Determine starting point based on available information
const companyUrl = 'https://acme.com'; // or null if not available
const startingPoint = determineStartingPoint(companyUrl, 'Acme Corp');

// Crawl for information
const { data: techStack, error } = await agenticCrawl(
  llmImpl,
  serpImpl,
  lookingFor,
  startingPoint
);

if (error) {
  console.error('Failed to gather tech stack:', error.message);
} else {
  console.log('Tech Stack Information:');
  console.log(techStack);
}
```

### `generateSearchQueryFromTemplate(...)`

```typescript
async function generateSearchQueryFromTemplate(
  llmImpl: LLMImpl,
  serpQueryTemplate: string,
  entityContext: string
): Promise<string>;
```

- `serpQueryTemplate` is a template string with placeholders like `{companyName}`, `{companyDomain}` for the LLM to fill in.
- `entityContext` is a string containing entity information for filling placeholders. For example, this ideally contains initial company details like the domain, company name, and maybe some other relevant information from the job listing.

This function is helpful when you want to pre-define an enrichment, but don't want an LLM to have to reason through the entire context of
the enrichment every time you want it applied. This is implemented with an LLM because we wanted to give the system some additional
freedom to generate more optimal SERP queries on a case-by-case basis.

**Example**:

```typescript
import { generateSearchQueryFromTemplate } from './crawler';

const template = '{companyName} founders CEO executive team contact';

const entityContext = `
- Name: Acme Corp
- Website: acme.com
- Description: Cloud-based project management software
- Industry: SaaS
- Location: San Francisco, CA
`;

const query = await generateSearchQueryFromTemplate(
  llmImpl,
  template,
  entityContext
);

// Result: "Acme Corp founders CEO executive team contact information"
```

## Writing Good `lookingFor` Prompts

1. **Be Specific**: Clearly describe what information you want
2. **Define Sufficiency**: Define which information you deem crucial inside an `<essential>` XML tag, and less-important but nice-to-have information inside an `<optional>` XML tag.
3. **Provide Exclusions**: State what to ignore or avoid
4. **Suggest Sources**: Mention where this info is typically found

**Good Example**:

```typescript
const lookingFor = `
Information about the company's recent funding. This includes funding round types (seed, Series A, B, C, etc.), amounts raised in each round, lead investors and participating investors, and dates of funding announcements. This does NOT include funding the company has made in others. Look for press releases, TechCrunch articles, and investor announcements.

<essential>
- At least one recent funding round type
- Amount raised in that round
- Date of funding announcement
</essential>

<optional>
- Lead investors and participating investors
- Multiple funding rounds
- Historical funding timeline
</optional>
`;
```

**Bad Example**:

```typescript
const lookingFor = 'funding information'; // Too vague, no sufficiency criteria
```
