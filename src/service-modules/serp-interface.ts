export interface SerpResult {
  url: string;
  snippet: string | null;
}

/**
 * Abstract base class for SERP (Search Engine Results Page) API implementations.
 * Provides a common interface for different search engine APIs (Google, Bing, Brave, etc.).
 * 
 * Similar to LLMImpl, this allows the system to work with different search providers
 * while maintaining a consistent interface.
 */
export abstract class SerpImpl {
  /**
   * @throws Error if the search fails or API is unavailable
   */
  abstract search(query: string, resultLimit: number): Promise<SerpResult[]>;
}
