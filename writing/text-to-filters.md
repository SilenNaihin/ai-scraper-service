# Text to filters - Making an API usable with natural language

## Table of Contents

1. [Enter LLMs as translation layers](#enter-llms-as-translation-layers)
   - [Tell the LLM exactly how you'd tell an intern](#tell-the-llm-exactly-how-youd-tell-an-intern)
   - [Test empirically with maximum variance](#test-empirically-with-maximum-variance)
   - [Include examples strategically](#include-examples-strategically)
   - [Componentize everything for maintainability](#componentize-everything-for-maintainability)
   - [Example prompt](#example-prompt)
   - [A Real World Example](#a-real-world-example)
2. [The accuracy challenge](#the-accuracy-challenge)
   - [JSON schema validation with retry logic](#json-schema-validation-with-retry-logic)
   - [Testing infrastructure](#testing-infrastructure)
      - [Prompt grading pipelines](#prompt-grading-pipelines)
      - [Human-in-the-loop feedback](#human-in-the-loop-feedback)
   - [Handling edge cases and user chaos](#handling-edge-cases-and-user-chaos)
3. [Caching](#caching)
4. [Advanced concepts](#advanced-concepts)
   - [Filtering enrichments](#filtering-enrichments)
   - [Information gathering enrichments](#information-gathering-enrichments)
   - [Model Context Protocol connection](#model-context-protocol-connection)
5. [Final thoughts](#final-thoughts)

The entire web is just a bunch of APIs wrapped in UIs. This makes exploration of data on the web more intuitive.

But in doing so, interfaces for filtering data become a maze of options, and it takes 20+ clicks to get to the data you need.

![Complex Filter Interface](assets/filter_interface.png)

Look familiar? This is the reality of trying to make powerful APIs accessible. _**The more comprehensive your API, the more overwhelming your interface becomes.**_

Users know what they want ("find me senior React engineer jobs in San Francisco"), but translating that intent into the right combination of dropdowns, checkboxes, and search fields is painful.

**How do you convert intent from an arbitrary textual input into a valuable result for a consumer?**

Or put simply:

(a) Jack wants data. He can tell you what he wants.

(b) He needs to use his brain to translate that want into the right combination of dropdowns, checkboxes, and keyboard clicks.

(c) He gets his data.

Is there any way to go directly from (a) to (c)?

## Enter LLMs as translation layers!

LLMs can speak the language of both Jack and the system, so they're the perfect translation layer. They understand natural language and can output structured data that APIs expect.

_**So we can ask an LLM to take Jack's request and translate it into the right combination of dropdowns, checkboxes, and search fields by communicating directly with the API.**_

### Tell the LLM exactly how you'd tell an intern

You need to be explicit about everything because LLMs will find creative ways to misinterpret vague instructions.

Your prompt should answer three questions: What am I translating **FROM**, what am I translating **TO**, and what knowledge do I need to make the translation?

For our job search example:

- **FROM**: Natural language job queries
- **TO**: Structured ScrapeConfig JSON objects
- **KNOWLEDGE**: Available field definitions, enum values, required vs optional fields, and core constraints

Think about how you'd explain this task to a new team member. You'd show them examples, explain the edge cases, and give them a reference sheet of valid options. Your prompt needs all the same information.

```typescript
// Componentized prompt knowledge, similar to OpenAPI specification
const FIELD_DEFINITIONS = {
  searching_for: {
    required: true,
    type: 'string',
    description: 'Job title, role, or primary skill',
  },
  posted_within: {
    required: true,
    type: 'enum',
    values: ['1-day', '3-days', '1-week', '1-month'],
  },
  location: {
    required: false,
    type: 'string',
    description: "Geographic location or 'remote'",
  },
  // ... other fields
};
```

Pass the user's query along with this prompt to the LLM and you have V1 of your translation layer.

### Test empirically with maximum variance

Once you have a baseline prompt, test it mercilessly. Create queries that exercise every field combination, test edge cases, and deliberately try to break it. For every failed generation, decide whether to fix it with better examples or improved instructions.

The key is maximizing variance in your test cases. Don't just test "software engineer jobs in California" - test "senior full-stack React developer jobs at early-stage startups in SF Bay Area, posted today." Test queries with missing information, ambiguous location references, and multiple job types.

Avoid writing one-off exception handling unless you have a good reason. If you find yourself adding special rules like "if the user mentions 'Bay Area', convert to 'San Francisco'", you're fighting symptoms instead of teaching the LLM the underlying pattern.

### Include examples strategically

Examples are your most powerful tool for teaching the LLM, but they're also where you can end up in a world of hurt. Here's how to use them strategically:

**Good examples maximize field coverage while avoiding confusion.** Each example should exercise different combinations of fields and edge cases. Bad examples teach the LLM wrong patterns that leak into other queries.

For instance, this example is dangerous to include in the prompt:

```
Input: "Bay Area React jobs"
Output: {
  "searching_for": "React developer",
  "location": "San Francisco"
}
```

Why? Because the LLM might assume that any geographic nickname should be converted to a specific city, leading to weird behaviors like "Brooklyn" → "New York City".

**Example coverage strategy:**

- One example per enum value ("1-day", "3-days", "1-week", "1-month")
- Edge cases like missing information or ambiguous phrasing
- Multi-field combinations that might confuse each other
- Technology mentions that should vs. shouldn't be included in job titles

### Componentize everything for maintainability

Break your prompt into reusable pieces that can be dynamically generated:

```typescript
function buildTranslationPrompt(
  fieldDefinitions: FieldDef[],
  examples: Example[],
  query: string
): string {
  return `
    ...previous prompt content...
    
    ${buildFieldGuide(fieldDefinitions)}
    
    ${buildExampleSection(examples)}

    Query: ${query}
  `;
}
```

This approach lets you test different combinations of examples without rewriting the entire prompt. More importantly, it makes the prompt maintainable as your API evolves.

### Example prompt

Here's a portion of our job search translation prompt that converts queries like "remote React jobs posted this week" into structured API calls (from [`src/submodules/text-to-filters/job-api-filter-adapter.ts`](../src/submodules/text-to-filters/job-api-filter-adapter.ts)):

```typescript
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

## EXAMPLES

Input: "software developer jobs in texas posted today"
Output: {
  "searching_for": "software developer",
  "posted_within": "1-day",
  "location": "Texas"
}

Input: "full-time data scientist positions in California"
Output: {
  "searching_for": "data scientist",
  "posted_within": "1-month",
  "location": "California",
  "commitment": ["full-time"]
}

...

Query: ${userInput}
...
```

The LLM will return a JSON object that the API understands.

```json
{
  "searching_for": "React developer",
  "posted_within": "1-week",
  "location": "remote"
}
```

**You can see what the full 300+ line text-to-filters implementation looked like in our old codebase** at [`old_code/scripts/text_to_filters.py#L409`](../old_code/scripts/text_to_filters.py#L409). We transferred over a simplified version to this codebase, but that link shows the complete system with all validation, mappings, and prompt engineering details.

Wonderful. Jack can now just type what he wants and get the data he needs. Right?

### A Real World Example

Our processing pipeline also applied these principles to the people
search system. When searching for contacts at a given company, we
use an LLM to convert the job listing and some other relevant
information into ideal search criteria. This is implemented in
the [search criteria generation](../src/submodules/job-workflows/service-modules/concrete-implementations/people-search/apollo/search-functionality/generate-search-criteria.ts) module. Once we obtain the
results of the search, we also use an LLM to do a basic scoring/relevancy
check for each contact. This is implemented in the
[analysis and scoring](../src/submodules/job-workflows/service-modules/concrete-implementations/people-search/apollo/search-functionality/analysis-and-scoring.ts).

Feel free to take a look at the prompts in those files if you want
a few more examples of how we use LLMs to handle unstructured
natural language inputs, and how we use their results effectively for a
real-world task.

## The accuracy challenge

It turns out inaccurate translations are actually more frustrating than the original complex UI. If Jack asks for "senior React engineer jobs in San Francisco" and gets back junior PHP roles in Sacramento, he's going to crash out and lose trust fast.

There's a number of ways to systemically improve the accuracy of the translation from here.

### JSON schema validation with retry logic

This is your first line of defense.

A core issue is LLM non-determinism. Even with perfect prompts, LLMs occasionally hallucinate field values, misparse requirements, or output malformed JSON. Unlike a clunky UI where users can see exactly what they're filtering for, a bad translation is invisible until the results are wrong.

Most LLM APIs now support `json_object` mode, but when that fails, robust validation with exponential backoff saves the day:

```typescript
async function getStructuredResponse<T>(
  prompt: string,
  schema: ZodSchema<T>
): Promise<T> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      const response = await llm.complete(prompt, {
        response_format: 'json_object',
      });
      const parsed = JSON.parse(response);
      return schema.parse(parsed); // Throws if validation fails
    } catch (error) {
      if (attempt === MAX_ATTEMPTS - 1) throw error;
      await sleep(Math.pow(2, attempt) * 1000); // Exponential backoff
    }
  }
}
```

### Testing infrastructure

Ideally, we'd catch issues or regressions before they hit users. Build a hook in that prevents deployment of any prompt changes unless they pass all existing test cases that were previously passing to make sure we don't regress.

This gives you the confidence to make changes to the prompt with the knowledge that you'll know if you break something and if your changes had benefit (remember, it's science not math. no way to know until you try!).

[Auto-GPT-Benchmarks](https://github.com/Significant-Gravitas/Auto-GPT-Benchmarks) is an example of a more advanced testing infrastructure than what we had.

The key idea is that there are 4 flags that you can use to run the test suite:

- `--maintain`: Run all previously passing tests (most common, uses cache heavily). This is the default you should use whenever any prompt changes are made
- `--improve`: Run tests that pass intermittently, focusing on consistency
- `--explore`: Run new tests that haven't passed before
- `--all`: Full test suite when you need comprehensive coverage

#### Prompt grading pipelines

Grading can either be assertion based or LLM based. Assertion based is easier to implement and understand, but LLMs are more flexible and can be more accurate. Within our evaluation pipeline we used both.

You can see the LLM-based evaluation prompt we used in [`old_code/scripts/workflow_evaluation_controllers.py:152`](../old_code/scripts/workflow_evaluation_controllers.py#L152):

```python
        prompt = f"""You are evaluating the quality of a job search test result.

USER INPUT: "{user_input}"

TEST RESULTS:
- Number of jobs found: {results_count}
- Filters applied: {filters_applied}
- Sample job data: {sample_data}

Please evaluate this test on a scale of 1-5 based on:
1. RELEVANCE: How well do the results match the user's intent?
2. FILTER CLASSIFICATION: Are the right filters being applied?
3. DATA QUALITY: Are the results meaningful and diverse?

Scoring guidelines:
...
```

We also built a comprehensive evaluation pipeline that runs all tests with AI-powered quality analysis. Our prompt to evaluate what test cases were missing is in [`the process e2e tests file from our old codebase`](../old_code/scripts/process_e2e_tests.py#L362):

```python
prompt = f"""
    Generate test recommendations for an Endflow job search system based on missing filter coverage.

    TESTED FILTERS: {sorted(list(all_filters_tested))}
    UNTESTED FILTERS: {untested_filters}

    EXISTING TEST EXAMPLES:
    {chr(10).join(existing_test_samples)}

    Generate 5 specific test suggestions that would improve coverage. Focus on:
    1. Untested filters that are commonly used
    2. Important filter combinations we're missing
    3. Edge cases that could break the system

    Provide JSON array with:
    ...
```

This evaluation system is part of our comprehensive testing infrastructure documented in [`old_code/README.md`](../old_code/README.md). The pipeline processes all e2e test collections, generates quality scores, and outputs analysis to a dashboard you can view locally.

In combination with automated testing infrastructure, this gives you a powerful feedback loop to improve prompts systematically rather than guessing what's wrong.

<div style="display: flex; gap: 20px;">

![E2E Test Analysis - Coverage and Quality](assets/eval_pipeline_ss_1.png)

![Test Quality Overview](assets/eval_pipeline_ss_2.png)

</div>

The system tracks filter coverage (81.5% in this example), identifies untested filters, and suggests new test cases based on gaps.

Having a testing pipeline like this leads to some fun abilities:

- When people use the product you can automatically run queries through through a testing pipeline to see if they are working as expected. If a query scores poorly you a) have a valuable test case to improve the prompt and b) can proactively reach out to the user to regain trust.

- You can use another LLM to improve prompts based on performance data. When you see consistent failure patterns, you can feed the failures to another LLM and ask it to suggest prompt improvements and run it against the benchmark iteratively.

- You can automatically generate new test cases based on the performance data. If you see a pattern of failures you can generate new test cases that exercise that pattern.

#### Human-in-the-loop feedback

If your interface is chat based you can have a correction cycle. If Jack doesn't get what he wants from the LLM he can voice his frustrations and the LLM will respond with corrections.

This is also a valuable way to gain training data and examples to improve the prompt.

Great! The above should put you on track to building an accurate translation layer.

For Jack, everything should now be tuned to his usage patterns. Right? Right Jack? What are you typing Jack...

### Handling edge cases and user chaos

Users are creative in ways you don't expect. They'll ask for "blockchain ninja rockstars" or submit queries in broken English or even other languages. Some will try to hack your system. Most will just be frustratingly vague.

Rather than handling all this complexity in your main translation prompt, add a routing layer using the simplest available model. This pre-filters requests before they hit your expensive, complex translation logic.

```typescript
const ROUTING_PROMPT = `# Query Router

Evaluate if this job search query can be processed or needs clarification.

## QUERY
${userQuery}

## EVALUATION CRITERIA
- Is there a clear job role or skill mentioned?
- Is the query in English (or translatable)?
- Is this a legitimate job search (not spam/testing)?
- Are there too many conflicting requirements?

If the query can't be processed, suggest a better alternative.

Return JSON: { "can_process": boolean, "rejection_text": string | null, "suggested_query": string | null }`;
```

When queries fail routing, return helpful suggestions instead of garbage results:

```json
{
  "can_process": false,
  "rejection_text": "Your query 'asdfgh jobs' doesn't contain a clear job role or skill.",
  "suggested_query": "Try something like 'software engineer jobs in California' or 'marketing manager remote positions'"
}
```

This prevents bad translations from reaching users while teaching them how to write better queries.

The routing prompt from the old codebase is at [`old_code/scripts/route_request_controllers.py:276`](../old_code/scripts/route_request_controllers.py#L276) that classifies requests and handles edge cases.

## Caching

Here's where the magic happens - structured outputs create natural caching opportunities. Multiple users asking "React jobs in SF" and "React developer positions in San Francisco" will map to identical structured queries, even though the natural language was different.

For LLM calls we can cache based on the input. This can be either direct string match or thresholded string similarity.

```typescript
const cacheKey = JSON.stringify({
  searching_for: 'React developer',
  location: 'San Francisco',
  posted_within: '1-week',
});
```

This is a powerful way to reduce the number of LLM calls (and general API calls) and actually make your benchmark useable and your responses to users more deterministic. You'll want to add a no cache mode to test for non-determinism and have it refresh every time you do a larger e2e pipeline run.

## Advanced concepts

The basic translation layer is just the beginning. Once you have structured data, you can enhance it in powerful ways through enrichments - additional processing that makes generic results more valuable for your specific use case.

### Filtering enrichments

These add scoring, boolean flags, or categories to help users find exactly what they want. For our job search example:

```typescript
const FILTERING_ENRICHMENT_PROMPT = `# Job Relevance Scorer

Rate this job posting from 1-10 based on how well it matches a senior developer role.

## JOB POSTING
${jobData}

## SCORING CRITERIA
- Years of experience required (weight: 30%)
- Technical stack mentioned (weight: 25%) 
- Company stage and size (weight: 20%)
- Compensation range (weight: 15%)
- Job title seniority indicators (weight: 10%)

Return: { "score": number, "reasoning": string }`;
```

This prompt takes the original structured query and the job results, then adds a relevance score that helps rank results. Users get better matches without having to specify complex scoring criteria upfront.

### Information gathering enrichments

These enrichments use web scraping agents to research additional context. Building on our [agentic web crawler](ai-web-crawler.md), we can enrich sparse job data.

The enrichment pipeline has three main stages:

**Stage 1: Extraction** - Parse enrichment requests from natural language

When a user asks for "React jobs in SF and show me their tech stack and funding info", the system first extracts what additional data they want beyond basic filters. This happens in [`extractEnrichmentsFromUserInput()`](../src/submodules/text-to-filters/enrichment-extraction.ts) which uses an LLM to identify enrichment requests with confidence scores:

```typescript
// User query: "React jobs and show me tech stack and funding"
// After filter extraction, this identifies enrichments:
const enrichments = await extractEnrichmentsFromUserInput(
  userQuery,
  generatedFilters, // Filters already extracted to avoid duplication
  llmImpl
);

// Returns:
// [
//   {
//     newColumnName: "tech_stack",
//     description: "Technologies, programming languages, frameworks used by company",
//     entityTypeEnriching: "COMPANY",
//     confidence: 95
//   },
//   {
//     newColumnName: "funding_info",
//     description: "Funding rounds, investment amounts, and investor information",
//     entityTypeEnriching: "COMPANY",
//     confidence: 95
//   }
// ]
```

The prompt includes examples showing explicit enrichments ("show me their funding") vs implicit ones ("well-funded startups" → funding enrichment with lower confidence). Only enrichments above 65% confidence are kept. See the full extraction prompt at lines [163-207](../src/submodules/text-to-filters/enrichment-extraction.ts#L163-L207).

Another important consideration here is that the enrichment extraction is done after the filter extraction to ensure that the enrichments don't overlap with the filters. The filters already constrain the search and the enrichments provide additional information not captured by the filters. This is a hard balance to strike and you'll need to experiment with different approaches.

**Stage 2: Planning** - Convert vague requests into concrete web crawl strategies

Next, [`planEnrichmentCrawlStrategies()`](../src/submodules/text-to-filters/define-enrichments.ts) expands each high-level enrichment into detailed instructions for the web crawler:

```typescript
// Takes the vague "tech_stack" enrichment and plans how to find it:
const plannedEnrichments = await planEnrichmentCrawlStrategies(
  llmImpl,
  enrichments
);

// Returns:
// [
//   {
//     definition: { newColumnName: "tech_stack", ... },
//     serpStrategy: {
//       lookingFor: "Information about the company's technical infrastructure...\n
//                    - Programming languages (Python, JavaScript, Go)\n
//                    - Frameworks (React, Django, Node.js)\n
//                    - Databases (PostgreSQL, MongoDB)\n
//                    ...",
//       serpQueryTemplate: "{companyName} technology stack engineering blog tools"
//     }
//   }
// ]
```

This pre-planning phase happens once per pipeline run. The `lookingFor` field becomes the detailed prompt for the crawler, and `serpQueryTemplate` generates specific search queries per company (or row/other entity). See the planning prompt at lines [125-160](../src/submodules/text-to-filters/define-enrichments.ts#L125).

**Stage 3: Execution** - Run the web crawler for each company

Finally, for each job's company, [`enrichCompany()`](../src/submodules/job-workflows/process-job.ts) executes the planned enrichments:

```typescript
// For company "Stripe":
const searchQuery = generateSearchQueryFromTemplate(
  serpStrategy.serpQueryTemplate,
  companyInfo
);
// Generates: "Stripe technology stack engineering blog tools"

const { data: crawlResult } = await agenticCrawl(
  llmImpl,
  serpImpl,
  serpStrategy.lookingFor, // The detailed extraction prompt
  { type: 'serp-find-urls', query: searchQuery, resultLimit: 5 }
);
```

The web crawler handles the complexity of searching, navigating pages, and extracting relevant information. Reference our implementation in the [agentic web crawler](ai-web-crawler.md) if you're curious.

Each enrichment result is cached by company domain and enrichment name (see [`EnrichmentCache`](../src/enrichment-cache.ts)), so if multiple jobs are from the same company, we only crawl once.

This creates a three-layer abstraction: user intent → crawl strategy → browser actions. When debugging failures, you need to identify which layer failed:

- **Extraction failure**: LLM didn't recognize enrichment request or incorrectly identified it
- **Planning failure**: Generated prompt was too vague or targeted wrong sources
- **Execution failure**: Agentic web crawler didn't do it's job right

The same prompt engineering and testing principles from the basic translation layer apply at each stage, but compounded across layers. A test case needs to verify the full pipeline: correct extraction, appropriate planning, and successful crawling.

### Model Context Protocol connection

What we've built here is essentially an MCP server generator. The [Model Context Protocol](https://modelcontextprotocol.io/docs/develop/build-client) standardizes how AI systems connect to external tools and data sources. Our text-to-filters approach creates MCP-like interfaces for any well-defined API.

You provide natural language intent ("find senior React engineers"), the system generates structured tool calls (our ScrapeConfig JSON), and external systems return real results. This pattern generalizes beyond job search to any API that needs natural language accessibility.

## Final thoughts

Instead of building custom UIs for every API, this article shows how you can systematically wrap APIs with translation layers, making any structured system accessible through natural language.

Jack may not realize it, but you're on track to help him avoid lots of pain and frustration working with UI filter systems.
