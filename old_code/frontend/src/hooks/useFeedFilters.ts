'use client';

import { useState, useEffect, useCallback } from 'react';
import { EditableFilter } from '@/components/table/filters/filters-types';
import { Filter, JobApiResponse } from '@/components/table/entities/jobs';
import { useAuth } from '@/components/provider/authProvider';
import { ChatMessage } from '@/components/chat/types';
import { toast } from 'react-hot-toast';

interface UseFeedFiltersProps {
  feedId?: string;
  initialFilters?: Filter[];
  apiData?: JobApiResponse;
  onApiDataUpdate?: (newApiData: JobApiResponse) => void;
  onAddChatMessage?: (message: ChatMessage) => void;
}

interface UseFeedFiltersReturn {
  filters: EditableFilter[];
  onFiltersChange: (filters: EditableFilter[]) => void;
  isApplyingFilters: boolean;
}

/**
 * Hook for managing filters in feed pages
 * Unlike useFilters, this doesn't sync with URL and instead updates the data feed directly
 */
export const useFeedFilters = ({
  feedId,
  initialFilters = [],
  apiData,
  onApiDataUpdate,
  onAddChatMessage,
}: UseFeedFiltersProps): UseFeedFiltersReturn => {
  const { getAuthContext, getAuthHeaders } = useAuth();
  const [filters, setFilters] = useState<EditableFilter[]>([]);
  const [isApplyingFilters, setIsApplyingFilters] = useState(false);

  // Convert Filter to EditableFilter for compatibility with filter components
  const toEditableFilter = useCallback((filter: Filter): EditableFilter => {
    return {
      name: filter.name,
      operator: filter.operator as EditableFilter['operator'], // Type assertion for compatibility
      value: filter.value,
      type: filter.type || 'criteria',
    };
  }, []);

  // Convert EditableFilter back to Filter for API calls
  const toFilter = useCallback((editableFilter: EditableFilter): Filter => {
    return {
      name: editableFilter.name,
      operator: editableFilter.operator,
      value: editableFilter.value,
      type: editableFilter.type || 'search',
    };
  }, []);

  // Initialize filters from initial data
  useEffect(() => {
    if (initialFilters.length > 0) {
      const editableFilters = initialFilters.map(toEditableFilter);
      setFilters(editableFilters);
    }
  }, [initialFilters, toEditableFilter]);

  // Apply filter changes to the data feed (using same pattern as SideChat)
  const applyFilterChangesToFeed = useCallback(
    async (newFilters: EditableFilter[]) => {
      if (!feedId || isApplyingFilters) return;

      const authContext = getAuthContext();
      if (!authContext) {
        toast.error('Authentication required to update filters');
        return;
      }

      setIsApplyingFilters(true);
      const loadingToastId = 'applying-feed-filters';

      try {
        toast.loading('Applying filter changes...', { id: loadingToastId });

        const apiFilters = newFilters.map(toFilter);
        const headers = getAuthHeaders();

        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_BASE_URL}/v1/w/${authContext.workspaceId}/data-feeds/${feedId}/filters/`,
          {
            method: 'PUT',
            headers,
            body: JSON.stringify({ filters: apiFilters }),
          }
        );

        if (!response.ok) {
          const errorData = await response.json().catch(() => null);
          const errorMessage =
            response.status === 403
              ? 'Authentication failed. Please refresh the page and try again.'
              : errorData?.error ||
                `HTTP ${response.status}: ${response.statusText}`;
          throw new Error(errorMessage);
        }

        const result = await response.json();

        toast.success('Filters updated successfully!', { id: loadingToastId });

        // Update local state
        setFilters(newFilters);

        // Update the parent component with new API data (like SideChat does)
        if (onApiDataUpdate && result.data && apiData) {
          const newApiData: JobApiResponse = {
            ...apiData,
            filters: result.filters,
            data: result.data,
          };
          onApiDataUpdate(newApiData);

          // Add a new chat message for the successful filter update (like SideChat does)
          if (onAddChatMessage) {
            const filterUpdateMessage: ChatMessage = {
              question: '',
              answer: '',
              isComplete: true,
              showThinking: false,
              showResults: false,
              apiData: newApiData,
              hasEnrichments: false,
            };
            onAddChatMessage(filterUpdateMessage);
          }
        }
      } catch (error) {
        console.error('Error applying filter changes to feed:', error);
        toast.error('Failed to update filters. Please try again.', {
          id: loadingToastId,
        });
      } finally {
        setIsApplyingFilters(false);
      }
    },
    [
      feedId,
      isApplyingFilters,
      getAuthContext,
      getAuthHeaders,
      toFilter,
      apiData,
      onApiDataUpdate,
      onAddChatMessage,
    ]
  );

  // Handle filter changes from components
  const handleFiltersChange = useCallback(
    (newFilters: EditableFilter[]) => {
      // Apply changes to the feed immediately (like FeedSchema does)
      applyFilterChangesToFeed(newFilters);
    },
    [applyFilterChangesToFeed]
  );

  return {
    filters,
    onFiltersChange: handleFiltersChange,
    isApplyingFilters,
  };
};
