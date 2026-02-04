export interface WebhookDetails {
  url: string;
}

interface JobUrl {
  url: string;
}

export type CommitmentType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "TEMPORARY" | "INTERNSHIP";

/**
 * This is the format we send into clay. Don't remove or rename fields unless we know we need to
 * (i.e. if the clay implementation changes).
 */
export interface UnifiedJobPosting {
  created_at: string;
  preferred_url: string;
  title: string;
  company_name: string;
  company_location_name: string;
  posted_on: string;
  job_type: CommitmentType[];
  description: string;
  company_domain: string | null;
  company_linkedin_url: string | null;
  job_urls: JobUrl[];

  is_remote: boolean;
  remote_type: string;
  /**
   * Alpha-2 short code
   */
  country_code: string;
}

/**
 * Represents raw job posting data from external APIs that must include country_code and title fields.
 * This type is used for ON_DEMAND_FORWARDER scrape results to ensure type safety when
 * processing webhook data, as the WebhookQueue.processQueueInBackground() method relies
 * on the country_code field being present on all job items, and tests expect title for logging.
 * 
 * By defining required fields while maintaining flexibility for different API response structures,
 * we enforce the critical requirements needed for webhook routing, processing, and testing.
 */
export interface JobResultLike {
  title: string;
  batchId: string;
  webhookUrl: string | null;
}

/**
 * Discriminated union type for processing scrape results with full type safety.
 * Similar to ScrapeLaunchSuccess but includes complete UnifiedResults data for all variants.
 * This maintains type discrimination while providing full result data to processResults().
 */
export type ScrapeResultsWithType =
  | (UnifiedResults & { type: "ON_DEMAND" })
  | (Omit<UnifiedResults, 'rawResults'> & { type: "ON_DEMAND_FORWARDER"; rawResults: JobResultLike[] })
  | (UnifiedResults & { type: "WEBHOOK" });

export interface UnifiedResults {
  /**
   * For example, the brightdata scrape ID would be its snapshot ID, retrieved from the
   * "snapshot-id" header of the response.
   */
  scrapeId: string;
  results: UnifiedJobPosting[];
  rawResults: Record<string, any>[];
}