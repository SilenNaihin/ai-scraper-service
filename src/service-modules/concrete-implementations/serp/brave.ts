import { SerpImpl, SerpResult } from '../../serp-interface';
import { AtomicRateLimiter } from '../../../common/AtomicRateLimiter';

/**
 * Response structure from Brave Search API
 * Documentation: https://brave.com/search/api/
 */

/**
 * Query metadata and information gathered around the requested query
 */
interface BraveQuery {
  original: string; // Required - the original query that was requested
  show_strict_warning?: boolean;
  altered?: string; // The altered query for which the search was performed
  safesearch?: boolean;
  is_navigational?: boolean;
  is_geolocal?: boolean;
  local_decision?: string;
  local_locations_idx?: number;
  is_trending?: boolean;
  is_news_breaking?: boolean;
  ask_for_location?: boolean;
  spellcheck_off?: boolean;
  country?: string;
  bad_results?: boolean;
  should_fallback?: boolean;
  postal_code?: string;
  city?: string;
  header_country?: string;
  more_results_available?: boolean;
  state?: string;
}

/**
 * Result reference in mixed response ranking
 */
interface BraveResultReference {
  type: string; // Required - the type of the result
  index?: number;
  all?: boolean;
}

/**
 * The preferred ranking order of search results
 */
interface BraveMixedResponse {
  type: "mixed"; // Required - always "mixed"
  main?: BraveResultReference[];
  top?: BraveResultReference[];
  side?: BraveResultReference[];
}

/**
 * A profile of an entity
 */
interface BraveProfile {
  name: string; // Required - the name of the profile
  long_name: string; // Required - the long name of the profile
  url?: string; // The original URL where the profile is available
  img?: string; // The served image URL representing the profile
}

/**
 * Aggregated information about a URL - useful for extracting domain, favicon, etc.
 */
interface BraveMetaUrl {
  scheme: string; // Required - protocol scheme (e.g., "https")
  netloc: string; // Required - network location (e.g., "mediabistro.com")
  hostname?: string; // The lowercased domain name (e.g., "www.mediabistro.com")
  favicon: string; // Required - URL to favicon
  path: string; // Required - hierarchical path useful as display string (e.g., "› about")
}

/**
 * Picture thumbnail details
 */
interface BraveThumbnail {
  src: string; // Required - the served URL of the picture thumbnail
  original?: string; // The original URL of the image
  logo?: boolean; // Whether this is a logo image
}

/**
 * Button result in deep results
 */
interface BraveButtonResult {
  type: "button_result"; // Required - always "button_result"
  title: string; // Required
  url: string; // Required
}

/**
 * Aggregated deep results from news, social, videos and images
 */
interface BraveDeepResult {
  buttons?: BraveButtonResult[];
  news?: Array<any>; // Can be expanded if needed
  videos?: Array<any>; // Can be expanded if needed
  images?: Array<any>; // Can be expanded if needed
}

/**
 * Simplified cluster result - related results grouped with a main result
 * Useful for finding additional company pages (e.g., About, Jobs, etc.)
 */
interface BraveClusterResult {
  title: string; // Required
  url: string; // Required
  is_source_local: boolean; // Required
  is_source_both: boolean; // Required
  description?: string;
  family_friendly: boolean; // Required
}

/**
 * A model representing a web search result
 */
interface BraveSearchResult {
  // Base Result fields - required
  title: string;
  url: string;
  is_source_local: boolean;
  is_source_both: boolean;
  family_friendly: boolean;
  
  // SearchResult fields - required
  type: string; // e.g., "search_result"
  subtype: string; // e.g., "generic", "faq"
  is_live: boolean;
  language: string;
  
  // Optional fields
  description?: string;
  page_age?: string; // ISO 8601 date string
  page_fetched?: string; // Date representing when the page was last fetched
  profile?: BraveProfile;
  meta_url?: BraveMetaUrl;
  thumbnail?: BraveThumbnail;
  age?: string; // Human-readable age like "July 14, 2025"
  cluster_type?: string; // Type of cluster, e.g., "generic"
  cluster?: BraveClusterResult[]; // Related results grouped with this main result
  extra_snippets?: string[]; // Additional text snippets extracted from the page
  deep_results?: BraveDeepResult;
  
  // Specialized optional fields for specific result types
  schemas?: Array<any>; // Structured data extracted from the page
  location?: any; // Location details if query relates to a restaurant
  video?: any; // Video associated with the result
  movie?: any; // Movie associated with the result
  faq?: any; // FAQ associated with the result
  qa?: any; // Q&A information
  book?: any; // Book information
  rating?: any; // Rating found for the page
  article?: any; // Article found
  product?: any; // Product information
  product_cluster?: Array<any>; // List of products
  creative_work?: any; // Creative work information
  music_recording?: any; // Music recording information
  review?: any; // Review information
  software?: any; // Software product information
  recipe?: any; // Recipe information
  organization?: any; // Organization information
  content_type?: string; // Content type associated with the page
}

/**
 * Top level response model for successful Web Search API requests
 */
interface BraveSearchResponse {
  type: "search"; // Required - always "search"
  query?: BraveQuery;
  mixed?: BraveMixedResponse;
  web?: {
    type: "search"; // Required - always "search"
    results?: BraveSearchResult[];
    family_friendly: boolean; // Required
  };
}

