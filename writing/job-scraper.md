# How to build a high-volume scraper that heals itself with AI

When building a job processing pipeline, you need a system to retrieve a list of jobs to be processed.
This is generally done in one of two ways:

1. By searching for jobs on the web, and compiling a list by hand.
2. By using an automated system (either an API or a scraper) to retrieve the jobs for you.

Using a preexisting API is generally preferable because they handle the internal scraping details and formatting for you.
However, for the purpose of remaining self-contained as much as possible, this article will focus on building a custom scraper.

## The problem - building the list by hand

Compiling a list of jobs manually is a tedious process. The process looks something like this:

1. Create a new spreadsheet.
2. Search the web for a given set of criteria (ideally, a search only happens once or a very minimal number of times).
3. Click into a job listing.
4. Read through the listing details, and populate each cell in a spreadsheet row using what you can gather from the listing.
5. Repeat steps 3 and 4 for each listing in the search.
6. If you need more results, modify your search in step 2 and continue from there.

As you can see, this process is both tedious and time-consuming. The amount of time a person spends building the list scales linearly
with the number of jobs they have to read through. Can we automate the process to save time? Luckily, the answer is yes - these six steps
are pretty well-defined as long we can assume:

- Page rendering can be automated.
- Page interactions can be automated (i.e. for expanding descriptions and loading dynamic content).
- The HTML structure of the jobs page is known ahead of time.
- The "structure" of our jobs output is the same for each listing.

Let's use the Playwright (TODO: Link) library to handle the browser automation.

## Automating job collection with Playwright

> For demonstration purposes, we'll be scraping Google jobs since most people are familiar with it.
> When scraping any site, remember to scrape respectfully (TODO: Link) and respect robots.txt as much as possible.

Let's start with a basic example, which just loads a single page:

```python
# TODO: Code
```

Then run the project: `uv run main.py q="Software developer jobs in US posted in the last day"`.

Chances are you'll be met with a Captcha or be blocked entirely - this is the web's defense against automated systems. This presents the core challenge of any scraping system: **How do you make automated requests that don't get blocked?**

The solution involves two key components:

## 1. Proxy Infrastructure

Using your home IP for scraping will quickly result in blocks and rate limits. We need to distribute requests across multiple IP addresses. For this project, we chose **datacenter proxies** as our foundation - they're cost-effective for learning and provide the control needed to understand the underlying mechanics.

> 📖 **Deep Dive**: For a complete breakdown of proxy types, the 9-layer proxy stack, and when to upgrade to residential proxies or scraping APIs, see our [Proxy Stack Guide](../job_scraper_server/proxy-stack-explained.md).

## 2. Browser Realism with Profile Warming

Even with proxies, you need your requests to look like they come from a real browser. We accomplish this through:

- **Playwright browser automation** - Handles JavaScript rendering and maintains realistic browser fingerprints
- **Profile Warming** - A human solves initial CAPTCHAs to establish "trusted" browser sessions with saved cookies and local storage
- **User agent rotation** - Cycling through realistic browser signatures

The Profile Warming approach keeps humans in the loop only when needed. Once a browser profile is "warmed" (CAPTCHA solved, cookies established), most sites won't repeatedly challenge the same session since they need to maintain good user experience.

For implementation details and getting started with the actual scraper, see the [Job Scraper README](../job_scraper_server/README.md).

## Navigation and Selecting the correct elements

Now that our setup is complete (i.e. we can access webpages without issue), it's time to automate the actual data retrieval.
IN order to do so, we need to ensure the data actually can be consistently accessed on the page we retrieve. Our scraper accomplishes
that by following a three-step process:

1. Ensure we're operating on the fully rendered version of the page (static vs. dynamic rendering).
2. Load any dynamically populated content that only appears after user interaction (i.e. making a web request to load some data when the user clicks a button).
3. Build an "selector tree" from the top-down to ensure elements are selected in a consistent, reproducible way.

### Static vs. Dynamic rendering - Ensuring you receive the full page contents

The modern web presents a fundamental challenge: not all content is available when the initial HTML loads. Many job sites use client-side JavaScript to load listings dynamically, meaning a simple HTTP request won't capture the full data.

Our scraper addresses this by using **Playwright's browser automation**, which executes JavaScript and waits for dynamic content to load. This ensures we're working with the fully rendered page that a human user would see.

### The Interaction Challenge: When Content Hides Behind Clicks

Here's where things get interesting. Modern job sites don't just render everything at once - they hide content behind user interactions to improve perceived performance and reduce server load.

