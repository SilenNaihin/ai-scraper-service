type CrawlerLinkDisplayType = "REGULAR_LINK" | "IMAGE_ONLY" | "UNKNOWN";

export interface CrawlerLink {
  href: string;
  text: string | null;
  display_type: CrawlerLinkDisplayType;
  
  /**
   * Optional snippet/description of the link content.
   * Not populated by the general content scraper, but useful for SERP results
   * to help the LLM understand what each link contains before crawling.
   */
  snippet?: string | null;
}

export interface ContentScraperResult {
  url: string;
  title: string | null;
  html_content: string;
  markdown_content: string | null;
  links: CrawlerLink[];
}

export interface JobScrapeConfig {
  searching_for: string;
  posted_within: "1-day" | "3-days" | "1-week" | "1-month";
  location?: string;
  commitment?: ("full-time" | "contract" | "part-time" | "internship")[];
  distance_from_location?: string;
  industry?: string;
  dry_run?: boolean;
}

export interface JobDetailsAttributes {
  job_type: string[] | null;
  posted_on: string | null;  // ISO string
}

export interface JobResult {
  listing_url: string;
  job_board_urls: string[];
  title: string;
  company_name: string;
  company_location: string | null;
  company_domain: string | null;
  attributes: JobDetailsAttributes;
  description: string | null;
}

/**
 * Generic success response from any scraper endpoint.
 */
export type ScraperSuccessResponse<ResultType> = {
  results: ResultType[];
  scrape_id: string;
  total_work_units_found: number;
  num_work_units_successfully_processed: number;
  num_work_units_skipped: number;
} & (
  | { type: "success"; skip_message: null }
  | { type: "success_skipped"; skip_message: string }
);

/**
 * Generic error response from any scraper endpoint.
 */
export interface ScraperErrorResponse {
  type: "error";
  scrape_id: string;
  message: string;
}

export type ScraperResponse<ResultType> = 
  | ScraperSuccessResponse<ResultType> 
  | ScraperErrorResponse;

/**
 * Centralized consumer of the python scraper backend.
 * Generally, I'd like to add one helper method per scraper with explicitly
 * instantiated template types.
 */
class ScraperConsumer {
  private readonly scraperRoot: string;

  constructor() {
    const scraperRoot = process.env.CONTENT_SCRAPER_ROOT;
    if (!scraperRoot) {
      throw new ReferenceError("CONTENT_SCRAPER_ROOT is not set");
    }
    this.scraperRoot = scraperRoot;
  }

  private async fireScrape<ResultType, PayloadType>(
    scraperName: string,
    payloadBody: PayloadType
  ): Promise<ScraperSuccessResponse<ResultType>> {
    const response = await fetch(`${this.scraperRoot}/scrape/${scraperName}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payloadBody),
    });

    const data: ScraperResponse<ResultType> = await response.json();

    switch (data.type) {
      case "error":
        throw new Error(`Scraping failed for ${scraperName}: ${data.message}`);

      case "success_skipped":
        console.warn(`⚠️  Scraping skipped for ${scraperName}: ${data.skip_message}`);
        return {
          ...data,
          results: [],
        };

      case "success":
        return data;
    }
  }

  async scrapeSinglePage(url: string): Promise<ScraperSuccessResponse<ContentScraperResult>> {
    return this.fireScrape<ContentScraperResult, { url: string }>("content", { url });
  }

  async findJobs(config: JobScrapeConfig): Promise<ScraperSuccessResponse<JobResult>> {
    return this.fireScrape<JobResult, JobScrapeConfig>("google_jobs", config);
  }
}

export const scraperConsumer = new ScraperConsumer();

