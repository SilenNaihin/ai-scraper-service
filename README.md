# e2e-agentic-company

This is a reference implementation for a potential end-to-end agentic job processing pipeline.

Given a simple user input like _"backend dev jobs in austin this week"_, this system works
autonomously to produce a list of current, actionable job postings matching the query. The end
result is a list of job postings with extensive company information, and a set of
likely-actionable contacts a hiring firm can use.

## Why This Project Exists

Building production-ready agentic systems is hard. There are plenty of tutorials showing how to make a chatbot or a simple RAG pipeline, but very few resources cover the messy reality of shipping autonomous systems that handle real-world data at scale.

This project is an open-source release of production code we built at [Endflow](https://endflow.com) during the first half of 2025. We're sharing it because we learned a lot building these systems, and the lessons were hard to find elsewhere. Rather than let this code sit in a private repo, we cleaned it up as a reference implementation that demonstrates:

- **How to build systems that actually ship** - Not toy demos, but code patterns that handle edge cases, failures, and the chaos of real-world data
- **The full pipeline, not just pieces** - From natural language input to structured output, including all the glue code that tutorials skip
- **Lessons learned the hard way** - We built this for our own business first, hit every wall you'll hit, and documented how we solved (or worked around) each problem

### Companion Articles

Each major component has an in-depth writeup explaining the design decisions, tradeoffs, and lessons learned. These aren't documentation—they're detailed engineering narratives that explain _why_ things are built the way they are:

| Article | What You'll Learn |
|---------|-------------------|
| **[Text to Filters](writing/text-to-filters.md)** | How to use LLMs as translation layers between natural language and structured APIs. Covers prompt engineering, testing infrastructure, caching strategies, and handling user chaos. |
| **[Job Scraper](writing/job-scraper.md)** | Building high-volume scrapers that survive in the wild. Proxy infrastructure, browser automation, anti-detection, and LLM-powered self-healing selectors that fix themselves when sites change. |
| **[How Proxies Work](job_scraper_server/how-proxies-work.md)** | Deep dive into proxy mechanics: OSI layers, TCP/TLS handshakes, datacenter vs. residential proxies, rotation strategies, and detection evasion. Everything you need to understand before scaling scraping infrastructure. |
| **[AI Web Crawler](writing/ai-web-crawler.md)** | Creating an autonomous research agent that searches, evaluates, and extracts information from the web. Two-stage planning, cost management, and practical challenges like timeouts and protected sites. |
| **[Job Workflows](writing/job-workflows.md)** | The journey from no-code tools to custom workflow engines. Why we left Clay/n8n, how to think about data pipelines, deduplication, caching, and behavior-driven development for data systems. |
| **[Webhooks](writing/webhooks.md)** | Implementing reliable webhook delivery with exactly-once semantics. State management, retry logic, graceful shutdown, and why you should probably use an existing service instead of building your own. |

### Who This Is For

- **Engineers building agentic products** who want to see how the pieces fit together in a real system
- **Teams evaluating build vs. buy** for scraping, enrichment, or workflow automation
- **Anyone curious about production AI systems** beyond the "just call the API" tutorials

The code is meant to be read and learned from. Fork it, break it apart, steal the patterns that work for you.

## Overview

The system is hosted as a simple ExpressJS server, and is invoked through a single endpoint
`/run-pipeline-for-query`. More about that later in this README.

Internally, the pipeline flow looks something like this:

1. **Text-to-Filters**

   - Function: `convertUserInputToScrapeConfig()`
   - Transform: Plain English -> JobScrapeConfig

2. **Job Scraper**

   - Function: `scraperConsumer.findJobs()`
   - Transform: JobScrapeConfig -> JobResult[]

3. **Enrichment Planning** (once per run)

   - Function: `planEnrichmentCrawlStrategies()`
   - Transform: EnrichmentDefinition[] -> EnrichmentDefinitionWithSerpStrategy[]

4. **Job Processing** (parallel, for each job)

   - Function: `processJob()`
   - Transform: JobResult -> ProcessedJobResult
   - Steps:
     - Domain discovery (if needed)
     - Base company enrichment (web crawling)
     - Dynamic enrichments (web crawling with caching)
     - People search (find relevant contacts)

5. **Result Delivery**
   - Function: `enqueueResultsForWebhook()` or direct response
   - Transform: ProcessedJobResult[] -> Webhook or API response

As you can see in [index.ts](src/index.ts), the modular architecture allows the system to be
implemented concisely:

```typescript
async function initServices(): Promise<ServiceConfigSet> {
  const llmImpl = new OpenAILLMImpl();
  const serpImpl = new BraveSerpImpl();
  const notifier = new MockNotifier();
  const enrichmentCache = new EnrichmentCache();
  const peopleSearchImpl = new ApolloPeopleSearch(llmImpl, notifier);

  return { llmImpl, serpImpl, peopleSearchImpl, notifier, enrichmentCache };
}

async function runJobsPipelineForQuery(
  services: ServiceConfigSet,
  plainEnglishQuery: string
): Promise<ProcessedJobResult[]> {
  const scrapeConfig = await convertUserInputToScrapeConfig(
    plainEnglishQuery,
    services.llmImpl
  );

  // Enrichments are automatically detected from natural language
  const { data: enrichmentDefinitions } = await extractEnrichmentsFromUserInput(
    plainEnglishQuery,
    scrapeConfig,
    services.llmImpl
  );

  const response = await scraperConsumer.findJobs(scrapeConfig);
  const initialResults: JobResult[] = response.results;

  // Pre-planning phase: Convert enrichment definitions to crawl strategies.
  // These remain the same for all jobs/entities.
  const plannedEnrichments: EnrichmentDefinitionWithSerpStrategy[] =
    enrichmentDefinitions.length > 0
      ? await planEnrichmentCrawlStrategies(services.llmImpl, enrichmentDefinitions)
      : [];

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

### Submodules

Each submodule is designed as an independent library with clear entry points. See individual README files for detailed documentation:

- **[text-to-filters](src/submodules/text-to-filters/README.md)**: Converts natural language to structured data using LLM
- **[job-workflows](src/submodules/job-workflows/README.md)**: Core job processing and enrichment orchestration
- **[ai-web-crawler](src/submodules/ai-web-crawler/README.md)**: Autonomous web crawler with intelligent link selection
- **[webhooks](src/submodules/webhooks/README.md)**: Asynchronous webhook delivery with queuing and retry logic
- **[scraper-consumer](src/common/scraper-consumer/README.md)**: TypeScript API wrapper for the Python scraper service

## Quick Start

Get the complete system running with a single command, then test an end-to-end job processing pipeline.

### 🚀 **One-Command Setup**

```bash
./setup.sh
```

This interactive script will:

1. **Check prerequisites** (Node.js, Python, UV package manager)
2. **Set up the Python scraper service** (dependencies + browser automation)
3. **Install TypeScript dependencies**
4. **Configure environment variables** (with guided prompts for API keys)
5. **Test both services** to ensure they're working
6. **Run a complete end-to-end test** (optional)

### 📋 **Prerequisites**

The setup script will check for these, but you need:

- **Node.js** v18+ (I'm using v25.1.0)
- **Python** 3.8+ with [UV package manager](https://docs.astral.sh/uv/)
- **API Keys** (the script will prompt for these):
  - [OpenAI API key](https://platform.openai.com/api-keys) (for LLM processing)
  - [Brave Search API key](https://api.search.brave.com/app/keys) (for web search)
  - [Apollo.io API key](https://app.apollo.io/api) (for people search)

### ⚡ **Manual Setup** (if you prefer step-by-step)

If you want to understand each piece or the setup script fails:

<details>
<summary>Click to expand manual setup instructions</summary>

#### 1. **Python Scraper Service Setup**

```bash
cd job_scraper_server
./setup.sh  # Interactive setup with proxy configuration
cd ..
```

#### 2. **TypeScript Application Setup**

```bash
# Install dependencies
npm install

# Configure environment
cp example.env .env
# Edit .env with your API keys (see API Keys section below)
```

#### 3. **Start Both Services**

```bash
# Terminal 1: Python scraper service
cd job_scraper_server
uv run python src/server.py  # Runs on http://localhost:8000

# Terminal 2: TypeScript processing pipeline
npm run build
npm start  # Runs on http://localhost:4000
```

</details>

### 🔑 **API Keys Setup**

The setup script will prompt you for these. Get them here:

| Service              | Purpose                                         | Used By Module                                                                                                                                    | Code Example                                                                                                                      | Get API Key                                                          | Cost                     |
| -------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------ |
| **OpenAI**           | LLM processing (text analysis, JSON extraction) | [text-to-filters](src/submodules/text-to-filters), [job-workflows](src/submodules/job-workflows), [ai-web-crawler](src/submodules/ai-web-crawler) | [`OpenAILLMImpl`](src/service-modules/concrete-implementations/llm/openai.ts)                                                     | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) | ~$0.50-2 per job batch   |
| **Brave Search**     | Web search for company enrichment               | [ai-web-crawler](src/submodules/ai-web-crawler)                                                                                                   | [`BraveSerpImpl`](src/service-modules/concrete-implementations/serp/brave.ts)                                                     | [api.search.brave.com](https://api.search.brave.com/app/keys)        | 2000 free searches/month |
| **Apollo.io**        | People/contact search                           | [job-workflows](src/submodules/job-workflows)                                                                                                     | [`ApolloPeopleSearch`](src/submodules/job-workflows/service-modules/concrete-implementations/people-search/ApolloPeopleSearch.ts) | [app.apollo.io/api](https://app.apollo.io/api)                       | 50 free searches/month   |
| **Slack** (optional) | Error notifications                             | [notifier](src/service-modules/notifier-interface.ts)                                                                                             | [`SlackNotifier`](src/service-modules/concrete-implementations/notifier/slack.ts)                                                 | [Slack Webhook URL](https://api.slack.com/messaging/webhooks)        | Free                     |

### 🏗️ **System Architecture: Two Services**

This system runs as **two separate services** that work together:

| Service               | Port    | Purpose                                                                            | When to Use                                   |
| --------------------- | ------- | ---------------------------------------------------------------------------------- | --------------------------------------------- |
| **🐍 Python Scraper** | `:8000` | Raw job data extraction from Google Jobs using browser automation                  | Direct access when you only need job listings |
| **📦 TypeScript API** | `:4000` | Complete processing pipeline: scraping → enrichment → contacts → structured output | **Main endpoint** for production applications |

**🎯 In a real application:**

- **Frontend/Mobile apps** → Call `:4000` (TypeScript API) for complete job processing
- **Direct job scraping** → Call `:8000` (Python service) if you only need raw job listings
- **Microservices architecture** → Deploy both services independently with load balancing
- **Scaling** → Scale Python scrapers (`:8000`) horizontally for high-volume scraping, TypeScript API (`:4000`) for request orchestration

**🔄 How they work together:**

1. **TypeScript API** (`:4000`) receives natural language requests
2. **Converts** text → structured search config
3. **Calls Python scraper** (`:8000`) internally for raw job data
4. **Enriches** each job with company info + contacts
5. **Returns** complete structured results

> **💡 For most use cases, you'll only interact with `:4000`** - it handles the entire pipeline including calling the Python scraper automatically.

### 🧪 **Test the Complete Pipeline**

Once setup is complete, test with a real job search:

```bash
curl -X POST http://localhost:4000/run-pipeline-for-query \
  -H "Content-Type: application/json" \
  -d '{
    "user_input": "remote React developer jobs posted this week and show me their tech stack and funding information"
  }'