function buildSnippetFromResult(result: BraveSearchResult): string | null {
  const snippets: string[] = [];
  
  if (result.description) {
    snippets.push(result.description);
  }
  
  if (result.extra_snippets) {
    // Filter out any empty strings from extra_snippets
    const validExtraSnippets = result.extra_snippets.filter(s => s && s.trim().length > 0);
    snippets.push(...validExtraSnippets);
  }
  
  if (snippets.length === 0) {
    return null;
  }
  
  // Snippets are just a block of text. This makes them more readable to an LLM.
  return snippets.join("\n- ");
}

function loadMaxSerpRequestsPerSecond(): number {
  const maxRequestsPerSecondEnv = process.env.SERP_API_MAX_REQUESTS_PER_SECOND;
  if (!maxRequestsPerSecondEnv) {
    throw new Error(
      'SERP_API_MAX_REQUESTS_PER_SECOND environment variable is required'
    );
  }

  const maxRequestsPerSecond = Number.parseInt(maxRequestsPerSecondEnv, 10);
  if (!Number.isInteger(maxRequestsPerSecond) || maxRequestsPerSecond <= 0) {
    throw new Error(
      `SERP_API_MAX_REQUESTS_PER_SECOND must be a positive integer. Received: ${maxRequestsPerSecondEnv}`
    );
  }

  return maxRequestsPerSecond;
}

/**
 * Brave Search API implementation of SerpImpl.
 * Uses Brave's Web Search API to perform searches and return results.
 * 
 * Requires BRAVE_SEARCH_API_KEY environment variable to be set.
 */
export class BraveSerpImpl extends SerpImpl {
  private apiKey: string;
  private readonly baseUrl = 'https://api.search.brave.com/res/v1/web/search';
  private readonly rateLimiter: AtomicRateLimiter;
  private readonly maxRateLimitRetries = 3;

  constructor() {
    super();
    const apiKey = process.env.BRAVE_SEARCH_API_KEY;
    if (!apiKey) {
      throw new Error('BRAVE_SEARCH_API_KEY environment variable is required');
    }
    this.apiKey = apiKey;

    // There should effectively only be one limiter per API key. If multiple instances share a key,
    // each instance will create its own limiter which could exceed the per-key quota.
    this.rateLimiter = new AtomicRateLimiter(loadMaxSerpRequestsPerSecond());
  }

  /**
   * Performs a web search using the Brave Search API.
   * 
   * @param query - The search query string
   * @param resultLimit - Maximum number of results to return (capped by API limits)
   * @returns Promise resolving to an array of search results with URLs and snippets
   * @throws Error if the API request fails or returns an error
   */
  async search(query: string, resultLimit: number): Promise<SerpResult[]> {
    if (!query || query.trim().length === 0) {
      throw new Error('Search query cannot be empty');
    }

    if (resultLimit <= 0) {
      throw new Error('Result limit must be greater than 0');
    }

    let lastRateLimitError: string | null = null;

    for (let attempt = 0; attempt < this.maxRateLimitRetries; attempt++) {
      await this.rateLimiter.waitUntilRequestAvailable();

      try {
        // Brave API uses 'count' parameter for number of results
        const url = new URL(this.baseUrl);
        url.searchParams.set('q', query);
        url.searchParams.set(
          'count',
          Math.min(resultLimit, 20).toString()
        ); // Brave API max is typically 20

        const response = await fetch(url.toString(), {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
            'Accept-Encoding': 'gzip',
            'X-Subscription-Token': this.apiKey,
          },
        });

        if (response.status === 429) {
          const errorText = await response.text();
          lastRateLimitError = errorText;
          const waitMs = this.computeRateLimitRetryDelay(
            response.headers.get('X-RateLimit-Reset')
          );

          if (attempt === this.maxRateLimitRetries - 1) {
            break;
          }

          await this.sleep(waitMs);
          continue;
        }

        if (!response.ok) {
          const errorText = await response.text();

          throw new Error(
            `Brave Search API returned status ${response.status}: ${errorText}`
          );
        }

        const data: BraveSearchResponse = await response.json();
        const webResults: BraveSearchResult[] = data.web?.results || [];
        
        return webResults
          .slice(0, resultLimit)
          .map((result) => ({
            url: result.url,
            snippet: buildSnippetFromResult(result),
          }));
      } catch (error) {
        const message: string = error instanceof Error
          ? error.message
          : 'Unknown error occurred';
        throw new Error(`Brave Search API error: ${message}`);
      }
    }

    throw new Error(
      `Brave Search API rate limit persisted after ${this.maxRateLimitRetries} attempts: ${lastRateLimitError ?? 'No error payload'}`
    );
  }

  private computeRateLimitRetryDelay(resetHeader: string | null): number {
    if (!resetHeader) {
      return this.rateLimiter.minIntervalMs;
    }

    // https://api-dashboard.search.brave.com/app/documentation/web-search/response-headers
    const [firstWindow] = resetHeader.split(',');
    const resetSeconds = Number.parseInt(firstWindow.trim(), 10);

    if (!Number.isFinite(resetSeconds) || resetSeconds <= 0) {
      return this.rateLimiter.minIntervalMs;
    }

    return resetSeconds * 1000;
  }

  private sleep(durationMs: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, durationMs));
  }
}
