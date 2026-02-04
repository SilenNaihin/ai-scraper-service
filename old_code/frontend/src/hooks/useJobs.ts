import { useQuery } from '@tanstack/react-query';
import {
  EditableFilter,
  FilterOperator,
} from '@/components/table/filters/filters-types';
import { JobApiResponse } from '@/components/table/entities/jobs';
import { useAuth } from '@/components/provider/authProvider';
import {
  filtersToURLParams,
  mergeFilters,
} from '@/utils/filters/urlFilterUtils';

/**
 * Auto-injected filters that are always applied to job searches
 */
const AUTO_INJECTED_FILTERS: EditableFilter[] = [
  { name: 'page_size', operator: 'eq', value: 20, type: 'AI' },
  { name: 'exclude_expired', operator: 'eq', value: true, type: 'AI' },
  { name: 'country_code', operator: 'eq', value: 'US', type: 'AI' },
  { name: 'include_agencies', operator: 'eq', value: false, type: 'AI' },
];

/**
 * Hook to fetch jobs with filters
 * Automatically handles loading, error states, and refetching when filters change
 */
export const useJobs = (
  userFilters: EditableFilter[] = [],
  page: number = 1
) => {
  const { getAuthContext } = useAuth();
  const authContext = getAuthContext();

  return useQuery<JobApiResponse>({
    queryKey: ['jobs', userFilters, page],
    queryFn: async () => {
      if (!authContext) {
        throw new Error('No authentication context available');
      }

      const { authToken, workspaceId } = authContext;

      // Merge auto-injected filters with user filters
      const allFilters = mergeFilters(AUTO_INJECTED_FILTERS, userFilters);

      // Add pagination filters
      const filtersWithPagination: EditableFilter[] = [
        ...allFilters.filter(
          (f) => f.name !== 'page' && f.name !== 'page_size'
        ),
        {
          name: 'page',
          operator: 'eq' as FilterOperator,
          value: page,
          type: 'criteria',
        },
        {
          name: 'page_size',
          operator: 'eq' as FilterOperator,
          value: 20,
          type: 'criteria',
        },
      ];

      const queryParams = filtersToURLParams(filtersWithPagination);

      const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
      const url = `${API_BASE_URL}/v1/w/${workspaceId}/jobs/?${queryParams.toString()}`;

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ message: 'Unknown error' }));
        throw new Error(errorData.message || `API error: ${response.status}`);
      }

      const data = await response.json();

      // Transform to match JobApiResponse format
      const jobApiResponse: JobApiResponse = {
        id: 'jobs-page',
        message: 'Jobs loaded successfully',
        user_input: 'Browse all jobs',
        filters: userFilters,
        page_size: 20,
        data: data,
        data_source: 'jobs-api',
      };

      return jobApiResponse;
    },
    enabled: !!authContext && Array.isArray(userFilters),
    staleTime: 30 * 1000, // Consider fresh for 30 seconds
    gcTime: 5 * 60 * 1000, // Keep in cache for 5 minutes
    retry: 2,
    refetchOnWindowFocus: false,
  });
};
