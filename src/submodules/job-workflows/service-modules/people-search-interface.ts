import { Result } from '../../../common/Result';
import { SimpleApiResponse } from '../../../common/SimpleApiResponse';
import { z } from 'zod';

/**
 * Represents the selection status of a contact after analysis and filtering.
 * - 'selected': Contact meets all criteria and was chosen for final results
 * - 'relevant_but_not_selected': Contact is relevant but wasn't selected (e.g., due to distribution limits)
 * - 'not_worth_contacting': Contact doesn't meet minimum criteria
 */
export type SelectionStatus = 'selected' | 'relevant_but_not_selected' | 'not_worth_contacting';

/**
 * ContactPerson represents a processed and validated contact ready for use.
 * This is the standardized format used across different systems.
 */
export type ProcessedContact = {
  // Identifiers
  id: string;
  
  // Basic info
  first_name: string;
  last_name: string;
  full_name: string;
  
  // Contact info
  linkedin_url?: string;
  email?: string;
  phone?: string;
  
  // Professional info
  title?: string;
  headline?: string;
  seniority?: string;
  company_name?: string;
  company_linkedin_url?: string;
  
  // Location
  country?: string;
  state?: string;
  city?: string;
  
  // Media
  profile_pic_url?: string;
  
  /**
   * This is a special field we use to mark contacts as "accurate matches" for our advanced set of criteria.
   * This is generally applied AFTER the initial search - using a stricter/more advanced evaluation.
   * 
   * For example, we might use an LLM to determine whether a contact is likely to be a talent manager for a specific job
   * category in a company based on their information.
   */
  isGoodMatchForCriteria?: boolean;

  // AI Analysis - we use this to determine `isGoodMatchForCriteria`
  confidence_score?: string;
  role_classification?: string;
};

/**
 * 
 * Ensures contacts have:
 * - Complete name information (first_name and full_name)
 * - AI analysis data (role_classification and confidence_score)
 * - Valid name construction
 * 
 * @param person - The contact to validate
 * @returns true if the contact passes all validation checks
 */
export function isValidProcessedContact(contact: ProcessedContact): boolean {
  function isNonEmpty(string: string | null): boolean {
    if (!string) {
      return false;
    }
    return string.trim().length > 0;
  }

  const hasSomeValidName: boolean = [
    contact.first_name,
    contact.last_name,
    contact.full_name
  ].some(isNonEmpty)
  const hasRoleClassification: boolean = isNonEmpty(contact.role_classification || null);
  const hasConfidenceScore: boolean = isNonEmpty(contact.confidence_score || null);

  return (
    hasSomeValidName &&
    hasRoleClassification &&
    hasConfidenceScore
  );
}

/**
 * Result of a people search operation containing validated contacts.
 */
export interface ProcessedPeopleSearchResult {
  contacts: ProcessedContact[];
}

// ============================================================================
// General Search Types (provider-agnostic)
// ============================================================================

export const JobPostingSchema = z.object({
  title: z.string(),
  location: z.string().optional(),
  description: z.string(),
  // company_size: z.string(),
  company_domain: z.string(),
});

export type JobPosting = z.infer<typeof JobPostingSchema>;

export const SimpleJobPostingSchema = z.object({
  title: z.string(),
  location: z.string().optional(),
  description: z.string(),
  company_domain: z.string(),
});

export const GeneralSearchResultConfigSchema = z.object({
  relevance_threshold: z.number().default(75),
  max_results_per_page: z.number().default(50),
  page: z.number().default(1),
});

export interface GeneralSearchResultConfig {
  relevance_threshold: number;
  max_results_per_page: number;
  page: number;
}

export const SmartSearchRequestSchema = z.object({
  job_posting: SimpleJobPostingSchema,
  search_config: GeneralSearchResultConfigSchema,
  metadata: z.record(z.any()).optional().default({}),
});

export type SmartSearchRequest = z.infer<typeof SmartSearchRequestSchema>;

// ============================================================================
// People Search Interface
// ============================================================================

/**
 * Abstract base class for people search service implementations.
 * Provides a common interface for different people search providers (Apollo, LinkedIn, etc.).
 * 
 * Similar to LLMImpl and SerpImpl, this allows the system to work with different search
 * providers while maintaining a consistent interface.
 */
export abstract class PeopleSearchImpl {
  /**
   * Searches for people matching the provided search request.
   * 
   * @param searchRequest - The search configuration including job posting and search config
   * @returns Result containing processed contacts or error details
   * @throws Error if the search fails or API is unavailable
   */
  abstract searchForPeople(
    searchRequest: SmartSearchRequest
  ): Promise<Result<ProcessedPeopleSearchResult, SimpleApiResponse>>;
}
