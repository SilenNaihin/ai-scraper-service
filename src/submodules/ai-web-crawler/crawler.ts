import { LLMImpl } from '../../service-modules/llm-interface';
import { z } from 'zod';
import { evaluateIfInfoIsSufficient, SufficiencyLevel } from './src/evaluator';
import { pickLinks } from './src/pick-link';
import { SerpImpl, SerpResult } from '../../service-modules/serp-interface';
import { Result, success, failure } from '../../common/Result';
import { GeneralErrorValue } from '../../common/GeneralErrorValue';
import { ALL_BLACKLISTED_DOMAINS } from './src/blacklist';
import {
  scraperConsumer,
  ScraperSuccessResponse,
  CrawlerLink,
  ContentScraperResult,
} from '../../common/scraper-consumer/scraper-consumer';
// import { DebugFileWriter } from '../../common/DebugFileWriter';

/**
 * Discriminated union specifying how the crawler should start.
 * Either with a known list of URLs or by searching via SERP API.
 */
export type CrawlStartingPoint =
  | { type: 'given-urls'; urls: string[] }
  | { type: 'serp-find-urls'; query: string; resultLimit: number };

const MAX_ITERATIONS = 3;

/**
 * Scrape a single page using the general content scraper.
 */
async function scrapeSinglePage(
  url: string
): Promise<ScraperSuccessResponse<ContentScraperResult>> {
  return scraperConsumer.scrapeSinglePage(url);
}

async function scrapeMultiplePageContents(
  urls: string[]
): Promise<ContentScraperResult[]> {
  return Promise.all(urls.map((url) => scrapeSinglePage(url))).then(
    (rawResults) => rawResults.flatMap(({ results }) => results)
  );
}

function extractNormalizedLink(href: string): URL {
  const url = new URL(href);
  url.protocol = 'https';
  url.hash = '';

  const urlString = url.toString();
  if (urlString.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1);
  }

  return url;
}