Take Google Jobs, for example. When you search for jobs, you see a list, but the detailed descriptions only load when you click on individual listings. Even worse, Google Jobs uses infinite scroll - you only see the first 10-20 jobs until you scroll down to trigger more results to load.

**What we currently handle**: Our Google Jobs scraper implements [infinite scroll automation](../job_scraper_server/src/scrapers/google_jobs_scraper.py#L368) - it scrolls to the bottom of the page until it sees "No more jobs" messages, collecting all available job listings.

```python
async def _scroll_to_bottom(self, page: Page):
    # Keep scrolling until we see an end message
    while await get_end_elem_count() == 0:
        await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        await wait_sec_range(0.1, 0.1)
```

**What we're missing**: General "Show More" button clicking, expanding description sections, and handling complex interaction sequences. Each site has its own interaction patterns, and we currently handle these on a case-by-case basis rather than having a general solution.

## The Architecture That Emerged

Building a scraper that can handle multiple sites while staying maintainable led us to some specific architectural choices. Here's what we discovered and why:

### Why Firefox Over Chromium

This decision came down to a practical reality: **proxy context switching**.

When you're rotating through multiple proxies (essential for avoiding blocks), you need each browser context to use a different proxy. Chromium requires [complex proxy initialization](../job_scraper_server/src/scraper_init.py#L59) that doesn't play nicely with context-level proxy changes:

```python
# Chromium has to be initialized with a proxy for some reason when using different
# contexts. Each context will override this proxy config.
# browser = await playwright.chromium.launch(
#     headless=not args.debug_mode, proxy={"server": "IGNORED"}
# )
```

Firefox handles this more elegantly, allowing each context to have its own proxy without browser-level configuration. It's a small technical detail that has big implications for reliability.

### The Single Tab Reality (For Now)

We default to 1 tab not because it's optimal, but because **concurrent tabs are harder to get right**.

With single tabs, we have:

- Simpler proxy management (one proxy per browser context)
- Easier debugging (linear execution flow)
- Lower memory usage (fewer browser contexts)

**But this isn't ideal**. The goal is concurrent tabs for better throughput. We're just starting conservative to nail the fundamentals before adding complexity.

### Generic Framework: Why We Built It

Rather than building separate scrapers for each site, we created a [plugin architecture](../job_scraper_server/src/scraper_interface.py#L69). Here's how it works in practice:

**The Interface**: Every scraper implements the same contract:

```python
class ScrapeInterface(ABC, Generic[WorkUnit, JsonSerializableResult, SpecificArgsType]):
    async def discover_work_units(self, initial_page, args) -> list[WorkUnit]
    async def process_work_unit(self, page, unit, args) -> JsonSerializableResult
```

**How this makes it truly generic**:

When you send a request to `/scrape/google_jobs`, the system:

1. Routes to `GoogleJobsScraper` via the registry
2. Calls `discover_work_units()` → Returns 50 job URLs to scrape
3. Allocates tabs and calls `process_work_unit()` for each URL → Returns job details

When you send a request to `/scrape/content`, the same engine:

1. Routes to `ContentScraper` via the registry
2. Calls `discover_work_units()` → Returns 1 unit (the page itself)
3. Uses the same tab allocation but calls different `process_work_unit()` → Returns HTML-to-markdown

The engine doesn't know or care what a "job" or "content" is - it just manages browser tabs and passes work units through the interface. This means adding a new scraper for, say, e-commerce products, requires zero changes to the core engine. You just implement the two interface methods and register it.

For example, if you wanted to scrape Amazon product listings, you'd create an `AmazonScraper` where:

- `discover_work_units()` finds all product URLs on a search results page
- `process_work_unit()` extracts price, title, reviews from each product page

Register it with `scraper_registry.register_scraper("amazon", AmazonScraper())` and you can hit `/scrape/amazon` - the same browser management, proxy rotation, and tab allocation just works.

### Performance Optimization: Blocking The Noise

Every request to load images, fonts, and media files costs bandwidth and time. For data extraction, these resources are pure overhead.

Our [resource filtering](../job_scraper_server/src/scraper_engine.py#L536) blocks non-essential content:

```python
async def _route_filter_during_scrapes(route: Route, request: PlaywrightRequest):
    await _route_filter_base(route, request, ["image", "media", "font"])
```

The impact is dramatic - pages load ~40% faster with ~70% less bandwidth usage. When you're paying for proxy data transfer, this optimization pays for itself quickly.

## Current Limitations & Constraints

### Scale Limitations

- **Single browser instance**: All tabs share one browser process
- **Memory bound**: Each browser context uses ~50-100MB RAM
- **Proxy pool size**: Limited by number of available proxy servers
- **Sequential processing**: Work units processed one at a time per tab

### Detection Vulnerabilities

- **Browser fingerprinting**: While mitigated, sophisticated sites can still detect automation
- **Request timing**: Consistent timing patterns may indicate automation
- **Profile warming dependency**: Requires human intervention for CAPTCHA solving

### Configuration Complexity

- **Proxy setup**: Manual configuration required for each proxy server
- **Site-specific selectors**: Each target site requires custom scraping logic
- **Rate limit tuning**: Finding optimal request rates requires experimentation

## Where This Is All Heading

The current system works, but it still requires too much manual maintenance. Every time a site changes, someone needs to update selectors. Every new site requires writing custom extraction logic. We're aiming for something more autonomous.

### The Scraper Fragility Problem

The biggest maintenance burden in web scraping hits about a week after your scraper goes live: the site changes their HTML structure, and your scraper breaks.

Our current approach uses [well-defined CSS selectors](../job_scraper_server/src/scrapers/google_jobs_scraper.py#L51) organized into classes:

```python
class GoogleJobsPageSelectors:
    side_cards = "infinity-scrolling a[href^=\"https://www.google.com/search?\"]"
    preview_div = '#Sva75c div[style*="display: block;"] c-wiz > div > div > c-wiz:first-child'
```

This works, but it's brittle. When Google changes their CSS class names or DOM structure, these selectors break. We're essentially playing a cat-and-mouse game with every site update.

**The better way to do this**: XPath grounding with hash-based validation. Instead of fragile CSS selectors, we'll use XPath expressions anchored to parent node hashes. When the page's root hash matches our cache, we know the XPath is still valid. When it changes, we drill down through child nodes until we either find a cached path that still works, or detect that healing is needed. At that point, we can attempt recovery using groundings that still match with a 75% threshold, or trigger AI-powered reconstruction.

When a scraper breaks, the system can fix itself by:

1. **Detecting the failure**: Notice that selectors aren't finding expected elements
2. **Analyzing the new structure**: Use vision models and LLMs to understand the layout alongside HTML analysis
3. **Generating new selectors**: Create updated extraction logic automatically
4. **Validating the fix**: Test the new approach before deploying it

**Vision Models + HTML**: Rather than relying purely on CSS selectors, we can use vision models to identify job listings, company names, and descriptions visually. When combined with DOM analysis, this creates much more robust extraction that survives cosmetic changes.

**LLM-Powered Recovery**: When a selector breaks, an LLM can analyze the page structure, understand what changed, and generate new extraction code. A developer who can instantly adapt to site changes.

### Implementation: LLM-Powered Selector Healing

We've implemented an example LLM-powered healing system that automatically repairs broken selectors when page structures change. The system is designed as a modular layer that integrates seamlessly with the existing scraper infrastructure.

**How It Works:**

When a selector fails to find expected elements, the healing system:

1. **Detects the Failure** - Captures detailed context about what went wrong, including the page URL, expected vs actual element counts, and the selector that failed.

2. **Analyzes with LLM** - Sends the page HTML and failure context to an LLM, which analyzes the new structure and generates updated CSS selectors that should work with the changed page.

3. **Validates the Fix** - Tests the generated selector against the live page to ensure it actually finds the correct elements before using it.

4. **Retries with Context** - If validation fails, provides the failure context back to the LLM for another attempt (up to 3 tries), allowing it to learn from its mistakes.

5. **Stores In-Memory** - Keeps successful healings in memory for the duration of the scraper run, so the same selector doesn't need to be healed multiple times.

An example implementation of this is in [`selector_healing/`](../job_scraper_server/src/selector_healing/). The [coordinator](../job_scraper_server/src/selector_healing/coordinator.py#L67) orchestrates the full healing process with retry logic:

```python
async def attempt_healing(self, page: Page, failure: SelectorFailure, ...) -> HealingResult:
    # Capture page HTML
    page_html = await page.content()

    validator = SelectorValidator(page)
    previous_attempt_context: str | None = None

    # Try healing with retries
    for attempt in range(1, self.max_retry_attempts + 1):
        # Generate new selector proposal
        proposal = await self.llm_healer.heal_selector(
            failure, page_html, previous_attempt_context
        )

        # Validate the proposal
        is_valid, reason, working_selector, actual_count = await validator.validate_proposal(
            proposal, expected_count_range, required_attributes
        )

        if is_valid and working_selector:
            # Success! Store in memory and return
            result = HealingResult(
                status=HealingStatus.SUCCESS,
                original_selector=failure.selector_value,
                healed_selector=working_selector,
                attempts=attempt,
                timestamp=datetime.now(timezone.utc)
            )
            self._healed_selectors[failure.selector_name] = result
            return result

        # Validation failed - build context for retry
        previous_attempt_context = validator.build_retry_context(
            working_selector or proposal.new_selector, reason, actual_count
        )
```

The [LLM healer](../job_scraper_server/src/selector_healing/llm_healer.py#L62) uses our [OpenAI client](../job_scraper_server/src/llm_client.py#L48) to analyze HTML and generate new selectors, extracting relevant fragments to reduce token usage:

```python
async def heal_selector(self, failure: SelectorFailure, page_html: str, ...) -> HealingProposal:
    # Extract relevant HTML (reduce tokens from 50KB+ to ~8KB)
    relevant_html = self._extract_relevant_html(page_html, max_chars=8000)

    # Build prompts with failure context
    system_prompt = """You are an expert web scraping engineer.
    Analyze broken selectors and generate new, robust selectors..."""

    user_prompt = f"""A CSS selector has stopped working. Help me fix it.

    Failed Selector: {failure.selector_value}
    Reason: {failure.failure_reason}
    Expected: {failure.expected_count_range[0]} to {failure.expected_count_range[1]} elements
    Actually found: {failure.actual_count}

    Current Page HTML:
    {relevant_html}

    Analyze the HTML and generate a new CSS selector."""

    # Call LLM and parse JSON response
    response_text = await self.llm_client.generate_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        max_tokens=1000,
        temperature=0.1
    )

    return self._parse_response(response_text, failure.selector_name)
```

**Example Integration:**

The system integrates into scrapers via environment variables and graceful fallbacks:

```python
# Initialize healing coordinator if enabled
if os.getenv("ENABLE_SELECTOR_HEALING") == "true":
    healer = OpenAILLMHealer()
    self.healing_coordinator = HealingCoordinator(healer)

# During scraping, attempt healing if selector fails
side_cards = await page.query_selector_all(selector)
if self.healing_enabled and len(side_cards) == 0:
    failure = SelectorFailure(
        selector_name="GoogleJobsPageSelectors.side_cards",
        selector_value=selector,
        failure_reason="Found 0 elements, expected 3+",
        # ... more context
    )
    result = await self.healing_coordinator.attempt_healing(
        page, failure, expected_count_range=(1, 1000)
    )
    if result.status == HealingStatus.SUCCESS:
        side_cards = await page.query_selector_all(result.healed_selector)
```

**Architecture Components:**

- **`llm_healer.py`** - OpenAI API integration for generating new selectors from HTML analysis
- **`validator.py`** - Tests selectors against the page and provides failure context for retries
- **`coordinator.py`** - Orchestrates the heal → validate → retry loop
- **`types.py`** - Data structures for failures, proposals, and results

**Enabling Healing:**

```bash
export ENABLE_SELECTOR_HEALING=true
export OPENAI_API_KEY=your-key-here
export OPENAI_MODEL=gpt-4o
```

With healing disabled (the default), scrapers behave exactly as before. When enabled, they automatically attempt to repair broken selectors using LLM analysis.

**Current Limitations:**

This example implementation stores healed selectors only in memory for the current run. An actual implementation would want to:

- Persist healed selectors to a database for reuse across runs
- Track selector performance metrics over time
- Implement A/B testing for different selector strategies
- Add the XPath hash-based validation approach mentioned earlier for even more robust healing

The system demonstrates the concept of self-healing scrapers while maintaining backward compatibility and providing a foundation for more sophisticated healing strategies.

### Operational Evolution

Beyond the core AI improvements, the system needs better visibility and control:

**Enhanced Browser Management**: Multiple browser instances, automatic restarts on memory limits, and improved profile warming systems that reduce human intervention.

**Better Anti-Detection**: More sophisticated behavior simulation - mouse movements, realistic typing delays, dynamic timing patterns, and enhanced fingerprint randomization.

**Monitoring and Operations**: Real-time metrics, automatic error recovery, distributed scraping capabilities, and a web UI for configuration and monitoring.

## Getting Started

Ready to dive in? The [Job Scraper README](../job_scraper_server/README.md) provides complete setup instructions, including our automated setup script that handles everything from dependency installation to proxy configuration.

The system is designed to be approachable for learning while providing the foundation for production-scale scraping operations.