```

> **How do enrichments work?** Enrichments are additional data points that get automatically researched and added to each job/company. Simply describe what you want in natural language - phrases like "show me their tech stack", "include funding information", or "find their founder backgrounds" are automatically detected and converted into web crawling tasks. The system will crawl relevant sources to gather this information for each company.

**Expected Response:**

```json
{
  "success": true,
  "batch_id": "550e8400-e29b-41d4-a716-446655440000",
  "user_input": "remote React developer jobs posted this week and show me their tech stack and funding information",
  "results": [
    {
      "title": "Senior React Developer",
      "description": "We're looking for a senior React developer...",
      "listing_url": "https://example.com/jobs/123",
      "job_board_urls": ["https://linkedin.com/jobs/123"],
      "company_location": "San Francisco, CA",
      "attributes": {
        "job_type": ["FULL_TIME"],
        "posted_on": "2025-11-04T17:08:14.036Z"
      },
      "hiringCompany": {
        "name": "Acme Corp",
        "website": "acme.com",
        "description": "Cloud-based project management software for enterprises",
        "primaryIndustry": "SaaS",
        "enrichments": {
          "tech_stack": { "value": "React, Node.js, PostgreSQL, AWS..." },
          "funding_information": { "value": "Series B, $50M raised in 2024..." }
        }
      },
      "contacts": [
        {
          "name": "John Smith",
          "title": "Engineering Manager",
          "email": "j.smith@acme.com"
        }
      ]
    }
  ],
  "count": 1
}
```

### 🔧 **Troubleshooting**

**"Connection refused" errors:**

```bash
# Check if services are running
curl http://localhost:8000/health  # Python scraper
curl http://localhost:4000/health  # TypeScript app
```

**API key errors:**

- Verify keys in `.env` file
- Check API key quotas/billing
- Ensure no extra spaces around keys

**Proxy issues:**

- Edit `job_scraper_server/private_config/proxy_config.json`
- Use free proxies from [webshare.io](https://www.webshare.io/)

**No results returned:**

- Check the Python scraper logs for blocking/CAPTCHA issues
- Try a broader search query
- Verify proxy configuration is working

### 🎯 **What Happens in a Complete Pipeline Run**

1. **[Text-to-Filters](src/submodules/text-to-filters)**: `"remote React developer jobs"` → structured search config
2. **[Job Scraper](job_scraper_server)**: Search config → raw job listings from Google Jobs
3. **[Enrichment Planning](src/submodules/text-to-filters/define-enrichments.ts)**: Convert enrichment definitions → web crawling strategies (once per batch)
4. **[Job Processing](src/submodules/job-workflows)** (parallel, for each job):
   - **Domain discovery**: Find company website if missing
   - **Base company enrichment**: Crawl company site for basic info (description, size, etc.)
   - **Custom enrichments**: Web-crawl for user-defined data (tech stack, funding, etc.)
   - **[People search](src/submodules/job-workflows/service-modules/people-search-interface.ts)**: Find hiring managers/contacts at the company
5. **[Webhook Delivery](src/submodules/webhooks)**: Send results to webhook URL (if provided) or return directly

The entire process typically takes 30-60 seconds for a batch of 10-20 jobs.

**Response** (with webhook):

```json
{
  "success": true,
  "batch_id": "550e8400-e29b-41d4-a716-446655440000",
  "queued": 15,
  "webhook_url": "https://your-webhook-endpoint.com/results"
}
```

**Response** (without webhook - synchronous):

```json
{
  "success": true,
  "batch_id": "550e8400-e29b-41d4-a716-446655440000",
  "user_input": "software developer jobs in San Francisco posted this week",
  "results": [
    /* array of ProcessedJobResult objects */
  ],
  "count": 15
}
```

## Some notes on the implementation architecture

**Why initialize services separately?**

This system uses **generalized interfaces** for all external services. Each submodule accepts these abstract interfaces rather than concrete implementations, allowing you to swap providers without changing any submodule code.

**Service Interfaces**:

- [`LLMImpl`](src/service-modules/llm-interface.ts): Basic abstraction over single LLM prompts. The reference implementation uses an [OpenAI implementation](src/service-modules/concrete-implementations/llm/openai.ts).
- [`SerpImpl`](src/service-modules/serp-interface.ts): Interface for basic SERP functionality. The crawler use this to retrieve webpage snippets. The reference implementation uses a [Brave Search implementation](src/service-modules/concrete-implementations/serp/brave.ts).
- [`NotifierImpl`](src/service-modules/notifier-interface.ts): Acts as a notification service for when things go wrong. The reference implementation uses a [mock implementation](src/service-modules/concrete-implementations/notifier/mock.ts), which just logs to the console.
- [`PeopleSearchImpl`](src/submodules/job-workflows/service-modules/people-search-interface.ts): Used to find contacts for a company. The reference implementation uses an [Apollo.io implementation](src/submodules/job-workflows/service-modules/concrete-implementations/people-search/ApolloPeopleSearch.ts). This interface is less standardized right now, and needs some work.

To add a new provider (e.g., Anthropic for LLM or Google for SERP), simply implement the corresponding interface and update `initServices()`. No changes to submodules are required.

## API Reference

### POST /run-pipeline-for-query

Executes the complete job processing pipeline.

**Request Body**:

```typescript
{
  user_input: string;     // Required: Natural language job query (including enrichment requests)
  webhook_url?: string;   // Optional: Async delivery endpoint
}
```

**Example Request**:

```json
{
  "user_input": "remote React developer jobs posted today and show me their tech stack"
}
```

**Example Request with Webhook**:

```json
{
  "user_input": "senior engineer jobs in Austin posted this week",
  "webhook_url": "https://your-endpoint.com/webhook"
}
```

## Notes for developers

**Make sure to use `JSON.stringify()` when interpolating objects into LLM prompts.** I caused the LLM to output
invalid JSON by not double-escaping whitespace control characters into hardcoded JSON examples. (The LLM saw these
as actual whitespace characters, and emitted those instead of escaped versions in the JSON).

### Example: Proper JSON Escaping in Prompts

**Wrong** - String interpolation creates invalid JSON examples:

```typescript
const text = 'Find founders.\nInclude their emails.';
const prompt = `
Example:
{
  "text": "${text}"
}
`;
// The LLM sees a literal newline and mimics it, producing unparseable JSON
```

**Correct** - Use `JSON.stringify()` to properly escape:

```typescript
const text = 'Find founders.\nInclude their emails.';
const prompt = `
Example:
${JSON.stringify({ text }, null, 2)}
`;
// The LLM sees "Find founders.\\nInclude their emails." (properly escaped)
// and produces valid, parseable JSON
```