function isBlacklisted(url: URL): boolean {
  const hostname = url.hostname;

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

export interface ProcessedCrawlResult {
  url: string;
  condensedPoints: string;
}

/**
 * Returns the list of URLs that haven't been processed yet. This is generally called using the
 * most recent crawl results only to help move the scrapes along.
 */
function calculateCrawlCandidateLinks(
  processedResults: ProcessedCrawlResult[],
  previousCrawlResults: ContentScraperResult[]
): CrawlerLink[] {
  const checkedUrls: Set<string> = new Set(
    processedResults.map((result) =>
      extractNormalizedLink(result.url).toString()
    )
  );
  const results: CrawlerLink[] = [];

  for (const link of previousCrawlResults.flatMap(({ links }) => links)) {
    const normalizedUrl: URL = extractNormalizedLink(link.href);
    const normalizedHref: string = normalizedUrl.toString();

    if (checkedUrls.has(normalizedHref)) {
      continue;
    }

    checkedUrls.add(normalizedHref);

    if (!isBlacklisted(normalizedUrl)) {
      results.push(link);
    }
  }

  return results;
}

/**
 * Generates a user prompt for search query generation from a template.
 *
 * @param serpQueryTemplate - Template with placeholders like {companyName}, {entityName}
 * @param entityContext - String containing entity information to use for filling template
 * @returns The formatted user prompt string
 */
function makeSearchQueryGenerationUserPrompt(
  serpQueryTemplate: string,
  entityContext: string
): string {
  return `
# INSTRUCTIONS

Given a search query template with placeholders and detailed entity information, generate a specific,
effective search query that will return highly relevant results from search engines.

The template contains placeholders like {companyName}, {companyDomain}, {personName}, etc. that should
be replaced with actual values from the entity information provided. Replace placeholders with actual
values, keep the query concise (typically 5-10 words), and make it specific enough to avoid irrelevant
results. Consider adding clarifying terms if entity names are generic, but do NOT add quotes unless
necessary. The output must be ONLY the search query string, nothing else.

# EXAMPLE INPUT 1

Template: "{companyName} founders CEO executive team contact"

Entity Information:
"""
- Name: Acme Corp
- Website: acme.com
- Description: Cloud-based project management software for enterprises
- Industry: SaaS
- Location: San Francisco, CA
"""

# EXAMPLE OUTPUT 1

Acme Corp founders CEO executive team contact information

# EXAMPLE INPUT 2

Template: "{companyName} technology stack engineering blog"

Entity Information:
"""
- Name: TechFlow
- Website: techflow.io
- Description: Open-source data pipeline orchestration platform
- Industry: Developer Tools
- Location: Remote-first company
"""

# EXAMPLE OUTPUT 2

TechFlow technology stack engineering blog tools

# REAL INPUT

Template: "${serpQueryTemplate}"

Entity Information:
"""
${entityContext}
"""

# REAL OUTPUT
`;
}

/**
 * Generates a specific search query from a template using entity context.
 * This is part of the per-entity planning phase.
 *
 * @param llmImpl - LLM implementation to use for query generation
 * @param serpQueryTemplate - Template with placeholders like {companyName}, {entityName}
 * @param entityContext - String containing entity information to use for filling template
 * @returns Promise resolving to the generated search query string
 */
export async function generateSearchQueryFromTemplate(
  llmImpl: LLMImpl,
  serpQueryTemplate: string,
  entityContext: string
): Promise<string> {
  const generatedQuery = await llmImpl.doOneShotCompletion(
    null,
    makeSearchQueryGenerationUserPrompt(serpQueryTemplate, entityContext)
  );
  return generatedQuery.trim();
}

/**
 * Fetches initial URLs from a SERP API and converts them to CrawlerLinks.
 *
 * @param serpImpl - SERP implementation to use for search
 * @param query - The search query string
 * @param resultLimit - Maximum number of results to retrieve
 * @returns Promise resolving to CrawlerLinks with snippets for context
 */
async function fetchInitialUrlsFromSerp(
  serpImpl: SerpImpl,
  query: string,
  resultLimit: number
): Promise<CrawlerLink[]> {
  console.log(`  🔎 Searching SERP for: "${query}"`);

  const serpResults: SerpResult[] = await serpImpl.search(query, resultLimit);
  console.log(`  📊 SERP returned ${serpResults.length} result(s)`);

  // Convert SERP results to CrawlerLink array
  const links: CrawlerLink[] = serpResults.map((result) => ({
    href: result.url,
    text: null, // SERP results don't have link text
    display_type: 'REGULAR_LINK',
    snippet: result.snippet,
  }));

  return links;
}

async function determineStartingUrls(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  lookingFor: string,
  startingPoint: CrawlStartingPoint
): Promise<string[]> {
  switch (startingPoint.type) {
    case 'given-urls':
      if (startingPoint.urls.length === 0) {
        throw new ReferenceError('No initial URLs provided');
      }

      return startingPoint.urls;

    case 'serp-find-urls':
      // Fetch starting point URL candidates from SERP
      const serpLinks: CrawlerLink[] = await fetchInitialUrlsFromSerp(
        serpImpl,
        startingPoint.query,
        startingPoint.resultLimit
      );

      if (serpLinks.length === 0) {
        console.warn(`⚠️  SERP returned no results`);
        return [];
      }

      // Use LLM to pick the most relevant links from SERP results
      const { next_relevant_links } = await pickLinks(
        llmImpl,
        lookingFor,
        null, // First pass, no evaluator reasoning yet
        serpLinks
      );

      if (next_relevant_links.length === 0) {
        console.warn(`⚠️  No relevant links selected from SERP results`);
        return [];
      }

      return next_relevant_links;
  }
}

function shouldContinueCrawl(
  sufficiencyLevel: SufficiencyLevel,
  currentIteration: number
): { shouldContinue: boolean; logMessage: string } {
  switch (sufficiencyLevel) {
    case 'HAS_ALL_NEEDED_INFO':
      return {
        shouldContinue: false,
        logMessage:
          '✅ Stopping crawl - we have all needed information (required and optional)',
      };

    case 'HAS_ALL_REQUIRED_BUT_INSUFFICIENT_OPTIONAL_INFO':
      if (currentIteration >= 2) {
        return {
          shouldContinue: false,
          logMessage:
            '✅ Stopping crawl - we have all required information and have completed 2 attempts to find optional information',
        };
      } else {
        return {
          shouldContinue: true,
          logMessage: `⏭️  Continuing crawl to attempt gathering optional information (iteration ${
            currentIteration + 1
          })`,
        };
      }

    case 'MISSING_REQUIRED_INFO':
      return {
        shouldContinue: true,
        logMessage: '⏭️  Continuing crawl - still missing required information',
      };
  }
}

/**
 * Main web crawling agent that retrieves information from the web.
 * Can start from either known URLs or by searching via SERP API.
 *
 * @param llmImpl - LLM implementation to use for extraction and evaluation
 * @param serpImpl - SERP implementation to use for search-based crawling
 * @param lookingFor - Description of what information to extract
 * @param startingPoint - How to start the crawl (given URLs or SERP query)
 * @param debugWriter - Optional debug file writer to capture crawl data
 * @returns Promise resolving to extracted and consolidated information
 */
export async function agenticCrawl(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  lookingFor: string,
  startingPoint: CrawlStartingPoint
  // debugWriter?: DebugFileWriter
): Promise<Result<string, GeneralErrorValue>> {
  try {
    console.log(`\n🔍 Starting crawl for: "${lookingFor}"`);
    
    // Track page numbers globally across all iterations
    // let globalPageIndex = 1;

    const initialUrls: string[] = await determineStartingUrls(
      llmImpl,
      serpImpl,
      lookingFor,
      startingPoint
    );

    if (initialUrls.length === 0) {
      return success(
        'No relevant information found - no suitable starting URLs found.'
      );
    }

    // Let's collect the scraped results separately at each step. This
    // makes it easier for us to detect which pages to scrape next.
    console.log(`\n📥 Scraping initial URLs...`);
    const currentRawResults: ContentScraperResult[][] = [
      await scrapeMultiplePageContents(initialUrls),
    ];
    console.log(`✅ Scraped ${currentRawResults[0].length} pages`);
    
    // Debug: Write raw page content for iteration 0 (initial scrape)
    // currentRawResults[0].forEach((result) => {
    //   debugWriter?.writeRawPageContent(0, globalPageIndex++, result);
    // });

    /**
     * Each entry in this list is a compacted version of the information given
     * in a webpage. An LLM extracts information based on what we provide in `lookingFor`.
     */
    const currentProcessedResults: ProcessedCrawlResult[] = [];

    if (currentRawResults.length > 0) {
      console.log(
        `\n🤖 Extracting relevant information from ${currentRawResults[0].length} pages...`
      );
      const compacted: ProcessedCrawlResult[] = await Promise.all(
        currentRawResults.flatMap((results) =>
          results.map((result) =>
            compactIntoGeneralInformationResult(llmImpl, lookingFor, result)
          )
        )
      );
      currentProcessedResults.push(...compacted);
      console.log(`✅ Extracted information from all pages`);
      
      // Debug: Write condensed page content for iteration 0
      // let pageIdx = 1;
      // compacted.forEach((result) => {
      //   debugWriter?.writeCondensedPageContent(0, pageIdx++, result);
      // });
    }

    for (let i = 0; i < MAX_ITERATIONS; i++) {
      console.log(`\n🔄 Iteration ${i + 1}/${MAX_ITERATIONS}`);
      console.log(`🧐 Evaluating if information is sufficient...`);

      const { sufficiencyLevel, reasoning: evaluatorReasoning } =
        await evaluateIfInfoIsSufficient(
          llmImpl,
          lookingFor,
          currentProcessedResults
        );

      console.log(`📊 Evaluation result: ${sufficiencyLevel}`);
      console.log(`💭 Reasoning: "${evaluatorReasoning}"`);

      const { shouldContinue, logMessage } = shouldContinueCrawl(
        sufficiencyLevel,
        i
      );
      console.log(logMessage);

      if (!shouldContinue) {
        break;
      }

      // Only pick links from the most recent run to keep context focused and manageable.
      // TODO: This works well even with smaller LLMs by avoiding context overload.
      const linkOptions: CrawlerLink[] = calculateCrawlCandidateLinks(
        currentProcessedResults,
        currentRawResults[currentRawResults.length - 1]
      );
      console.log(`🔗 Found ${linkOptions.length} potential links to explore`);

      // Pass evaluator reasoning to help guide link selection toward missing information
      console.log(`🎯 Selecting most relevant links to explore...`);
      const { next_relevant_links } = await pickLinks(
        llmImpl,
        lookingFor,
        evaluatorReasoning,
        linkOptions
      );

      console.log(`📌 Selected ${next_relevant_links.length} links to scrape`);
      if (next_relevant_links.length === 0) {
        console.log(`⚠️  No relevant links found, stopping crawl`);
        break;
      }

      console.log(
        `📥 Scraping selected links: \n\t-${next_relevant_links.join('\n\t-')}`
      );
      const nextRawResults: ContentScraperResult[] =
        await scrapeMultiplePageContents(next_relevant_links);
      console.log(`✅ Scraped ${nextRawResults.length} new pages`);
      currentRawResults.push(nextRawResults);
      
      // Debug: Write raw page content for this iteration
      // nextRawResults.forEach((result) => {
      //   debugWriter?.writeRawPageContent(i + 1, globalPageIndex++, result);
      // });

      console.log(`🤖 Extracting relevant information from new pages...`);
      const compacted: ProcessedCrawlResult[] = await Promise.all(
        nextRawResults.map((rawResult) =>
          compactIntoGeneralInformationResult(llmImpl, lookingFor, rawResult)
        )
      );
      currentProcessedResults.push(...compacted);
      console.log(`✅ Extracted information from ${compacted.length} pages`);
      
      // Debug: Write condensed page content for this iteration
      // const startIdx = globalPageIndex - nextRawResults.length;
      // compacted.forEach((result, idx) => {
      //   debugWriter?.writeCondensedPageContent(i + 1, startIdx + idx, result);
      // });
    }

    console.log(
      `\n🎯 Compiling final results from ${currentProcessedResults.length} processed pages...`
    );
    const finalResult = await compactIntoFinalResult(
      llmImpl,
      lookingFor,
      currentProcessedResults
    );
    console.log(`✅ Crawl complete!\n`);
    
    // Debug: Write final consolidated result
    // debugWriter?.writeFinalConsolidated(lookingFor, currentProcessedResults, finalResult);

    return success(finalResult);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return failure({ message: errorMessage });
  }
}

function makeInitialCompationResultUserPrompt(
  lookingFor: string,
  rawResult: ContentScraperResult
): string {
  return `
  Given the provided webpage contents and a description of what kind of information we want to extract,
  the assistant extracts all relevant information from the webpage contents and returns it in a markdown list format.
  In other words, the assistant will carefully curate the set of information the user desires, based on what they ask for.
  Each point or piece of information must be output in its own markdown bullet. ONLY extract information that is
  directly relevant to the description of what the user wants to extract. Extract excerpts verbatim.

  Here is the description of what information the user wants to extract:
  """
  ${lookingFor}
  """

  And here are the full webpage contents in markdown format:
  <page_contents>
  ${rawResult.markdown_content}
  </page_contents>

  Please continue with the extraction/curation.
  `;
}

async function compactIntoGeneralInformationResult(
  llmImpl: LLMImpl,
  lookingFor: string,
  rawResult: ContentScraperResult
): Promise<ProcessedCrawlResult> {
  const condensedPoints: string = await llmImpl.doOneShotCompletion(
    null,
    makeInitialCompationResultUserPrompt(lookingFor, rawResult)
  );

  return {
    url: rawResult.url,
    condensedPoints,
  };
}

// TODO: Specify a schema and return a matching object? Or should this just be a string
// that we format into a schema eventually?
function makeFinalCompactionUserPrompt(
  lookingFor: string,
  allProcessedResults: string[]
): string {
  return `
  Given multiple markdown bullet lists containing extracted information from different webpages,
  the assistant combines them into a single deduplicated list. The assistant identifies semantically
  duplicate points across the lists and removes redundancy while preserving the original wording verbatim.

  Here is the description of what information was extracted:
  """
  ${lookingFor}
  """

  Here are the extracted information lists from each webpage:
  <extracted_information>
  ${allProcessedResults.map((result) => result).join('\n')}
  </extracted_information>

  Please combine these into a single markdown bullet list, removing semantic duplicates while keeping
  the exact original wording. Output only the final deduplicated bullet list.
  `;
}

function compactIntoFinalResult(
  llmImpl: LLMImpl,
  lookingFor: string,
  allProcessedResults: ProcessedCrawlResult[]
): Promise<string> {
  return llmImpl.doOneShotCompletion(
    null,
    makeFinalCompactionUserPrompt(
      lookingFor,
      allProcessedResults.map((result) => result.condensedPoints)
    )
  );
}
