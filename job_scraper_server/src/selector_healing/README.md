# Selector Healing System

An LLM-powered system for automatically repairing broken CSS selectors when page structures change.

## Overview

Web scrapers break when sites update their HTML structure. This healing system uses LLMs to:

1. **Detect** when selectors fail to find expected elements
2. **Analyze** the page HTML to understand what changed
3. **Generate** new selectors that work with the updated structure
4. **Validate** the new selectors before using them
5. **Retry** with failure context if validation fails

## Architecture

```
selector_healing/
├── types.py          # Data structures (SelectorFailure, HealingResult, etc.)
├── llm_healer.py     # LLM integration (OpenAI + Mock)
├── validator.py      # Selector validation with retry context
└── coordinator.py    # Orchestrates heal → validate → retry loop
```

## Usage

### Enable Healing

Set environment variables:

```bash
export ENABLE_SELECTOR_HEALING=true
export OPENAI_API_KEY=your-key-here
export OPENAI_MODEL=gpt-4o  # Optional, defaults to gpt-4o
```

### Integrate with Scrapers

```python
from selector_healing import HealingCoordinator, SelectorFailure, HealingStatus
from selector_healing.llm_healer import OpenAILLMHealer

# Initialize in your scraper
healer = OpenAILLMHealer()
coordinator = HealingCoordinator(healer, max_retry_attempts=3)

# When a selector fails
selector = "div.jobs a[href]"
elements = await page.query_selector_all(selector)

if len(elements) == 0:
    failure = SelectorFailure(
        selector_name="JobListings.cards",
        selector_value=selector,
        failure_reason="Found 0 elements, expected 10+",
        page_url=page.url,
        expected_count_range=(10, 100),
        actual_count=0,
        timestamp=datetime.now(timezone.utc)
    )

    result = await coordinator.attempt_healing(
        page,
        failure,
        expected_count_range=(10, 100),
        required_attributes=["href"]
    )

    if result.status == HealingStatus.SUCCESS:
        elements = await page.query_selector_all(result.healed_selector)
```

## Testing

Run the test suite:

```bash
# Unit tests (isolated components)
uv run python tests/test_selector_healing.py

# Integration tests (with Google Jobs scraper)
uv run python tests/test_healing_integration.py
```

## How It Works

### 1. Failure Detection

Captures rich context about what went wrong:

- Selector that failed
- Expected vs actual element counts
- Page URL and timestamp
- Failure reason

### 2. LLM Analysis

Sends page HTML + failure context to LLM:

- Extracts relevant HTML fragments (reduces tokens)
- Provides system prompt with selector best practices
- Includes previous attempt context for retries

### 3. Validation

Tests generated selectors:

- Verifies element count in expected range
- Checks for required attributes
- Returns detailed failure context if invalid

### 4. Retry Logic

If validation fails:

- Builds failure context explaining what went wrong
- Sends back to LLM for another attempt
- Maximum 3 attempts before giving up

### 5. In-Memory Storage

Successful healings stored for current run:

- Prevents re-healing the same selector
- Provides healing statistics
- TODO: Persist to database in production

## Example Healing Flow

```
1. Selector "infinity-scrolling a[href]" finds 0 elements
   ↓
2. LLM analyzes HTML, sees page now uses "div.job-card"
   ↓
3. Generates: "div.job-card a[href]"
   ↓
4. Validates: Finds 3 elements ✓
   ↓
5. Success! Uses new selector
```

## Production Considerations

This implementation is designed for demonstration. For production:

### Database Persistence

Store healed selectors for reuse:

```python
# TODO: Replace in-memory dict with DB
db.save_healed_selector(
    selector_name=failure.selector_name,
    healed_selector=result.healed_selector,
    success_count=1,
    created_at=datetime.now()
)
```

### Performance Tracking

Monitor selector health:

- Success/failure rates
- Healing attempt counts
- Response times
- Cost per healing (LLM tokens)

### A/B Testing

Test multiple selectors:

```python
# TODO: Implement selector A/B testing
if should_ab_test():
    for selector in alternative_selectors:
        track_performance(selector, success_rate)
```

### XPath + Hash Validation

More robust than CSS selectors:

```python
# TODO: Implement XPath with structure hashing
# See job-scraper.md line 222 for conceptual approach
xpath = build_xpath_with_parent_hash(element)
if page_hash_matches(xpath.parent_hash):
    return xpath.selector  # Structure unchanged
else:
    return heal_xpath(xpath)  # Attempt healing
```

## Limitations

**Current:**

- In-memory only (lost between runs)
- Text-based HTML analysis (no vision models)
- No performance tracking
- Manual integration required per scraper

**Future Improvements:**

- Database persistence
- Vision model integration for visual element identification
- Automatic selector performance monitoring
- Self-healing hooks at framework level
- Cost optimization (caching, cheaper models for simple cases)

## Environment Variables

```bash
# Required
ENABLE_SELECTOR_HEALING=true
OPENAI_API_KEY=sk-...

# Optional
OPENAI_MODEL=gpt-4o                    # Default: gpt-4o
AZURE_OPENAI_ENDPOINT=https://...      # For Azure OpenAI
```

## API Reference

### HealingCoordinator

```python
coordinator = HealingCoordinator(
    llm_healer: LLMHealer,
    max_retry_attempts: int = 3,
    enable_healing: bool = True
)

result = await coordinator.attempt_healing(
    page: Page,
    failure: SelectorFailure,
    expected_count_range: tuple[int, int] | None = None,
    required_attributes: list[str] | None = None
) -> HealingResult
```

### SelectorFailure

```python
failure = SelectorFailure(
    selector_name: str,           # e.g., "GoogleJobsPageSelectors.side_cards"
    selector_value: str,          # The actual CSS selector
    failure_reason: str,          # Human-readable failure description
    page_url: str,               # Where it failed
    expected_count_range: tuple[int, int] | None,
    actual_count: int,
    timestamp: datetime
)
```

### HealingResult

```python
class HealingStatus(Enum):
    SUCCESS = "success"
    FAILED = "failed"
    VALIDATION_FAILED = "validation_failed"
    DISABLED = "disabled"

result = HealingResult(
    status: HealingStatus,
    original_selector: str,
    healed_selector: str | None,
    failure_reason: str | None,
    attempts: int,
    timestamp: datetime
)
```
