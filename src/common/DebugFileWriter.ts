import * as fs from 'fs';
import * as path from 'path';
import { ContentScraperResult, CrawlerLink } from './scraper-consumer/scraper-consumer';

/**
 * Represents a processed crawl result with URL and condensed bullet points.
 * This type is imported from the crawler module but defined here for reference.
 */
export interface ProcessedCrawlResult {
  url: string;
  condensedPoints: string;
}

/**
 * DebugFileWriter handles writing debug information during the company enrichment
 * and agentic crawl process. It creates a structured folder hierarchy:
 * 
 * debug/
 *   {scrapeId}/
 *     {jobIndex}_{companyName}/
 *       iteration_0_initial/
 *         page_1_raw_{urlSlug}.json
 *         page_1_condensed_{urlSlug}.json
 *       iteration_1/
 *         page_2_raw_{urlSlug}.json
 *         page_2_condensed_{urlSlug}.json
 *       final_consolidated.json
 * 
 * All file operations are wrapped in try-catch to prevent crashes if writing fails.
 */
export class DebugFileWriter {
  private readonly basePath: string;
  private readonly companyFolder: string;

  /**
   * Creates a new DebugFileWriter instance.
   * 
   * @param scrapeId - UUID identifying the entire pipeline run
   * @param jobIndex - 1-based index of the job in the results list
   * @param companyName - Name of the company (used for folder naming), nullable
   */
  constructor(
    scrapeId: string,
    jobIndex: number,
    companyName: string | null
  ) {
    const sanitizedCompanyName = companyName 
      ? this.sanitizeForFilename(companyName)
      : 'unknown_company';
    
    // Create folder structure: debug/{scrapeId}/{jobIndex}_{companyName}/
    this.basePath = path.join(process.cwd(), 'debug', scrapeId);
    this.companyFolder = path.join(this.basePath, `${jobIndex}_${sanitizedCompanyName}`);
    
    // Create the company folder immediately (recursive: true creates all parent dirs including debug/)
    try {
      fs.mkdirSync(this.companyFolder, { recursive: true });
    } catch (error) {
      console.error(`[DebugFileWriter] Failed to create folder ${this.companyFolder}:`, error);
    }
  }

  /**
   * Sanitizes a string for use in filenames by removing/replacing special characters.
   * Converts to lowercase and truncates to 50 characters.
   */
  private sanitizeForFilename(input: string): string {
    return input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')  // Replace non-alphanumeric with underscore
      .replace(/^_+|_+$/g, '')       // Remove leading/trailing underscores
      .substring(0, 50);              // Limit length
  }

