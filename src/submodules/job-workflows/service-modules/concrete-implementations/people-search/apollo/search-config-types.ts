import { z } from 'zod';
import { JobPostingSchema, GeneralSearchResultConfigSchema } from '../../../people-search-interface';

export const ApolloSearchConfigSchema = z.object({
  person_titles: z.array(z.string()),
  person_seniorities: z.array(z.string()),
  locations: z.object({
    person_locations: z.array(z.string()).optional().default([]),
    organization_locations: z.array(z.string()).optional().default([]),
  }),
  company_sizes: z.array(z.string()).optional().default([]),
});

export const FullApolloSearchRequestSchema = z.object({
  job_posting: JobPostingSchema,

  /**
   * Actual search parameters used to query the Apollo API.
   */
  apollo_search: ApolloSearchConfigSchema,

  /**
   * Configures things like page number, max results per page,
   * relevance threshold, etc.
   */
  search_config: GeneralSearchResultConfigSchema,
  metadata: z.record(z.any()).optional().default({}),
});

// Type inference from schemas
export type ApolloSearchConfig = z.infer<typeof ApolloSearchConfigSchema>;
export type FullApolloSearchRequest = z.infer<typeof FullApolloSearchRequestSchema>;

