# Lessons we learned from building a workflow builder - and using it as a job processing pipeline

How do the modules in this project talk to each other? How does the full pipeline of
`natural language -> filters -> scraping job listings -> enriching with additional data -> sending the results back to our customers` connect?

> We built our [text-to-filters](text-to-filters.md) module to convert user intent in natural language into structured
> search filters for our scraper. Then we built a [generalized web scraper engine](job-scraper.md) to scrape job listings from
> the web, and an [AI web crawler](ai-web-crawler.md) to automate the process of enriching job listings with additional data.
> Finally, we built [an outgoing webhook system](webhooks.md) to send the results back to our customers. This is how everything connects.

## Table of Contents

1. [The workflow builder](#the-workflow-builder)
   - [Giving all employees full visibility into a workflow](#giving-all-employees-full-visibility-into-a-workflow)
     - [A workflow = a spreadsheet](#a-workflow--a-spreadsheet)
   - [The benefits of behavior-driven development](#the-benefits-of-behavior-driven-development)
   - [Idempotency and caching](#idempotency-and-caching)
   - [Looking forward - adding additional workflows](#looking-forward---adding-additional-workflows)
2. [Properties of an effective workflow](#properties-of-an-effective-workflow)
   - [1. Deduplication](#1-deduplication)
   - [2. Denormalization of input records](#2-denormalization-of-input-records)
   - [3. Enrichment](#3-enrichment)
3. [OPS work - how we determine the value of data](#ops-work---how-we-determine-the-value-of-data)
   - [Establish a feedback loop](#establish-a-feedback-loop)
4. [Principles for building a robust workflow](#principles-for-building-a-robust-workflow)
5. [Looking forward](#looking-forward)
   - [From internal tool to public product](#from-internal-tool-to-public-product)
6. [Conclusion](#conclusion)

We started with our scraper feeding into no code workflow builders like Clay and n8n which is where we did agentic research, enrichment, and workflow execution before feeding the data back into our app to send out via webhooks.

This is a great way to prototype anything because of

1. Time to value
2. Ease of iteration

But, we ran into issues pretty quickly:

- **Scaling:** The n8n flows broke down under relatively light load. I saw flows crash completely while trying to process and save a few of result sets to the database (even with batching).

- **Maintainability:** The Clay workflows were exhausting to maintain due to lack of version control and "deployment configuration". Modifying a flow meant either updating the production table directly, or creating a brand new clone of the table and pointing all our services to the new one. There was no data lineage, no rollback, no testing, no debugging, no version control, no error handling, no nothing. I can't begin to explain how painful this was and the machinations we were required to do to keep the workflows running.

- **Cost:** It's cheaper to set up, but scale hurts. We were paying $1000s of dollars per month before we decided to transition to code. Not to mention labor costs for the team to maintain the workflows.

- **Lack of control:** There were cell execution limits, cell row limits, row limits, number of webhooks limits, webhook row limits, payload size limits, and more. Oh and these builders can update their platform without warning, changing how we interact with workflows an in a couple cases breaking them.

It reached a breaking point. We knew the workflow was valuable. It was time to build the workflow as code.

And luckily, a simple function is a workflow ([`src/index.ts`](../src/index.ts)):

```typescript
async function runJobsPipelineForQuery(
  services: ServiceConfigSet,
  plainEnglishQuery: string
): Promise<ProcessedJobResult[]> {
  // Step 1: Convert user input to job search filters
  const scrapeConfig = await convertUserInputToScrapeConfig(
    plainEnglishQuery,
    services.llmImpl
  );

  // Step 2: Extract enrichment definitions from user input
  const { data: enrichmentDefinitions, error: enrichmentError } =
    await extractEnrichmentsFromUserInput(
      plainEnglishQuery,
      scrapeConfig,
      services.llmImpl
    );

  // Step 3: Fetch jobs from scraper
  const response = await scraperConsumer.findJobs(scrapeConfig);
  const initialResults: JobResult[] = response.results;

  // Step 4: Pre-planning phase - Convert definitions to crawl strategies
  const plannedEnrichments =
    enrichmentDefinitions.length > 0
      ? await planEnrichmentCrawlStrategies(
          services.llmImpl,
          enrichmentDefinitions
        )
      : [];

  // Step 5: Process all jobs in parallel
  const processedResults = await Promise.all(
    initialResults.map((job) =>
      processJob(
        services.llmImpl,
        services.serpImpl,
        services.enrichmentCache,
        services.peopleSearchImpl,
        job,
        plannedEnrichments
      )
    )
  );

  return processedResults;
}
```

A function like this is nice for a demo codebase, but it still doesn't paint the full picture.

We would eventually need more than a single workflow, and each one would need to have some shared behavior internally.

For that, we needed a common engine: The workflow builder.

> In summary, for prototyping low code > code. <br><br>Low code has diminishing returns once you scale. <br><br>Code is more flexible, composable (reusable), easily version controlled, testable, and debuggable.<br><br>For an individual workflow, a function works. When you have many workflows, you need an engine.

## The workflow builder

If our goal was to just process jobs end-to-end, why didn't we just write the pipeline above and call it a day?

1. We had a lot of workflows to build and maintain.
2. We wanted an easy way to have shared primitives like caching, rate limiting, 1-idempotency, visibility, etc. across all our workflows.
3. We believe behavior-driven development (BDD) is better than test-driven development (TDD) for data pipelines. Just as TDD is facilitated by frameworks, BDD is best when facilitated by an engine.

The drawback is that now all API integrations and enrichments have to be custom-built vs a low-code system that already has them built in for us. You also have to build all of the primitives that you need for your workflows yourself. This all takes time and effort, but it's also the reason why we switched to code in the first place.

We decided to build a custom system isntead of using premade tools like ReactFlow and Temporal because:

- We needed to get a behavior-driven development (BDD) system up and running quickly.
- Many of the workflows aren't customer-facing. We need to be able to maintain the internal/external split using custom logic.
- We wanted full control over the execution engine front to back.

Here are some of the decisions that went into the builder/engine itself.

### Giving all employees full visibility into a workflow

One thing Clay does very well is provide full visibility into each step of a workflow. It's easy to view the value in each cell and to tell which workflow execution (row and run are synonymous here) the value is a part of and all the preceding steps that led to it.

This tabular system makes it easy for anyone (including non-developers) to
skim through results and check for any issues. Preserving that same visibility in a code workflow is harder than it sounds; you'd have to either write a specialized logging system and manually place logging statements after each step in the workflow, or write a monadic system like n8n to handle a general error/result list pipeline.

Luckily, there are better ways to handle errors in code. Instead of building a half-baked workflow engine our non-technical employees could use, we decided to just write a basic engine from the start that would
a) have a DSL non technical employees could understand and
b) maximize BDD so any errors are caught before they reach production.

The concept is simple:

- **Table:** Each workflow gets its own output folder `runs/<workflow_name>`.
- **Row:** Each workflow input maps to a single "run", and that "run" gets its own inner output folder `runs/<workflow_name>/<run_name>`.
- **Column:** Each pipeline step maps to a single JSON file in the output folder. `runs/<workflow_name>/<run_name>/<step_name>.json`. This works because our steps are numbered sequentially, and the engine ensures they run sequentially.

Each JSON output contained information like the step input, the resulting output (or error details), and some metadata about which
code the step actually called internally. Let's see an example:

```json
{
  "assertions": [
    {
      "name": "status_code_check",
      "operator": "eq",
      "selector": "{{status_code}}",
      "value": 200
    },
    {
      "name": "filters_array_length_check",
      "operator": "gt",
      "selector": "{{json_output.filters|length}}",
      "value": 0
    }
  ],
  "json_input": {
    "data_feed_id": "{{step_010.json_output.id}}"
  },
  "method": "POST",
  "run_if": "not {{step_012.json_output.rejection_text}}",
  "url": "/tasks/run-wait-result/text-to-filters-for-data-feed/"
}
```

and an example response for the user input `"Find remote software developer jobs posted in the last month"`:

```json
{
  "assertions": [
    {
      "name": "status_code_check",
      "operator": "eq",
      "selector": "{{status_code}}",
      "value": 200
    },
    {
      "name": "filters_array_length_check",
      "operator": "gt",
      "selector": "{{json_output.filters|length}}",
      "value": 0
    }
  ],
  "duration_ms": "{{MASKED}}",
  "is_second_run": true,
  "json_input": {
    "data_feed_id": "{{MASKED}}"
  },
  "json_output": {
    "filters": [
      {
        "name": "country_code",
        "operator": "eq",
        "value": "US"
      },
      {
        "name": "exclude_expired",
        "operator": "",
        "value": true
      },
      {
        "name": "has_remote",
        "operator": "eq",
        "value": true
      },
      {
        "name": "include_agencies",
        "operator": "eq",
        "value": false
      },
      {
        "name": "max_age",
        "operator": "eq",
        "value": 30
      },
      {
        "name": "vec_text",
        "operator": "contains",
        "value": "Software Developer Position"
      }
    ]
  },
  "method": "POST",
  "run_id": "{{MASKED}}",
  "run_if": "not {{step_012.json_output.rejection_text}}",
  "status_code": 200,
  "url": "/tasks/run-wait-result/text-to-filters-for-data-feed/"
}
```

Any data that doesn't constitute a "result" is masked/templated here for
clarity. The real purpose of the result is for a reviewer
(either human or automated) to inspect the `json_output` object and compare
its contents against our expected behavior. This is roughly equivalent to a "cell" in Clay.
See the section ["a workflow = a spreadsheet"](#a-workflow--a-spreadsheet) for more information on the data split.

#### A workflow = a spreadsheet

> Build your pipeline to process individual "rows" independent of all the others. _If you don't do this, your pipeline will not scale._

Imagine one row in your pipeline takes 10 seconds to process, and depends on
the "previous run". Instead of processing all rows simultaneously (~10 seconds
total runtime), you now have a chain of runs: 10s → 10 more seconds → 10 more
seconds → and so on. Your runtime grows linearly at best based on the number
of rows you have to process. Even in this example, if you have 100,000 rows
(which is nothing for many businesses), your runtime is almost 278 hours, or
11.6 days!

For this reason, it's best to keep the same "tabular" mindset enforced by Clay and some other tools:

- **One "row" = one input.** This means, you should be able to run your pipeline with a single function, which takes a single record as input.
- **One column = one function in your code = one transformation done within the same row.**

Our production workflows [(example)](job-workflow-examples/workflows/text_to_filters/) were built with this principle. The workflow was a single
folder (table), we had a predefines list of test inputs (rows), and each step in the workflow was defined as a single
behavior specification file (column). This isn't a new idea - most programmers break down problems this way. Our engine just enforces it.
As a result, the output is able to remain intuitive to most people.

This demo codebase still enforces the same mental model, but just does so with code directly instead of having
an engine layer on top:

```typescript
// This function enforces "one row = one input" - takes a SINGLE job
export async function processJob(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  enrichmentCache: EnrichmentCache,
  peopleSearchImpl: PeopleSearchImpl,
  job: JobResult, // Single job - this is "one row"
  plannedEnrichments: EnrichmentDefinitionWithSerpStrategy[]
): Promise<ProcessedJobResult> {
  // Each operation works on this single job only
  const hiringCompany = await enrichCompany(
    llmImpl,
    serpImpl,
    job,
    plannedEnrichments,
    enrichmentCache
  );

  let contacts: Contact[] = [];
  if (hiringCompany.website) {
    const { data: peopleSearchResult } = await peopleSearchImpl.searchForPeople(
      buildPeopleSearchRequest(job, hiringCompany)
    );
    if (peopleSearchResult) {
      contacts = peopleSearchResult.contacts;
    }
  }

  // Assemble final result from transformed pieces
  return new ProcessedJobResult(
    job.title,
    job.description,
    job.listing_url,
    job.job_board_urls,
    job.company_location,
    transformAttributes(job.attributes), // "Column transformation"
    hiringCompany,
    contacts
  );
}
```

Clay enforces this, and a well-designed n8n flow also follows the same pattern for a reason. The more data dependencies you introduce,
the more difficult it becomes to maintain your workflow and run it efficiently. So minimize them.

### The benefits of behavior-driven development

Ideally when running the project we would get full
visibility into the results for each workflow step (see [previous section](#the-workflow-builder)) in a valuable way that mimics the behavior of the production workflow.

We used BDD. Behavior-driven development was pioneered by the Ruby ecosystem [rpspec](https://rspec.info/) and its developers. The
idea is this: tests should describe the behavior of the system as a whole, rather than just some assumptions for individual
components like unit tests. Building on the idea of visibility, our goal was to

- Define a workflow step in a single file, where the purpose of the workflow is clear.
- Display these "specification files" alongside results, so it's easy for humans or AI to double check whether the workflow is actually doing what we want.

Many companies maintain tests, a specification (requirements), and the codebase separately. Why not encode the specification
as tests enforced loosely by an engine, so that it's easy for an agentic system to iterate on code and get immediate feedback
on the results?

### Idempotency and caching

We implemented a caching system for calls to expensive APIs like OpenAI, both as a time and cost-saving measure. The problem is,
any good cache must also be idempotent (same input -> same output every time) to some degree. After all, what's the point of having a cache if subsequent workflow runs can't use it?

Having a workflow builder/engine allowed us to have a framework we could use to not only test, but _verify_ the idempotency of our
caching system. By running each workflow twice then comparing the output of the first and seconds runs, our system could automatically
catch cases where the cache wasn't hit correctly. This also made the system easier to test later, as it guaranteed an additional
level of determinism.

### Looking forward - adding additional workflows

The complexity mentioned previously (visibility, caching, idempotency, etc.) needs to be handled for every pipeline a business builds.
The issue with writing these by hand is that we'd have to handle each of those systems manually for every pipeline. Yes, it's possible
to abstract away some of the details into helper classes and functions, but why rely on the programmer to make no mistakes when
you can have your tools enforce these constraints for you?

In the same way that the Rust language compiler enforces strict safety checks on a codebase, our workflow engine enforced strict
caching and idempotency checks for every new workflow without requiring additional work from the programmer. Since each step in
a pipeline was "written" as a [single-file behavior specification](./job-workflow-examples/), the engine was also able to break
each run down into the _table -> row -> column_ format we described earlier, only this time in the file system.

Leaving these complexities to the engine is beneficial because

- We no longer have to handle the error-prone complexity manually in code. This is great for AI agents; all their cognitive power can be dedicated to the implementation directly instead of engine-level details.
- All workflows are written in a uniform way. Not only is it easier to onboard new people into the project, but developing new workflows is an order of magnitude faster. And as a bonus, all our correctness checks happen on the new workflows automatically.

## Principles for building an effective and robust workflow

Throughout the development process, we determined that an ideal business
workflow accomplishes these tasks:

### Deduplication

Processing the same data multiple times is a waste of both time and computing resources. Our job workflow detects job records we've processed previously and skips processing them again. Deduplication is a _MUST_ for any data-heavy workflow that
runs many times or operates on a large number of records.

In the best-case scenario, you're able to assume records with the same identifier
contain the exact same data. For that, a deduplication flow looks like this:

```typescript
const record = { ... }
// keyed by a unique identifier we'll call "id".
const existingRecords = new Map<string, Record>();
if (!existingRecords.has(record.id)) {
  // ... {process the record}
  existingRecords.set(record.id, record);
}
```

That was luckily the case for the jobs dataset as well. Just know that in some
datasets, deduplication is much harder because it isn't always clear what the "id"
should be, and data isn't always uniform.

Deduplication also goes hand in hand with data normalization.
For example, what if you have to use a company domain as the unique identifier for a record?
You'd need to ensure URLs like "www.example.com", "https://example.com/about",
and "example.com" all map to the same cache entry. A well-implemented normalization
function will map all three of those to `example.com`.

Deduping can get complicated quickly. You have to identify and learn how to handle all
edge cases for _every single data domain you deal with_. I'm not just talking about URL domains. For example, how do you deduplicate
a Person record? How can you determine of _John Smith_ is the same person as _Johnathan Smith_, and that _John S. Senior_ and
_J. Smith_ map to the same person? Which first name and last name do you use for deduplication and caching? What if multiple people have the same name? What if the person
only ever uses an initial? How would you know that? Deduplication is a complex problem, and the solution is different for every
input domain.

### Denormalization of input records

Once you know each record is as unique as possible, you can start to break it down
into more easily usable pieces. For example, a job listing can be split into

- The job details
- Company information
- A list of contacts related to the job

Each piece of data is properly separated into a single "row" in the workflow. In our case, this means that each job record is processed individually without relying on data from any other job. In other words, _organizing our data to completely eliminate data dependencies between work units allows for full work parallelization_.

First, we extract individual job records from the batch response ([`src/index.ts`](../src/index.ts)):

```typescript
// Step 3: Fetch jobs from scraper
const response = await scraperConsumer.findJobs(scrapeConfig);
const initialResults: JobResult[] = response.results;
```

This denormalization - separating the batch into individual records - is what enables us to process each job independently in parallel:

```typescript
// Each job becomes an independent work unit
const processedResults = await Promise.all(
  initialResults.map((job) =>
    processJob(
      services.llmImpl,
      services.serpImpl,
      services.enrichmentCache,
      services.peopleSearchImpl,
      job, // Single job - no dependencies on other jobs
      plannedEnrichments
    )
  )
);
```

Note that these examples are taken from this demo codebase, and are therefore implemented for only a single workflow. The production
codebase implements deduplication on a per-workflow basis internally, since each flow operates on different data.

### Implement caching at any level you can

Once you have a concept of what makes your records unique (deduplication) and have
broken them down into more easily usable pieces (denormalization), you can start to
implement caching.

Cadhing greatly reduces API waste.
_One huge advantage of building workflows as code versus using a workflow platform like Clay is that it's much easier to implement caching across a whole system._
For example, Clay or n8n might run the same enrichment call for the company "Google" 30 times because
_rows in those systems can never have knowledge of each other_.
That isn't the case in a workflow written as code; We can implement enrichment caching across any call and internal system.

For example, we save on enrichment costs across by caching enrichments like so ([`src/enrichment-cache.ts`](../src/enrichment-cache.ts)):

```typescript
export class EnrichmentCache {
  // Layer 1: Entity Type → Layer 2: Identifier → Layer 3: Enrichment Name → Result
  private cache: Map<EntityType, Map<string, Map<string, EnrichmentResult>>>;

  getResult(
    entityType: EntityType, // e.g., "COMPANY"
    entityIdentifier: string, // e.g., "example.com"
    enrichmentName: string // e.g., "founder_info"
  ): EnrichmentResult | null {
    // Navigate through the three layers to retrieve cached result
  }

  setResult(
    entityType: EntityType,
    entityIdentifier: string,
    enrichmentName: string,
    result: EnrichmentResult
  ): void {
    // Store result in the three-layer structure
  }
}
```

We skip expensive operations if the result we're looking for is already in the cache ([`src/submodules/job-workflows/process-job.ts`](../src/submodules/job-workflows/process-job.ts)):

```typescript
for (const enrichment of additionalEnrichments) {
  const enrichmentName = enrichment.definition.newColumnName;

  // Check cache first using the helper function
  const cachedResult = hasCompanyEnrichment(
    enrichmentCache,
    job,
    enrichmentName
  );

  if (cachedResult !== null) {
    existingValues[enrichmentName] = cachedResult;
    continue; // Skip planning for cached enrichments
  }

  // Only plan API calls for non-cached enrichments
  const searchQuery = await generateSearchQueryFromTemplate(
    llmImpl,
    enrichment.serpStrategy.serpQueryTemplate,
    formatCompanyInfoForSearchQueryGenerator(enrichedCompany)
  );

  enrichmentPlans.push({
    enrichmentName,
    lookingFor: enrichment.serpStrategy.lookingFor,
    searchQuery,
  });
}
```

Then we execute the rest of the needed enrichments in parallel:

```typescript
// Handles all crawls in parallel for a single company
await Promise.all(
  enrichmentPlans.map(async ({ lookingFor, enrichmentName, searchQuery }) => {
    const { data: crawlResult, error: enrichmentCrawlError } =
      await agenticCrawl(llmImpl, serpImpl, lookingFor, {
        type: 'serp-find-urls',
        query: searchQuery,
        resultLimit: 5,
      });

    if (enrichmentCrawlError) {
      console.error(
        `Failed to crawl for "${enrichmentName}": ${enrichmentCrawlError.message}`
      );
    }

    // Store result in both the company object and cache
    const enrichmentResult: EnrichmentResult = {
      value: crawlResult?.trim() || null,
    };
    result.enrichments[enrichmentName] = enrichmentResult;
    enrichmentCache.setResult(
      'COMPANY',
      companyDomain,
      enrichmentName,
      enrichmentResult
    );
  })
);
```

As you can see, good caching systems can save a lot of time (skip long-running crawls) and money (avoids duplicate LLM calls entirely).

> Quick note: This is just how caching works in this demo project. In the production system, we cache API results directly (i.e. the same OpenAI call
> yields the same results instantly, even across workflows). The production cache also considers the age of its results, which this demo
> cache does not.

### Enrichment

The purpose of data is to be useful and provide meaning. Our pipeline would link job postings to company information, scrape the web for valuable signals (like tech stack, funding, etc.), and then find people relevant to a given job listing such as hiring managers and talent acquisition folks.

And example of the encoded difficult is how we find relevant people for a given job listing. "Relevant people" depends on the job location (this matters for large companies with multiple offices), the seniority (hiring managers are senior positions to the job posting), and the company size (CEO can be the hiring manager for an entry level role at a small company) and a bunch of other factors we discovered through iteration.

To give you a sense of scope, some of our pipelines contained hundreds of steps. That's a lot of data to process and a lot of potential for errors. But this processing pain is also where value is created.

For more on enrichments see the enrichments section in [text-to-filters.md](text-to-filters.md).

Overall, the goal is to have uniform, normalized data that is easy to turn into foreign key relations since it's generally _unique_, _predictable_, and _unchanging_.

### Prompt structure is important

At it's simplest level your prompt should be structured as
**Instructions -> Pairs of (Example Input -> Example Output) -> Real Input -> Beginning of Real Output**.
Make sure your instructions are clear and unambiguous. For more in depth prompting tips see the [text-to-filters](text-to-filters.md) article.

### Always add handlers for external API rate limits

Either implement a retry mechanism
(if the API returns a "time until next allowed call"), or a ring buffer which tracks
the last `N` calls (if you know the time/request limits ahead of time).

Here's an example of how we implemented rate limiting retries in our people search system:

```typescript
// Retry loop: Attempts search until success or unrecoverable failure
private async _executeSearchLoop(
  apolloPayload: FullStructuredApolloSearch
): Promise<Result<ApolloPerson[], SimpleApiResponse>> {
  while (true) {
    // Check if we have any API keys left
    if (this.apolloApiKeys.size() === 0) {
      return failure({
        message: "No API keys available",
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      });
    }

    // Attempt the search
    const { data: searchResult, error: searchError } =
      await this.doSearchWithApolloPayload(apolloPayload);

    if (searchResult !== null) {
      return success(searchResult);
    }

    // Handle different error types with appropriate retry strategies
    const shouldExit = await this._handleSearchLoopSearchError(searchError);
    if (shouldExit) {
      return failure(shouldExit);
    }
    // Continue loop for retriable errors
  }
}

// Error handler determines retry strategy
private async _handleSearchLoopSearchError(
  searchError: ApolloSearchFailure
): Promise<SimpleApiResponse | null> {
  switch (searchError.reason) {
    case "rate-limit":
      await waitForMs(500);
      return null; // Continue loop after delay

    case "temporary-server-issue":
      await waitForMs(5000);
      return null; // Continue loop after longer delay

    case "key-issue":
      this.apolloApiKeys.removeIfPresent(searchError.apiKey);
      return null; // Continue loop with next key

    // ... other cases
  }
}
```

### Always version control your workflow

> If your changes cause unexpected issues, you should always be able to roll back to
> the most recent working version.
> _This is an important software development principle in general._

The workflow builder enforced this by disallowing the creation of new version snapshots if any core engine features were broken, any crucial check failed (like caching/idempotency guarantees), or if too many of our workflow results were scored under a certain quality threshold.

With code, we can just use `git` to easily version control a system and environment variables to configure its deployment. Many workflow platforms don't provide that, and often require quite a bit of manual work to reconfigure.

### Track data lineage

Know where your data came from, how it was transformed, and where it went. When a customer reports an issue with a specific job record, you should be able to trace it back through every transformation step to the original scraped data. This means logging intermediate states, storing transformation metadata, and maintaining audit trails.

- Store timestamps for when each processing step completed (scraped_at, enriched_at, contacts_found_at, delivered_at)
- Keep references to source data (original job URL, scrape batch ID, API request that triggered it)
- Log which version of your code processed each record (commit hash, deployment version)
- Track enrichment sources (which SERP results were used, which LLM responses informed the data, which Apollo query returned contacts)

This also includes keeping backups of your database data, as well as its structure (in the form of migrations). You don't want your customers to lose all their data if
something goes wrong behind the scenes.

### Track change lineage as well

This is related to [versioning](#always-version-control-your-workflow), but not quite
the same. _Versioning_ means keeping actual copies of previous versions in some way.
Tracking change lineage means you understand why a change was made from one version
to another. In other words, _make sure you understand and document how your requirements change over time, so you don't lose sight of why your system was ever important in the first place._

Make sure your workflow modifications have a purpose, and you can always trace them back to that purpose. A workflow is closely tied to the customer's needs, so any changes made should almost always come from a direct, concrete customer need. [behavior-driven development](#the-benefits-of-behavior-driven-development) helps you do this by default.

### Try to maintain backwards compatibility with earlier versions of your system

Keep your public interface stable as much as possible so you don't force your
workflow consumers (i.e. frontend developers) to reimplement parts of their system.

### Keep operations pure and stateless as much as possible

Each piece of state you introduce to your code adds to the mental overhead of the
whole system, and makes it harder to test. While some state will always be necessary,
minimizing it (and using it only where the benefits are clear) helps streamline the
development of new workflows, and overall seems to reduce the amount of bugs that
pop up over time.

Functional programming lends itself very well to linear data transformation. Minimizing data dependencies and keeping operations pure generally ensures you can parallelize each operation as needed, and makes everything easier to test and debug.

Our domain normalization function `getValidRootDomain` is a perfect example of a pure function ([`src/common/domain-cleaning/domain-cleaning.ts`](../src/common/domain-cleaning/domain-cleaning.ts)):

```typescript
// Given a string, we try to extract the highest domain which is also a subdomain. This is useful for deduplication and caching.
// For example, "www.example.com", "https://example.com/about", and "example.com" all map to the same cache entry.
export function getValidRootDomain(rawDomainOrUrl: string): string | null {
  return mapOrNull(
    extractDomainFromString(rawDomainOrUrl),
    stripNonRootSubdomains
  );
}

function extractDomainFromString(rawDomainOrUrl: string): string | null {
  const trimmed = rawDomainOrUrl.trim().toLowerCase();
  const extracted: string | null = extractDomainFromUrl(trimmed);

  if (extracted && isValidDomainFormat(extracted)) {
    return extracted;
  }

  if (isValidDomainFormat(trimmed)) {
    return trimmed;
  }

  return null;
}
```

### Make it easy to test and debug

Individual functions (aka column transformations) are easy to test in code.
This means you get immediate feedback without breaking the workflow or having to run
every step, and can more easily control the test input. In short,
_you have full control of the testing environment_.

It's easy to test [individual functions and operations](../tests/text-to-filters.test.ts) in properly modularized code.

```typescript
describe('Text to Filters Conversion', () => {
  test('should convert realistic user input to proper ScrapeConfig', async () => {
    const llm = new OpenAILLMImpl();

    const result = await convertUserInputToScrapeConfig(
      'jobs this week senior react dev at SF startups',
      llm
    );

    // Verify the expected conversion
    expect(result.searching_for.toLowerCase()).toContain('react');
    expect(result.searching_for.toLowerCase()).toContain('senior');
    expect(result.posted_within).toBe('1-week');
    expect(result.location).toContain('San Francisco');
    expect(result.industry).toContain('startup');
  });
});
```

This is also a decent indicator of code quality. If your simple operations are hard
to test, your code is probably hard to work with or depends on too many external
systems.

## OPS work - how we determine the value of data

We know what makes a good workflow, but how do we know if what we're trying to
do is actually valuable? To answer that, we need a way to measure the value
of the data we're producing.

The value of data directly correlates to how well we solve each of the
core underlying needs implied by our customers' objectives. The more time your data saves your customers, the more valuable it is. Here's a quick example:

```markdown
- **Objective:** Customer is a talent agency and needs to find open positions they can fill.
  - **Core need:** Find job postings the customer can fill.
  - **Core need:** Find only postings with positions that the customer can fill for.
  - **Core need:** Find relevant contacts and contact information for the job posting at the hiring company.
```

Think back to the [behavior-driven development](#the-benefits-of-behavior-driven-development) section - notice a pattern?
Each workflow in our production system was defined as a folder (objective),
and each file (workflow step) satisfied at least one core need.

That's enough to solve data production. But what about the other side, data consumption? When customers consume data through your platform, here's what they consider valuable:

1. Can the data be consumed quickly and easily?
2. Does the consumption loop easily fit into their current workflow?
3. How well does the data solve their core needs?

Our goal was to provide consumers with ready-to-use data to keep _their_
processing loop simple:

`Hiring manager needs to find open positions they can fill -> receives job data with contacts -> sends emails to contacts`.

We satisfied the core core need "open positions a hiring manager can fill" by
providing all the information needed to not only determine if the job is
worth pursuing, but also by providing the contact information necessary to do
so.

`We (producer) want to send out useful listings -> get job info -> find contacts -> find contact information`.

Here's how this chain is implemented in our example workflow ([`src/submodules/job-workflows/process-job.ts`](../src/submodules/job-workflows/process-job.ts)):

```typescript
export async function processJob(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  enrichmentCache: EnrichmentCache,
  peopleSearchImpl: PeopleSearchImpl,
  job: JobResult,
  plannedEnrichments: EnrichmentDefinitionWithSerpStrategy[]
): Promise<ProcessedJobResult> {
  // Enrich company information first
  const hiringCompany = await enrichCompany(
    llmImpl,
    serpImpl,
    job,
    plannedEnrichments,
    enrichmentCache
  );

  // Fetch real contacts using people search
  let contacts: Contact[] = [];

  // Only search for people if we have a company domain
  if (hiringCompany.website) {
    const { data: peopleSearchResult, error } =
      await peopleSearchImpl.searchForPeople(
        buildPeopleSearchRequest(job, hiringCompany)
      );

    if (!error) {
      contacts = peopleSearchResult.contacts;
      console.log(`Found ${contacts.length} contacts for ${job.company_name}`);
    }
  }

  return new ProcessedJobResult(
    job.title,
    job.description,
    // ... other fields
    hiringCompany,
    contacts
  );
}
```

> The value of our data can be defined as the combined value of each step in the workflow. The work we do for our users is quantifiable as a chain of "problems solved", where each solution is guaranteed to provide value to the customer because it falls into one of the three value providing enrichment categories we defined earlier.

Production side:

1. _Consumed quickly and easily:_ Yes, through [webhooks](webhooks.md)!
2. _Fits into their current workflow:_ Directly into your CRM.
3. _Solves their core needs:_ In natural language they can setup filters for the data they get, we can assign a score to contacts we find based on relevance to them, etc.

### Establish a feedback loop

The two tenets of building something valuable are:

1. Talk to your users
2. Iterate quickly

If you're the user, great. If not, either find people to be your users and then talk to them on a recurring basis.

**Talk** means high fidelity communication (so not email). Video calls are best. Slack channels are also a great way to get constant comms. Customers want to use your platform to make money, so they're often more than willing to provide feedback if it means getting improvements.

**Iterate quickly** means fix bugs as soon as they're reported, or tell a
team member to fix them during the call. It's rewarding to see customers'
positive reactions when you immediately fix a bug they just reported!

We had a backlog of bugs that were more simple fix 'paper cuts' than critical issues, and would instantly fix them when a customer brought them up. These are great ways to buy goodwill from your users, and create a more valuable product.

## Looking forward

The [workflow builder](#the-workflow-builder) served as an ideal middle ground
between manual programming and fully automated development. The
[structured row/column mental model](#giving-all-employees-full-visibility-into-a-workflow)
made it easy for AI agents to understand and build large parts of the
system based solely on the specification files.
Our system wasn't a full-fledged workflow engine, but had enough of
the features needed to both speed up development and enforce a
high degree of determinism and correctness.

### From internal tool to public product

If we were to turn this into a full fledged public facing workflow builder, several key components would need to be added:

**1. Visual workflow designer**

The file-based specification format worked well for developers and AI agents, but non-technical users need a visual interface. This would include:

- Drag-and-drop workflow step composition
- Visual representation of data flow between steps
- Real-time validation and error highlighting
- Template library for common workflow patterns

The challenge is maintaining the same level of determinism and testability we achieved with specification files. The UI would need to serialize to the same structured format under the hood, so the engine benefits remain intact.

**2. Multi-tenancy and isolation**

Our internal system ran workflows for a single company. A public product needs:

- Tenant isolation at the data layer (separate caches, separate execution environments)
- Resource quotas and rate limiting per tenant
- Secure credential management (each customer has their own API keys for integrations)
- Usage tracking and billing

The three-layer cache structure we built (`EntityType → Identifier → EnrichmentName`) would need to be extended to include tenant IDs as the first layer, ensuring complete data separation between customers.

**3. Integration marketplace**

We custom-built every integration (Apollo for people search, SERP APIs, LLM providers, etc.). A public product needs:

- Pre-built connectors for popular APIs and data sources
- SDK for third-party developers to build custom integrations
- Versioning for connectors (so updates don't break existing workflows)
- OAuth flows for user authentication with external services

The specification file format already separates the "what" from the "how" - this same abstraction would power a connector system where users pick an integration, and the engine handles execution.

There are also middle-ground options worth considering: platforms like [Merge](https://www.merge.dev/) and [Pipedream](https://www.pipedream.com/) handle the integration headache for you. Instead of building hundreds of API connectors from scratch, you could build one integration with Merge or Pipedream and instantly get access to their entire connector ecosystem. This lets you focus on the workflow engine itself rather than maintaining OAuth flows and API version changes for every third-party service.

**4. Collaboration and governance**

Multiple team members need to work together safely:

- Role-based access control (who can edit, who can approve, who can deploy)
- Approval workflows for production changes
- Audit logs showing who changed what and when
- Environment management (dev/staging/production with promotion flows)

Our version control principle already provides the foundation - git-like branching and merging for workflows would be the natural extension.

**5. Observability and debugging**

The file system output (`runs/<workflow>/<run_name>/<step>.json`) worked for our team, but customers need:

- Real-time execution monitoring dashboard
- Searchable execution history
- Alerting on failures or performance degradation
- Step-by-step replay for debugging failed runs
- Cost attribution per workflow and per step

The structured output format we designed makes this straightforward - it's already a complete audit trail. The challenge is building a performant query interface over millions of historical runs.

**6. Performance and scale**

Our system processed hundreds of thousands of jobs daily. A public product serving hundreds of customers needs:

- Distributed execution (workflow steps running across multiple machines)
- Smart scheduling (prioritizing urgent workflows, batching similar operations)
- Automatic scaling based on load
- Geographic distribution (run workflows close to data sources)

The stateless, pure function design we enforced makes horizontal scaling natural. Each step can run on any machine since there are no shared data dependencies between executions.

For our infrastructure, we used AWS to host services and Supabase as our database. For a public product, there are specialized infrastructure solutions built specifically for workflows: [Temporal](https://temporal.io/) provides durable execution and handles retries/timeouts at the infrastructure level, while [Trigger.dev](https://trigger.dev/) offers a developer-friendly platform for background jobs and workflows. These platforms handle much of the distributed execution complexity, letting you focus on workflow logic rather than infrastructure orchestration.

**The meta-opportunity: AI-assisted workflow building**

The most exciting possibility is leveraging the specification format we built. Because workflows are defined declaratively rather than imperatively, an AI agent could:

- Generate complete workflows from natural language descriptions
- Suggest optimizations (identifying redundant API calls, suggesting caching opportunities)
- Auto-heal failing workflows (identifying and fixing broken integrations)
- Migrate workflows from other platforms (Clay, n8n, Zapier) to this system

This was already working in our internal use, AI agents built significant portions of our workflows by reading the specification files. With a public product, every customer gets that same AI-powered development experience.

The key insight is that the same properties that made our system robust (determinism, idempotency, testability, structured visibility) are exactly what make it AI-friendly. You don't need to choose between human-friendly and AI friendly. They're the same thing when the abstractions are right.

## Conclusion

If you're building data pipelines or workflows, here's what we learned:

**Start with no-code to validate, move to code to scale:** Clay and n8n were perfect for prototyping. Code was necessary for production. Don't skip the prototype phase, but don't stay there too long either.

**Build just enough structure to enforce what matters:** We didn't build a full workflow engine, we built enough to guarantee caching, idempotency, and visibility. Everything else stayed flexible.

**Think in spreadsheets:** One table = one workflow. One row = one input. One column = one transformation. This mental model scales from Clay to distributed systems.

**Make it legible:** Write specifications that both humans and AI can read. Use types, write tests, log everything. The clearer your system, the easier it is to maintain, debug, and hand off. Whether it's to another person or an autonomous agent.

The tools will keep evolving. The principles won't. Build systems that embody good principles, and they'll remain valuable regardless of what the next generation of workflow platforms looks like.
