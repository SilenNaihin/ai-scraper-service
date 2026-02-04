import { EntityType } from './submodules/text-to-filters/define-enrichments';

/**
 * Represents the result of an enrichment operation.
 * Using an object wrapper allows us to differentiate between:
 * - null (enrichment was never attempted)
 * - { value: null } (enrichment was attempted but no information was found)
 * - { value: "data" } (enrichment was successful)
 */
export type EnrichmentResult = {
  value: string | null;
};

/**
 * Three-layered cache for enrichment results to avoid redundant work.
 * 
 * The cache has three layers of maps:
 * 1. Entity Type (e.g., "COMPANY", "JOB", "PERSON") - the "table" layer
 * 2. Entity Identifier (e.g., company domain, job ID) - the "row" layer
 * 3. Enrichment Name (e.g., "founder_info", "tech_stack") - the "column" layer
 * 
 * This structure allows efficient lookups and avoids duplicate enrichment work
 * when multiple entities share the same identifier (e.g., multiple jobs from
 * the same company).
 * 
 * Example usage:
 * ```typescript
 * const cache = new EnrichmentCache();
 * 
 * // Store a result
 * cache.setResult("COMPANY", "example.com", "founder_info", { value: "John Doe, CEO" });
 * 
 * // Retrieve a result
 * const result = cache.getResult("COMPANY", "example.com", "founder_info");
 * if (result !== null) {
 *   console.log("Cached value:", result.value);
 * }
 * ```
 */
export class EnrichmentCache {
  private cache: Map<EntityType, Map<string, Map<string, EnrichmentResult>>>;

  constructor() {
    this.cache = new Map();
  }

  /**
   * Retrieves an enrichment result from the cache.
   * 
   * @param entityType - The type of entity
   * @param entityIdentifier - The unique identifier for the entity (e.g., domain name)
   * @param enrichmentName - The name of the enrichment (e.g., "founder_info")
   * @returns The cached enrichment result, or null if not found in cache
   */
  getResult(
    entityType: EntityType,
    entityIdentifier: string,
    enrichmentName: string
  ): EnrichmentResult | null {
    const typeMap = this.cache.get(entityType);
    if (!typeMap) {
      return null;
    }

    const identifierMap = typeMap.get(entityIdentifier);
    if (!identifierMap) {
      return null;
    }

    const result = identifierMap.get(enrichmentName);
    return result !== undefined ? result : null;
  }

  /**
   * Stores an enrichment result in the cache.
   * Creates intermediate map layers as needed.
   * 
   * @param entityType - The type of entity
   * @param entityIdentifier - The unique identifier for the entity (e.g., domain name)
   * @param enrichmentName - The name of the enrichment (e.g., "founder_info")
   * @param result - The enrichment result to store
   */
  setResult(
    entityType: EntityType,
    entityIdentifier: string,
    enrichmentName: string,
    result: EnrichmentResult
  ): void {
    // Get or create the type map (layer 1)
    let typeMap = this.cache.get(entityType);
    if (!typeMap) {
      typeMap = new Map();
      this.cache.set(entityType, typeMap);
    }

    // Get or create the identifier map (layer 2)
    let identifierMap = typeMap.get(entityIdentifier);
    if (!identifierMap) {
      identifierMap = new Map();
      typeMap.set(entityIdentifier, identifierMap);
    }

    // Store the result (layer 3)
    identifierMap.set(enrichmentName, result);
  }

  /**
   * Gets the total number of cached enrichment results across all layers.
   * Useful for debugging and monitoring cache effectiveness.
   */
  size(): number {
    let count = 0;
    for (const typeMap of this.cache.values()) {
      for (const identifierMap of typeMap.values()) {
        count += identifierMap.size;
      }
    }
    return count;
  }
}
