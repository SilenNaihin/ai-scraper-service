'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useDebounce, useDebouncedCallback } from 'use-debounce';
import { EditableFilter } from '@/components/table/filters/filters-types';
import {
  filtersToURLParams,
  urlParamsToFilters,
  filterDebugUtils,
} from '@/utils/filters/urlFilterUtils';
import { useFilterSchema } from '@/hooks/useFilterSchema';

interface UseFiltersOptions {
  /**
   * Whether to sync filters with URL parameters
   * @default true
   */
  syncWithUrl?: boolean;

  /**
   * Debounce delay for filter changes in milliseconds
   * @default 500
   */
  filterDebounceMs?: number;

  /**
   * Debounce delay for page changes in milliseconds
   * @default 200
   */
  pageDebounceMs?: number;

  /**
   * Whether to enable pagination
   * @default true
   */
  enablePagination?: boolean;

  /**
   * Initial filters to load (for feed mode)
   */
  initialFilters?: EditableFilter[];

  /**
   * Callback for applying filter changes to backend (for feed mode)
   */
  onApplyFilters?: (filters: EditableFilter[]) => Promise<void>;
}

interface UseFiltersReturn {
  // Filter state
  filters: EditableFilter[];
  debouncedFilters: EditableFilter[];

  // Pagination state (only if enabled)
  currentPage: number;
  debouncedPage: number;

  // Schema state
  schema: any;
  isSchemaLoading: boolean;
  schemaError: any;

  // Handlers
  onFiltersChange: (filters: EditableFilter[]) => void;
  onPageChange: (page: number) => void;

  // Utilities
  resetFilters: () => void;
  resetPage: () => void;

  // Feed mode specific
  hasChanges?: boolean;
  isApplyingFilters?: boolean;
  applyFilters?: () => Promise<void>;
}

export const useFilters = (
  options: UseFiltersOptions = {}
): UseFiltersReturn => {
  const {
    syncWithUrl = true,
    filterDebounceMs = 500,
    pageDebounceMs = 200,
    enablePagination = true,
    initialFilters = [],
    onApplyFilters,
  } = options;

  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // State management
  const [filters, setFilters] = useState<EditableFilter[]>(initialFilters);
  const [currentPage, setCurrentPage] = useState(1);
  const [isApplyingFilters, setIsApplyingFilters] = useState(false);

  // Debounced values to prevent API spam
  const [debouncedFilters] = useDebounce(filters, filterDebounceMs);
  const [debouncedPage] = useDebounce(currentPage, pageDebounceMs);

  // Track if filters have changed from initial state (for feed mode)
  const hasChanges =
    !syncWithUrl && JSON.stringify(filters) !== JSON.stringify(initialFilters);

  // Schema handling
  const {
    data: schema,
    isLoading: isSchemaLoading,
    error: schemaError,
  } = useFilterSchema();

  // Initialize filters from URL when schema is available
  useEffect(() => {
    if (!syncWithUrl || !schema) return;

    const urlFilters = urlParamsToFilters(searchParams, schema);
    setFilters(urlFilters);

    // Extract page from URL if pagination is enabled
    if (enablePagination) {
      const pageParam = searchParams.get('filter[page][eq]');
      if (pageParam) {
        setCurrentPage(Number(pageParam) || 1);
      }
    }

    // Debug logging in development
    if (process.env.NODE_ENV === 'development') {
      filterDebugUtils.logFilterState(urlFilters, searchParams, schema);
    }
  }, [searchParams, schema, syncWithUrl, enablePagination]);

  // Update URL when filters change (debounced to prevent history spam)
  const updateURL = useDebouncedCallback(
    (newFilters: EditableFilter[], page: number = 1) => {
      if (!syncWithUrl) return;

      const params = filtersToURLParams(newFilters);

      // Add page parameter if pagination enabled and not page 1
      if (enablePagination && page > 1) {
        params.set('filter[page][eq]', String(page));
      }

      const newURL = params.toString()
        ? `${pathname}?${params.toString()}`
        : pathname;

      router.replace(newURL);
    },
    filterDebounceMs
  );

  // Handle filter changes
  const handleFiltersChange = (newFilters: EditableFilter[]) => {
    setFilters(newFilters);

    if (enablePagination) {
      setCurrentPage(1); // Reset to page 1 on filter change
      updateURL(newFilters, 1);
    } else {
      updateURL(newFilters);
    }
  };

  // Handle page changes
  const handlePageChange = (page: number) => {
    if (!enablePagination) return;

    setCurrentPage(page);
    updateURL(filters, page);
  };

  // Utility functions
  const resetFilters = () => {
    setFilters([]);
    if (enablePagination) {
      setCurrentPage(1);
      updateURL([], 1);
    } else {
      updateURL([]);
    }
  };

  const resetPage = () => {
    if (!enablePagination) return;

    setCurrentPage(1);
    updateURL(filters, 1);
  };

  return {
    // State
    filters,
    debouncedFilters,
    currentPage,
    debouncedPage,

    // Schema
    schema,
    isSchemaLoading,
    schemaError,

    // Handlers
    onFiltersChange: handleFiltersChange,
    onPageChange: handlePageChange,

    // Utilities
    resetFilters,
    resetPage,
  };
};
