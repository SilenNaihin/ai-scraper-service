// import { useQuery } from '@tanstack/react-query';
import { FilterFieldConfig } from '@/components/table/filters/filters-types';
import { getFilterOperations } from '@/lib/schema-client';
// import { useAuth } from '@/components/provider/authProvider';

/**
 * Hook to fetch and cache filter schema from backend
 * Automatically handles loading, error states, and caching
 */
export const useFilterSchema = () => {
  // const { getAuthContext } = useAuth();
  // const authContext = getAuthContext();
  // return useQuery<Record<string, FilterFieldConfig>>({
  // queryKey: ['filterSchema'],
  // queryFn: async () => {
  // if (!authContext) {
  //   throw new Error('No authentication context available');
  // }
  // return await getFilterOperations();
  // },
  // enabled: !!authContext,
  //   staleTime: 10 * 60 * 1000, // Cache for 10 minutes
  //   gcTime: 30 * 60 * 1000, // Keep in cache for 30 minutes
  //   retry: 2,
  //   refetchOnWindowFocus: false, // Schema doesn't change often
  // });
};