  /**
   * Converts a URL to a slug suitable for filenames.
   * Example: "https://scribd.com/about" -> "scribd-com-about"
   */
  private urlToSlug(url: string): string {
    try {
      const urlObj = new URL(url);
      const domain = urlObj.hostname.replace(/\./g, '-');
      const pathname = urlObj.pathname.replace(/\//g, '-').replace(/^-|-$/g, '');
      const combined = pathname ? `${domain}-${pathname}` : domain;
      return this.sanitizeForFilename(combined);
    } catch (error) {
      // If URL parsing fails, just sanitize the whole thing
      return this.sanitizeForFilename(url);
    }
  }

  /**
   * Ensures the iteration folder exists and returns its path.
   * Iteration 0 is labeled "iteration_0_initial", others are "iteration_N".
   */
  private ensureIterationFolder(iterationNumber: number): string {
    const folderName = iterationNumber === 0 
      ? 'iteration_0_initial' 
      : `iteration_${iterationNumber}`;
    const iterationPath = path.join(this.companyFolder, folderName);
    
    try {
      fs.mkdirSync(iterationPath, { recursive: true });
    } catch (error) {
      console.error(`[DebugFileWriter] Failed to create iteration folder ${iterationPath}:`, error);
    }
    
    return iterationPath;
  }

  /**
   * Writes raw page content from the scraper to a JSON file.
   * 
   * @param iterationNumber - Which crawl iteration this page belongs to (0 for initial)
   * @param pageIndex - Sequential page number across all iterations
   * @param scraperResult - The full ContentScraperResult from the scraper
   */
  writeRawPageContent(
    iterationNumber: number,
    pageIndex: number,
    scraperResult: ContentScraperResult
  ): void {
    try {
      const iterationFolder = this.ensureIterationFolder(iterationNumber);
      const urlSlug = this.urlToSlug(scraperResult.url);
      const filename = `page_${pageIndex}_raw_${urlSlug}.json`;
      const filePath = path.join(iterationFolder, filename);

      const content = {
        pageIndex,
        iteration: iterationNumber,
        url: scraperResult.url,
        title: scraperResult.title,
        markdown_content: scraperResult.markdown_content,
        html_content: scraperResult.html_content,
        links: scraperResult.links,
        metadata: {
          markdown_length: scraperResult.markdown_content?.length || 0,
          html_length: scraperResult.html_content.length,
          links_count: scraperResult.links.length,
          timestamp: new Date().toISOString()
        }
      };

      fs.writeFileSync(filePath, JSON.stringify(content, null, 2), 'utf-8');
    } catch (error) {
      console.error(`[DebugFileWriter] Failed to write raw page content:`, error);
    }
  }

  /**
   * Writes condensed page content (after LLM extraction) to a JSON file.
   * 
   * @param iterationNumber - Which crawl iteration this page belongs to
   * @param pageIndex - Sequential page number across all iterations
   * @param processedResult - The ProcessedCrawlResult with url and condensedPoints
   */
  writeCondensedPageContent(
    iterationNumber: number,
    pageIndex: number,
    processedResult: ProcessedCrawlResult
  ): void {
    try {
      const iterationFolder = this.ensureIterationFolder(iterationNumber);
      const urlSlug = this.urlToSlug(processedResult.url);
      const filename = `page_${pageIndex}_condensed_${urlSlug}.json`;
      const filePath = path.join(iterationFolder, filename);

      const content = {
        pageIndex,
        iteration: iterationNumber,
        url: processedResult.url,
        condensedPoints: processedResult.condensedPoints,
        metadata: {
          condensed_length: processedResult.condensedPoints.length,
          timestamp: new Date().toISOString()
        }
      };

      fs.writeFileSync(filePath, JSON.stringify(content, null, 2), 'utf-8');
    } catch (error) {
      console.error(`[DebugFileWriter] Failed to write condensed page content:`, error);
    }
  }

  /**
   * Writes the final consolidated result to a JSON file at the company folder root.
   * This is the result that gets passed to the company enrichment prompt.
   * 
   * @param lookingFor - The original prompt describing what information to extract
   * @param allProcessedResults - All ProcessedCrawlResults from all iterations
   * @param finalResult - The consolidated output string from compactIntoFinalResult
   */
  writeFinalConsolidated(
    lookingFor: string,
    allProcessedResults: ProcessedCrawlResult[],
    finalResult: string
  ): void {
    try {
      const filename = 'final_consolidated.json';
      const filePath = path.join(this.companyFolder, filename);

      // Calculate total input length (all condensed points combined)
      const totalInputLength = allProcessedResults.reduce(
        (sum, result) => sum + result.condensedPoints.length,
        0
      );

      const content = {
        lookingFor,
        totalPagesProcessed: allProcessedResults.length,
        allProcessedResults,
        finalConsolidatedResult: finalResult,
        metadata: {
          total_input_length: totalInputLength,
          final_output_length: finalResult.length,
          timestamp: new Date().toISOString()
        }
      };

      fs.writeFileSync(filePath, JSON.stringify(content, null, 2), 'utf-8');
    } catch (error) {
      console.error(`[DebugFileWriter] Failed to write final consolidated result:`, error);
    }
  }
}

