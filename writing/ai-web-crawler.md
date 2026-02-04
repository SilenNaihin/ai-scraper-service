# Building an AI Web Agent

## Table of Contents

1. [The Public Interface](#the-public-interface)
2. [Two-Stage Planning: Separating Strategy and Execution](#two-stage-planning-separating-strategy-and-execution)
3. [The Agent Loop](#the-agent-loop)
4. [Practical Challenges](#practical-challenges)
   - [How Companies Handle Protected Sites](#how-companies-handle-protected-sites)
5. [Errors We Made Along the Way](#errors-we-made-along-the-way)
6. [Advanced Techniques We Didn't Implement](#advanced-techniques-we-didnt-implement)
7. [What Inspired Us: Claygent's Limitations](#what-inspired-us-claygents-limitations)
8. [Final Thoughts](#final-thoughts)

Abracadabra. You're now a recruiter at an AI company passionate about AI safety. Before proceeding to interview your candidates, you need to figure out if any of them have public opinions on AI alignment.

The manual research process looks like this:

1. Run a Google search for the candidate's name, including the key term "AI alignment".
2. Visit all potentially relevant links.
3. Keep searching and clicking through pages until you're confident in your answer.
4. Write your conclusion; "John's opinion on AI alignment is ...".

This takes 30+ minutes per candidate.

Or, if you're lucky, you're in 2025 and have the luxury of using a web agent:

```txt
Find any opinions or statements our candidate "John XYZ" said about AI
safety or alignment, then summarize their opinion (or write "No Public
Opinion" if you found nothing).
```

The agent runs a Google search, decides which links looks promising,
visits them, and continues until it has a definite answer. It's the same process
you'd handle manually in 30 minutes, except the agent finishes
autonomously in 30 seconds.

Now imagine that instead of 1 agent, you have 30, and you can run them
all simultaneously.
_All of a sudden, the manual research process that takes 15 hours for 30 candidates instead takes 30 seconds. This is the power of agents._

![Agentic Web Crawler](./assets/agent_vs_manual.jpeg)

Below we explain how we built our agentic web crawler similar to [Claygent](https://www.clay.com/claygent) or
[Manus](https://manus.im/). This article builds on the
[job scraper](job-scraper.md) we use to retrieve single page contents.
You can theoretically substitute our scraper for any scraping service, as long as its
output is convertible to our
[expected result format](../src/common/scraper-consumer/scraper-consumer.ts#L16-L22).
The [job workflows article](job-workflows.md) shows how we use this agent
in a production pipeline, and the
[text-to-filters article](text-to-filters.md) discusses how enrichments
like these transform generic data into something customers actually pay for.

## The Public Interface

[Our implementation](../src/submodules/ai-web-crawler/crawler.ts) is invoked
via a single function call:

```typescript
// In src/submodules/ai-web-crawler/crawler.ts
async function agenticCrawl(
  llmImpl: LLMImpl, // LLM for extraction and decision-making
  serpImpl: SerpImpl, // Search engine for finding starting URLs
  lookingFor: string, // Natural language description of what to extract
  startingPoint: CrawlStartingPoint // Where to begin: Either a search query or known URLs
): Promise<Result<string, GeneralErrorValue>>;
```

The `CrawlStartingPoint` handles two scenarios:

```typescript
type CrawlStartingPoint =
  | { type: 'given-urls'; urls: string[] } // Known starting points - we have URLs already
  | { type: 'serp-find-urls'; query: string; resultLimit: number }; // No starting point - search for URLs to scrape
```

For the recruiter example, we'd search for the candidate's name and relevant keywords. For company enrichment (our production use case), we often know the company website URL beforehand. The agent handles both scenarios.

## Two-Stage Planning: Separating Strategy and Execution

Our architecture splits planning into two distinct phases:

1. **General 'specific to a batch' strategy**: Fleshes out specifically what the agent should look for and avoid in greater detail, and defines a suggested search query template in case we need to discover initial search URLs.
2. **Execution 'specific to a single record' strategy:** Either using a URL we already have, or building a search query specific to the record we're researching. Instead of "{person name}'s opinion on AI safety", we now have "John Smith's opinion on AI safety".

In a one-step system without this separation, the plan would be fully
regenerated for every row. That wastes LLM tokens and produces
inconsistent results.

For example, for our recruiter screening 50 candidates, we define the enrichment once
("AI safety opinions"), then execute it 50 times, once per candidate.
We minimize work per prompt by splitting into strategy (once per run) and
execution (once per row).

![Two-Stage Planning](./assets/two_step_system_agent.jpeg)

Here's how it works.

### Step 1: Define what we want (once per run)

Start with a user-like input that describes what we want to extract
in 1-2 sentences.

```typescript
const enrichmentDefinitions: EnrichmentDefinition[] = [
  {
    newColumnName: 'ai_safety_opinions',
    description: 'Public opinions or statements about AI alignment and safety',
    entityTypeEnriching: 'PERSON',
  },

  // Or for companies:
  {
    newColumnName: 'funding_info',
    description:
      'Information about company funding, including investors and current round.',
    entityTypeEnriching: 'COMPANY',
  },
];
```

### Step 2: LLM generates detailed strategy (once per batch)

An LLM call expands the given definition into a detailed plan the crawler can
effectively use. The plan doesn't have knowledge of any specific record yet.

For candidate research, the result isn't a query like
"find AI safety opinions for John Smith". Instead, it just answers the
question "if we want to search for a candidate's opinions on AI safety, what should we look for?".

```typescript
// For candidate research:
const candidateStrategy: EnrichmentSerpStrategy = {
  lookingFor: `Public statements, blog posts, tweets, or articles about AI alignment and safety. 
    This includes:
    - Explicit opinions on AI risk or safety
    - Discussions about alignment problems
    - Views on AI governance or regulation
    - Technical work related to AI safety
    
When evaluating sufficiency, finding any clear statement is sufficient. Look for personal 
blogs, Twitter/X, Medium posts, GitHub discussions, academic papers, or podcast appearances.`,
  serpQueryTemplate:
    '{candidateName} AI alignment safety opinions blog twitter',
};

// For company enrichment:
const companyStrategy: EnrichmentSerpStrategy = {
  lookingFor: `Information about the company's funding and investors. This includes:
    - Funding rounds and amounts raised
    - Lead investors and venture capital firms involved  
    - Current funding stage (seed, Series A/B/C, etc.)
    - Recent funding announcements
    
This does NOT include information about companies they've invested in. When evaluating 
sufficiency, funding amounts and current stage are essential; detailed investor 
backgrounds are ideal but not required. Look for press releases, Crunchbase-style 
pages, and funding announcements.`,
  serpQueryTemplate: '{companyName} funding investors venture capital raised',
};
```

### Step 3: Apply strategy to each row (once per record)

Then for each entity (candidate or company), we construct the starting point and call the crawler. [Here's how it's used in our production code](../src/submodules/job-workflows/process-job.ts#L697-L703):

```typescript
// If we have a known URL (like company website), use it directly
const { data: crawlResult, error } = await agenticCrawl(
  llmImpl,
  serpImpl,
  lookingFor,
  { type: 'given-urls', urls: [companyWebsite] }
);

// Otherwise, generate search query from template and search
// For candidate: "John Smith AI alignment safety opinions blog twitter"
// For company: "Acme Corp funding investors venture capital raised"
const searchQuery = await generateSearchQueryFromTemplate(
  llmImpl,
  strategy.serpQueryTemplate,
  `Name: ${entityName}`
);

const { data: crawlResult, error } = await agenticCrawl(
  llmImpl,
  serpImpl,
  lookingFor,
  { type: 'serp-find-urls', query: searchQuery, resultLimit: 5 }
);
```

The generated `lookingFor` prompt can theoretically be written directly,
but that's impractical. Imagine asking a non-technical user to write
comprehensive, specific instructions to tell an agent exactly what to look
for and avoid. Users aren't going to do that!

Usually we'll get a ambiguous sentence or two, so we use the LLM to expand their _intent_ into explicit
crawler instructions. The LLM guesses: "If the user were to write out all
their implicit wants and instructions, what would that look like?"

## The Agent Loop

Let's _build the researcher_ now.

Our agent will follow the same process as the manual recruiter above.

> Search Google, click the most promising links, skim for relevant content, decide if they need more information, then either stop or continue to research.

The crawler uses an LLM in three distinct roles:

- **Extractor**: Pulls relevant information from pages, discarding everything else.
- **Evaluator**: Assesses information sufficiency ("Do we have what we need?") and determines when to stop crawling.
- **Decision-maker**: Selects which links to follow next based on gaps in the currently possessed information.

![Agentic Roles](./assets/agent_roles.jpeg)

Here's [the implementation](../src/submodules/ai-web-crawler/crawler.ts#L322-L453) broken down by stage:

### Initial Setup

```typescript
export async function agenticCrawl(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  lookingFor: string,
  startingPoint: CrawlStartingPoint
): Promise<Result<string, GeneralErrorValue>> {
  const initialUrls: string[] = await determineStartingUrls(
    llmImpl,
    serpImpl,
    lookingFor,
    startingPoint,
  );

  if (initialUrls.length === 0) {
    return success("No relevant information found - no suitable starting URLs found.");
  }
```

The [determineStartingUrls](../src/submodules/ai-web-crawler/crawler.ts#L232-L274)
function either returns the given URLs directly or searches via SERP and uses
the LLM's **decision-maker** role to pick the most promising starting points.

For our candidate research, it might search "John Smith AI alignment safety
opinions" and select which of the top results look most relevant.

### Scrape and Extract

```typescript
// Scrape initial pages
const currentRawResults: ContentScraperResult[][] = [
  await scrapeMultiplePageContents(initialUrls),
];

// LLM role: EXTRACTOR
// Extract only relevant information from each page
const currentProcessedResults: ProcessedCrawlResult[] = [];

if (currentRawResults.length > 0) {
  const compacted: ProcessedCrawlResult[] = await Promise.all(
    currentRawResults.flatMap((results) =>
      results.map((result) =>
        compactIntoGeneralInformationResult(llmImpl, lookingFor, result)
      )
    )
  );
  currentProcessedResults.push(...compacted);
}
```

The [compactIntoGeneralInformationResult](../src/submodules/ai-web-crawler/crawler.ts#L480-L494) function uses the LLM as an **extractor**. Given a full webpage in markdown and the expanded `lookingFor` prompt from
[planning phase 1](#step-2-llm-generates-detailed-strategy-once-per-run),
it returns a bulleted list of relevant information only. This saves tokens
and keeps the agent focused, especially during later evaluation passes.

### Agent Iteration Loop

```typescript
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    // LLM role: EVALUATOR
    // Assess whether we have sufficient information and decide if we should continue
    const {
      sufficiencyLevel,
      reasoning: evaluatorReasoning,
    } = await evaluateIfInfoIsSufficient(llmImpl, lookingFor, currentProcessedResults);

    // Decide whether to continue based on sufficiency and iteration count
    const { shouldContinue, logMessage } = shouldContinueCrawl(sufficiencyLevel, i);

    if (!shouldContinue) {
      break;
    }
```

The [evaluateIfInfoIsSufficient](../src/submodules/ai-web-crawler/src/evaluator.ts)
function uses the LLM as an **evaluator**. It returns one of three sufficiency
levels:

- `MISSING_REQUIRED_INFO`: Keep going.
- `HAS_ALL_REQUIRED_BUT_INSUFFICIENT_OPTIONAL_INFO`: Continue only if we've tried less than 2 iterations.
- `HAS_ALL_NEEDED_INFO`: Stop immediately.

The [shouldContinueCrawl](../src/submodules/ai-web-crawler/crawler.ts#L276-L310)
function enforces cost control by limiting iterations even when optional
information is missing. This prevents the agent from crawling unnecessarily for diminishing returns.

### Link Selection

```typescript
// Get candidate links from most recently scraped pages
// We only use recent links to keep context focused for smaller LLMs
const linkOptions: CrawlerLink[] = calculateCrawlCandidateLinks(
  currentProcessedResults,
  currentRawResults[currentRawResults.length - 1]
);

// LLM role: DECISION-MAKER
// Pick which links are most likely to fill information gaps
const { next_relevant_links } = await pickLinks(
  llmImpl,
  lookingFor,
  evaluatorReasoning, // Use gaps identified by evaluator to guide selection
  linkOptions
);

if (next_relevant_links.length === 0) {
  break; // No promising links found, stop
}
```

The [calculateCrawlCandidateLinks](../src/submodules/ai-web-crawler/crawler.ts#L83-L110)
function extracts unvisited links from recent pages, normalizes URLs, and
filters against a blacklist.

We only use links from the most recent crawl iteration. This keeps context
focused and works better with smaller, cheaper LLMs. An aggregated list from
all iterations would overwhelm the context window and reduce selection quality. _This is a depth-first search_.

The [pickLinks](../src/submodules/ai-web-crawler/src/pick-link.ts) function uses
the LLM as a **decision-maker**, selecting links that are most likely to
contain missing information. For example, if the evaluator notices we're
missing some basic company details, it'll pick the link to the company's about page!

### Continue Scraping

```typescript
    // Scrape selected pages
    const nextRawResults: ContentScraperResult[] = await scrapeMultiplePageContents(next_relevant_links);
    currentRawResults.push(nextRawResults);

    // Extract relevant info from new pages (LLM as EXTRACTOR again)
    const compacted: ProcessedCrawlResult[] = await Promise.all(
      nextRawResults.map((rawResult) =>
        compactIntoGeneralInformationResult(llmImpl, lookingFor, rawResult)
      )
    );
    currentProcessedResults.push(...compacted);
  }
```

The loop repeats: _scrape -> extract -> evaluate -> decide -> scrape again -> extract -> evaluate -> ..._, until we either have enough information or hit
the designated iteration limit.

### Final Compilation

```typescript
  // Deduplicate and consolidate all extracted information
  const finalResult = await compactIntoFinalResult(
    llmImpl,
    lookingFor,
    currentProcessedResults
  );

  return success(finalResult);
}
```

The [compactIntoFinalResult](../src/submodules/ai-web-crawler/crawler.ts#L522-L534)
function uses the LLM to deduplicate and merge information from all processed
pages into a single coherent response. The final result is a bulleted list
of points relevant to the original `lookingFor` prompt. The goal is to be a perfect,
concise research summary.

### Consuming the results

Not every system should leave the results in a bulleted list - some consumers
will want a more structured output format. See the
[text-to-filters article](text-to-filters.md) for strategies on validation,
structuring, and improving the accuracy of LLM-extracted data.

If you're specifically interested in doing a deeper dive into agents, [Lilian Weng's agent overview](https://lilianweng.github.io/posts/2023-06-23-agent/) and the practical implementation advice from [UserJot's agentic systems article](https://userjot.com/blog/best-practices-building-agentic-ai-systems) are both great.

## Practical Challenges

Implementing an agentic web crawler is not without its challenges. Here are some of the practical challenges we faced and how we solved them.

![Practical Challenges](./assets/practical_challenges_agents.jpeg)

### Timeouts and Limits

Page load times are unpredictable. Some sites load instantly. Others never respond, or take 30+ seconds to load.
[Our scraper](../job_scraper_server/src/scraper_engine.py) sets a 30-second
default timeout with retry logic, but it's still possible to lose pages regularly due to
circumstances outside our control.

LLM APIs can also time out, and OpenAI or Anthropic rate limit you at inopportune moments. We handle this with simple
exponential backoff retry logic.

We also protect against "runaway costs" by setting a limit on the agent loop to via variable `MAX_ITERATIONS = 3`. It has to stop when we say so, regardless of how
"interesting" it finds the topic at hand.

### Cost Management

Each iteration costs money:

- N page scrapes (proxy + compute costs)
- M LLM calls (extraction, evaluation, link picking)

Without limits, costs explode exponentially. A single enrichment could crawl
50+ pages at $0.001 each, plus $0.05 in LLM calls. For our recruiter screening
50 candidates, that's potentially $2.50 per candidate if the agent goes deep. Multiply by 10,000 companies in production and you've spent $500+ on one
enrichment type. $2.50 per candidate is still a steal if you value your time more than $5 per hour, but it can get cheaper.

Early termination when we have "sufficient" information saves the most money.
The `HAS_ALL_REQUIRED_BUT_INSUFFICIENT_OPTIONAL_INFO` state enforces an ideal
balance between completeness and cost; "We already have all required info, is it really cost-effective to run another research loop?".

We track costs per enrichment type to identify which ones are worth the expense:

```typescript
// Track average cost per enrichment
const enrichmentStats = {
  // Company enrichments:
  funding_info: { avgPages: 4.2, avgCost: 0.08, successRate: 0.91 },
  tech_stack: { avgPages: 6.7, avgCost: 0.13, successRate: 0.76 },
  founder_background: { avgPages: 8.1, avgCost: 0.17, successRate: 0.63 },

  // Candidate research:
  ai_safety_opinions: { avgPages: 5.3, avgCost: 0.11, successRate: 0.42 },
};
```

For example, if an enrichment consistently costs $0.20 per entity with 60% success rate, we reconsider whether it's worth automating.

### Common Points of Failure

Unlike traditional selector-based scrapers, agentic AI crawlers won't break
when a website's HTML structure changes because they operate directly on
the page's textual content. However, they still have a few issues:

**LLMs may select irrelevant links repeatedly**: Sometimes the agent picks links
that seem promising but lead nowhere. Blog archives, press release listings,
generic "About Us" pages, etc. The evaluator keeps saying "missing required info"
and the agent keeps picking bad links. We added [link deduplication (visited URL tracking)](#visited-url-tracking)
and blacklisting to help prevent this.

**CAPTCHA and bot detection**: Cloudflare, reCAPTCHA, and bot detection
systems block scrapers from retrieving page contents. Our
[job scraper](../job_scraper_server/README.md) uses a few techniques to mitigate
this (warmed browser profiles, rotating proxies, integrated reCAPTCHA solver),
but even then some public sites are impossible to scrape reliably.

**Information doesn't exist**: Not all data is publicly available. Some
companies don't disclose funding. Some candidates have never written publicly
about AI safety, and that's fine. "We couldn't find any info" is a perfectly
valid answer to any search query. The agent needs to recognize this and return "No Public Opinion"
rather than hallucinate fake facts or scrape indefinitely trying to find
information that doesn't exist.

**Extracting irrelevant information**: The original user query goes through two rounds of LLM processing. First to generate the explicit scraping prompt, then for the interpretation of those instructions when executing the crawl. It's possible that the crawler can lose the plot and misinterpret instructions and scrape information we don't care about. Read the [text-to-filters article](text-to-filters.md) for more details on how to handle converting textual user intent into testable outputs.

### Link Blacklisting

As mentioned, in our implementation in this repo we used a blacklist to avoid scraping sites that are difficult to scrape.

[Our blacklist](../src/submodules/ai-web-crawler/src/blacklist.ts) includes:

- Social media feeds (twitter.com, facebook.com, linkedin.com feeds)
- Search engines (google.com, bing.com)
- Generic navigation (login pages, privacy policies, cookie notices)
- Media hosting (youtube.com, vimeo.com video pages)
- Job boards (indeed.com, glassdoor.com listings)

```typescript
// Link: src/submodules/ai-web-crawler/src/blacklist.ts
export const ALL_BLACKLISTED_DOMAINS = new Set([
  'twitter.com',
  'facebook.com',
  'linkedin.com',
  'youtube.com',
  'google.com',
  // ... dozens more
]);

function isBlacklisted(url: URL): boolean {
  const hostname = url.hostname;

  // Check exact domain and parent domains
  if (ALL_BLACKLISTED_DOMAINS.has(hostname)) {
    return true;
  }

  const parts = hostname.split('.');
  for (let i = 1; i < parts.length; i++) {
    const parentDomain = parts.slice(i).join('.');
    if (ALL_BLACKLISTED_DOMAINS.has(parentDomain)) {
      return true;
    }
  }

  return false;
}
```

You might notice that the blacklist contains many useful sites. After all, if we're looking for information on people or a business, aren't sites like LinkedIn, Facebook, Medium, etc. exactly where we should look?

The answer is: Yes, but not exactly. Extremely large/useful sites like this either require a login in order to
view data, have very heavy bot protection, or both.

![Scraping LinkedIn Notice](./assets/scraping_linkedin_notice.png)

Person and company information is valuable, so these companies protect
it well. Often, they either want to sell it themselves, or want to protect their IP. [They're not going to make getting it easy](job-scraper.md#detection-vulnerabilities--constraints).

While the information they contain _is_ worth retrieving,
getting around the restrictions completely on your own is difficult. The red team <-> blue team dynamic here
means you'll constantly need to evolve your approach.

### How We Handled Protected Sites

You have to decide how much you care about owning the full scraping infrastructure vs giving enough context and knowledge to the agent to be useful given user queries.

Web enrichment platforms like [Claygent](https://www.clay.com/claygent), [Manus](https://manus.im/), and others don't actually scrape sites like LinkedIn or Crunchbase directly in most cases. Instead, they use a hybrid approach like we did.

![Handling Protected Sites](./assets/handling_protection_agent.jpeg)

**Data Providers**: We integrated with third-party data providers like [Brightdata](https://brightdata.com/), [Crunchbase](https://www.crunchbase.com/), [Apollo.io](https://www.apollo.io/), and [Clearbit](https://clearbit.com/) who have either built the infrastructure to handle aggressive bot protection, or have official API access and data licensing agreements. Our agent didn't actually scrape LinkedIn data, it proxied the request to a data provider rather than scraping LinkedIn itself.

**Dedicated Site-Specific Scrapers**: For extremely high-value sites, some companies maintain dedicated engineering teams focused solely on keeping scrapers functional for specific platforms. This means constant monitoring, rapid response to site changes, and sophisticated evasion techniques (residential proxy networks, browser fingerprint randomization, CAPTCHA solving services, session management). This is expensive and labor intensive, which is why it's only viable for platforms with universally valuable data.

**Official API Access**: Where possible, we used official APIs. For example, Twitter/X has a paid API tier, as does Crunchbase. These are often rate limited and expensive, but provide reliable, structured data without the cat and mouse game.

**Intelligent Routing**: Modern enrichment platforms automatically route requests to the most appropriate source. If you ask for company funding information, it might check Crunchbase's API first, fall back to public press releases if that fails, and only attempt direct scraping of investment databases as a last resort.

For a bootstrapped or internal system like ours, we made the pragmatic choice: focus on scrapeable sites (company blogs, press releases, public documentation), blacklist the heavily-protected ones, and integrate with data providers directly when we need that specific data. This lets us keep costs low while still providing value, even if we can't access _everything_.

### Visited URL Tracking

The [calculateCrawlCandidateLinks](../src/submodules/ai-web-crawler/crawler.ts#L83-L110) function tracks visited URLs to avoid scraping the same page twice:

```typescript
function calculateCrawlCandidateLinks(
  processedResults: ProcessedCrawlResult[],
  previousCrawlResults: ContentScraperResult[]
): CrawlerLink[] {
  // Build set of already-processed URLs
  const checkedUrls: Set<string> = new Set(
    processedResults.map((result) =>
      extractNormalizedLink(result.url).toString()
    )
  );

  const results: CrawlerLink[] = [];

  for (const link of previousCrawlResults.flatMap(({ links }) => links)) {
    const normalizedUrl: URL = extractNormalizedLink(link.href);
    const normalizedHref: string = normalizedUrl.toString();

    // Skip if already visited
    if (checkedUrls.has(normalizedHref)) {
      continue;
    }

    checkedUrls.add(normalizedHref);

    // Skip if blacklisted
    if (!isBlacklisted(normalizedUrl)) {
      results.push(link);
    }
  }

  return results;
}
```

URL normalization handles trailing slashes, protocol variations
(http vs https), and fragments to ensure semantically equivalent links
like `https://example.com/about#some-inner-header` and `https://example.com/about/` are
treated as the same URL.

## Errors We Made Along the Way

Here's a high level summary of the errors we made along the way and the fixes we implemented. These are valuable lessons we learned from trial and error.

![Errors We Made Along the Way](./assets/web_enrichment_errors.jpeg)

### Not Implementing Confidence Scores Early

We initially returned extracted information without confidence scores.
When the agent found "Company X raised $10M in Series A" on a blog post from
2019, we had no way to tell if this was current information or outdated.

Adding confidence scores retrospectively was painful. We should have
had a better verifiable grounding system from the start:

```typescript
interface ExtractedInformation {
  content: string;
  confidence: 'high' | 'medium' | 'low';
  source_url: string;
  date_scraped: Date;
  freshness_indicator?: 'current' | 'historical' | 'unknown';
}
```

### Underestimating Webpage Token Count

We initially passed lists of entire page contents to the final LLM compilation
step. With 10+ pages of extracted information, the context exploded to 50K+
tokens. Compilation became slow, expensive, and wasteful.

The fix: extract only relevant bullet points from each page rather than
keeping full page context. The
[compactIntoGeneralInformationResult](../src/submodules/ai-web-crawler/crawler.ts#L480-L494)
function returns condensed markdown bullets instead of full page contents.
This also saves hugely on sufficiency evaluation, which runs once
_per research iteration, per record_.

**Why separate extraction from the main loop?** Most agentic systems use a single monolithic prompt that handles extraction, evaluation, and decision making all in one LLM call. We deliberately separated these concerns. Each iteration, we first extract relevant info from pages, _then_ evaluate sufficiency, _then_ decide which links to follow. This separation means:

1. **Token efficiency**: The evaluator and link picker only see condensed bullet points, not full page HTML/markdown
2. **Prompt clarity**: Each LLM call has a single, focused job rather than juggling multiple responsibilities
3. **Debuggability**: When something goes wrong, we can pinpoint which stage failed (extraction? evaluation? link selection?)
4. **Cost control**: We can cache extraction results and re-evaluate them without re-processing pages

The downside is more LLM calls per iteration. But when each call is cheaper and more reliable due to focused context, the tradeoff is worth it.

Remember, we aren't building a general agentic system here. We're building a specialized agent for web enrichment. The agent is a tool to help us get the job done.

### Not Logging Link Selection Reasoning

When the agent picked bad links, we had no visibility into _why_.
The [pickLinks](../src/submodules/ai-web-crawler/src/pick-link.ts) function
returns selected URLs because we initially didn't log the reasoning.

Adding structured logging helped debug link selection:

```typescript
interface LinkPickerResult {
  reasoning: string; // Why these links were chosen
  next_relevant_links: string[];
}
```

Now when the agent repeatedly picks irrelevant links, we can see its reasoning
and adjust prompts or blacklists accordingly.

### Treating All Enrichments Equally

Some enrichments (funding info, tech stack) have high success rates and clear
sufficiency criteria. Others (candidate opinions on niche topics, company
culture details) are fuzzy and rarely found. For our recruiter, AI safety
opinions are hit-or-miss; some candidates write prolifically about it, others
have never mentioned it publicly.

We ran all enrichments with the same `MAX_ITERATIONS = 3` setting. The fuzzy
ones wasted credits crawling for information that doesn't exist, while the
reliable ones should have used more iterations to find optional details.

A better approach would be to configure the iteration count and required
confidence threshold per enrichment:

```typescript
const enrichmentConfigs = {
  funding_info: { maxIterations: 3, requiredConfidence: 0.7 },
  tech_stack: { maxIterations: 4, requiredConfidence: 0.6 },
  ai_safety_opinions: { maxIterations: 2, requiredConfidence: 0.5 }, // Often doesn't exist
  founder_opinions: { maxIterations: 2, requiredConfidence: 0.5 }, // Often doesn't exist
};
```

Or even better: have an LLM evaluate a batch of enrichments in hindsight, and automatically adjust the configuration based on the results.

### Not Implementing Retry Budgets Per Enrichment

When an enrichment failed, we just returned "No information found." But
sometimes failures were transient: rate limits, temporary site outages,
timeout issues are all "failures" but don't necessarily denote that
the information doesn't exist.

More granular retry budgets would have been better:

```typescript
interface EnrichmentAttempt {
  enrichmentType: string;
  companyId: string;
  attemptNumber: number;
  maxAttempts: 2;
  lastFailureReason: 'timeout' | 'rate_limit' | 'site_down';
  retryAfter?: Date;
}
```

Transient failures get retried later, while genuine "no information exists"
cases don't waste credits.

### Ignoring Structured Data Opportunities

Many sites have structured data
([Schema.org markup](https://schema.org/), [JSON-LD](https://json-ld.org/))
that's easier to parse than natural language, is already structured, and is
generally information-dense. Our system just scraped everything as
markdown and used LLMs for extraction and structuring.

For company information, checking for structured data first would have been faster and cheaper:

```typescript
// Check for structured data first
const structuredData = extractSchemaOrgData(htmlContent);
if (structuredData?.organization) {
  return {
    name: structuredData.organization.name,
    description: structuredData.organization.description,
    founded: structuredData.organization.foundingDate,
    // ... use structured data when available
  };
}

// Fall back to LLM extraction only when needed
return await extractRelevantInfo(llm, lookingFor, markdownContent);
```

## Advanced Techniques We Didn't Implement

### Search Algorithms and Backtracking

Our crawler uses simple unidirectional depth-first link following.
When it picks links, it commits to them and never reconsiders links from
parent pages. More sophisticated approaches would:

**Backtracking (Depth-First Search with Backtracking)**: Explore one path deeply until it hits a dead end or produces no valuable information, then return to the most recent decision point and try an alternative. Think of it like exploring a maze: you follow one corridor all the way to the end, and if it's a dead end, you walk back to the last intersection and try a different path. In web crawling, this means keeping track of unexplored links at each level so we can return to them if our current path proves unfruitful.

**Best-First Search (Greedy Search)**: Maintain a priority queue of all discovered but unvisited links, scored by predicted relevance. Always crawl the most promising link next, regardless of where it came from in the site hierarchy. This is like having a to-do list where you always tackle the highest-priority item first. The challenge is accurately scoring links _before_ scraping them. We'd need the LLM to predict relevance from just the link URL and surrounding context. This approach naturally handles backtracking: if a path isn't productive, other high-value links from elsewhere remain in the queue.

**Beam Search**: A hybrid approach that maintains exactly K "beams" (active paths) simultaneously, exploring them in parallel and pruning the least promising ones at each step. Borrowed from machine translation and speech recognition, beam search is like running K parallel depth-first searches but continuously killing off the worst performers. For example, with beam width K=3, we might explore links from our top 3 most promising pages, score all their children, then keep only the best 3 overall for the next iteration. This balances exploration (we try multiple paths) with computational efficiency (we don't explode into combinatorial complexity). Unlike best-first search which considers _all_ discovered links, beam search only remembers the top K at each depth level.

Implementation sketch for beam search:

```typescript
interface ScoredLink {
  url: string;
  relevanceScore: number; // 0-1, how likely this contains target info
  depth: number;
  pathHistory: string[];
}

async function beamSearchCrawl(
  startUrls: string[],
  lookingFor: string,
  beamWidth: number = 3
): Promise<string> {
  // Maintain top-K paths
  let beam: ScoredLink[] = startUrls.map((url) => ({
    url,
    relevanceScore: 1.0,
    depth: 0,
    pathHistory: [url],
  }));

  while (beam.length > 0 && averageDepth < MAX_DEPTH) {
    // Scrape all URLs in current beam
    const scrapedPages = await scrapeMultiple(beam.map((b) => b.url));

    // Extract and evaluate each
    const evaluations = await evaluatePages(scrapedPages, lookingFor);

    // Get candidate next links from each page
    const candidates: ScoredLink[] = [];
    for (const page of scrapedPages) {
      const nextLinks = await scoreLinks(page.links, lookingFor);
      candidates.push(...nextLinks);
    }

    // Keep top-K most promising
    beam = candidates
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, beamWidth);
  }
}
```

### Multi-Agent Systems

Our crawler consists of a single agent using multiple LLM calls.
More advanced systems would use specialized sub-agents:

- **Research Coordinator**: Plans the overall strategy, delegates to specialist agents.
- **Domain Specialists**: One agent for financial info, another for technical content, another for people information.
- **Fact Checker**: Validates information across multiple sources.
- **Synthesizer**: Merges results from all specialists.

![Multi-Agent Systems](./assets/multi_agent_example.jpeg)
Example of a multi-agent system for web enrichment. In practice, there's a lot of nuance here.

Following [UserJot's two-tier agent pattern](https://userjot.com/blog/best-practices-building-agentic-ai-systems),
the primary agent maintains context while stateless subagents do specialized
work:

```typescript
interface MultiAgentCrawler {
  coordinator: CoordinatorAgent;
  specialists: {
    financial: FinancialResearchAgent;
    technical: TechnicalResearchAgent;
    people: PeopleResearchAgent;
  };
  validator: FactCheckAgent;
}

async function multiAgentEnrich(company: Company): Promise<EnrichedData> {
  // Coordinator plans research tasks
  const plan = await coordinator.plan(company);

  // Specialists work in parallel (stateless subagents)
  const [financial, technical, people] = await Promise.all([
    specialists.financial.research(company, plan.financialAspects),
    specialists.technical.research(company, plan.technicalAspects),
    specialists.people.research(company, plan.peopleAspects),
  ]);

  // Validator checks for conflicts and confidence
  const validated = await validator.crossCheck([financial, technical, people]);

  // Coordinator synthesizes final result
  return await coordinator.synthesize(validated);
}
```

Each specialist would be trained (or prompted) with domain-specific knowledge.
The financial agent knows funding terminology, the technical agent understands
tech stacks, and the people agent recognizes job titles and org structures.
The relevance of research can be greatly increased when an agent only has
to focus on "what it's good at".

### Dynamic SERP Requests Mid-Crawl

Our crawler only performs SERP search once, to find a starting point
before the crawl even begins. More sophisticated agents would fire new
searches when hitting dead ends:

```typescript
async function adaptiveCrawl(
  initialQuery: string,
  lookingFor: string
): Promise<string> {
  let currentUrls = await serpSearch(initialQuery);
  let extractedInfo = [];

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const pages = await scrapeMultiple(currentUrls);
    const extracted = await extractInfo(pages, lookingFor);
    extractedInfo.push(extracted);

    // Evaluate sufficiency
    const evaluation = await evaluateInfo(extractedInfo, lookingFor);

    if (evaluation.sufficient) {
      break;
    }

    // If current path is dead, generate new search query
    if (evaluation.isDeadEnd) {
      const newQuery = await generateRefinedQuery(
        initialQuery,
        extractedInfo,
        evaluation.missingInfo
      );
      currentUrls = await serpSearch(newQuery);
    } else {
      currentUrls = await pickNextLinks(pages);
    }
  }

  return await consolidate(extractedInfo);
}
```

Similar to backtracking, the agent learns from failed search paths and
refines its queries on the fly. "Company X funding" led nowhere, so try
"Company X crunchbase series A."

### Hierarchical Information Organization

Our crawler was designed to fulfill targeted, piecewise requests. It returns
a flat markdown bullet list of relevant points. While fine for our use case, returning dynamic object structures is preferred:

```typescript
interface ResearchResult {
  topic: string;
  subtopics: Map<string, SubtopicResearch>;
}

interface SubtopicResearch {
  summary: string;
  confidence: number;
  sources: Source[];
  relatedSubtopics: string[];
}

// Example output
const output: ResearchResult = {
  topic: "Company X Technology Stack",
  subtopics: {
    "Backend": {
      summary: "Python with Django framework, PostgreSQL database",
      confidence: 0.92,
      sources: [
        { url: "techblog.companyx.com/architecture", date: "2024-03" }
      ],
      relatedSubtopics: ["Infrastructure", "APIs"]
    },
    "Frontend": {
      summary: "React with TypeScript, Next.js for server-side rendering",
      confidence: 0.88,
      sources: [...],
      relatedSubtopics: ["Mobile Apps"]
    }
  }
}
```

### Iterative Refinement with Self-Correction

Our agent makes decisions unidirectionally; It only checks "does this work
fulfill the task I was given" instead of considering
"does the task I'm attempting even make sense?". Advanced agents would
critique their own work on the fly, and switch gears if they realize the
research has started to diverge from its original goal:

```typescript
async function selfCorrectingCrawl(
  lookingFor: string,
  startUrls: string[]
): Promise<string> {
  let extractedInfo = await initialCrawl(startUrls, lookingFor);

  for (let refinementPass = 0; refinementPass < 2; refinementPass++) {
    // Agent critiques its own extraction
    const critique = await llm.doOneShotCompletion(
      null,
      `Review this extracted information for accuracy, completeness, and relevance:
      
      ${extractedInfo}
      
      What's missing? What seems inaccurate? What contradictions exist?`
    );

    if (critique.issuesFound.length === 0) {
      break;
    }

    // Generate targeted crawls to fix issues
    const fixupCrawls = await planFixupCrawls(critique.issuesFound);
    const additionalInfo = await executeCrawls(fixupCrawls);

    // Merge with conflict resolution
    extractedInfo = await mergeWithConflictResolution(
      extractedInfo,
      additionalInfo
    );
  }

  return extractedInfo;
}
```

The agent identifies gaps or contradictions in its own extraction and makes targeted follow up crawls to resolve them. This is a more advanced version of the [Reflexion](https://arxiv.org/abs/2303.11366) paper.

## What Inspired Us: Claygent's Limitations

[Claygent](https://www.clay.com/claygent) is [Clay's](https://www.clay.com/)
built-in agentic scraper. It abstracts away the complexity of dealing with
HTML directly, and instead makes it easy for users to just retrieve any
information they ask for. For building data pipelines in Clay tables,
it's Clay's killer feature. We were initially using this for OUR business's
internal pipelines.

The problem is that we couldn't use it at scale, for these reasons:

- **Price**: Each enrichment was expensive, and we were processing thousands of companies.
- **Timeout limits**: Claygent is hard-capped at 3 minutes per enrichment. Some research takes longer.
- **Lack of customization**: Without direct access to the underlying engine, we couldn't implement custom retry logic, cost controls, or specialized extraction prompts.

What we kept from Claygent's design:

- **Single function interface**: `agenticCrawl()` abstracts away all complexity without compromising on functionality. We ensure our system is just as _easy to use_.
- **HTML abstraction**: Callers describe what they want in natural language, and never touch HTML structure.
- **Automatic link following**: Agent decides which pages to visit next.

Building our own crawler gave us _complete control_ over costs, limits, and
gave us the freedom to implement things like custom retry logic and direct
pipeline integration. The tradeoff: we had to handle all this complexity
ourselves.

## Final Thoughts

**When to build vs buy**: [FireCrawl](https://www.firecrawl.dev/),
[Apify](https://apify.com/), [Manus](https://manus.im/), and others now offer
similar capabilities with better infrastructure than we could realistically
build ourselves. **_Build_** when you need deep customization, already have
scraping infrastructure, or have specific cost constraints that make
per-enrichment pricing unworkable. **_Buy_** when you just want data, and
don't want to deal with any of the maintenance that comes with building
a custom system.

And voila! We have a happy recruiter who can focus on sourcing and
interviewing the correct candidates instead of wasting hours on manual
research.
