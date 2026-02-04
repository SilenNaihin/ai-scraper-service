# Scraper Consumer

TypeScript API wrapper for the Python-based job scraper service. This module provides a simple interface to consume scraping functionality from the separate [job_scraper_server](../../../job_scraper_server).

## Quick Start

```typescript
import { scraperConsumer } from './scraper-consumer';

// Make sure the Python scraper service is running on localhost:8000
// See job_scraper_server/README.md for setup instructions

const scrapeConfig = {
  searching_for: 'React developer',
  posted_within: '1-week',
  location: 'remote',
};

const response = await scraperConsumer.findJobs(scrapeConfig);
console.log(`Found ${response.results.length} jobs`);

// Scrape a single page for content
const pageResponse = await scraperConsumer.scrapeSinglePage('https://example.com/about');
console.log(pageResponse.results[0].markdown_content);
```

## Setup

### Environment Variable

The scraper consumer requires the `CONTENT_SCRAPER_ROOT` environment variable to be set:

```bash
CONTENT_SCRAPER_ROOT=http://localhost:8000
```

Add this to your `.env` file or set it in your environment before running.

### Python Scraper Service

The scraper server must be running for this module to work. See the [job_scraper_server README](../../../job_scraper_server/README.md) for complete setup instructions.

## Available Methods

### `findJobs(config)`

Search for job listings using the Google Jobs scraper.

```typescript
const response = await scraperConsumer.findJobs({
  searching_for: 'software developer',    // Required: job title/role
  posted_within: '1-week',                // Required: "1-day" | "3-days" | "1-week" | "1-month"
  location: 'Texas',                      // Optional: location or "remote"
  commitment: ['full-time', 'contract'],  // Optional: employment types
  distance_from_location: '25 miles',     // Optional: distance radius
  industry: 'tech startup',               // Optional: industry filter
});
```

### `scrapeSinglePage(url)`

Scrape a single page for its content and links. Used by the [ai-web-crawler](../../submodules/ai-web-crawler/README.md) module.

```typescript
const response = await scraperConsumer.scrapeSinglePage('https://example.com');

// Response includes:
// - url: The scraped URL
// - title: Page title
// - html_content: Raw HTML
// - markdown_content: Converted markdown
// - links: Array of links found on the page
```
