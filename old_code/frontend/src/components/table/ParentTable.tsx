'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LuDatabase,
  LuEye,
  LuChevronLeft,
  LuChevronRight,
} from 'react-icons/lu';
import EditTable from './EditTable';
import { DisplayColumn } from './types';
import { SimplePagination } from './Pagination';
import { formattedInt } from '@/lib/utils';
import { AIEnrichment } from './entities/jobs';
import { ControlPanel } from '../feed/ControlPanel';
import { EditableFilter } from './filters/filters-types';
import FilterDisplay from './filters/FilterDisplay';
import { getTableColumns } from '@/lib/dynamic-column-builder';
// import { AuthContext } from '@/lib/schema-client';
import { getActiveFilters } from '@/utils/filters/urlFilterUtils';
import { useFilterSchema } from '@/hooks/useFilterSchema';
import { LoadingIcon } from '../shared/LoadingIcon';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

// Generic table template interface
export interface TableTemplate<T = unknown> {
  getColumns: (config: {
    data: T[];
    activeFilters?: string[];
    enrichments?: AIEnrichment[];
    isRunningEnrichments?: boolean;
    // authContext: AuthContext;
  }) => Promise<DisplayColumn[]>;
}

// Pagination interface matching API response
export interface PaginationData {
  count: number;
  next: string | null;
  previous: string | null;
  page: number;
  page_size: number;
  total_pages: number;
}

interface ParentTableProps<T = unknown> {
  data?: T[];
  isLoading?: boolean;
  hasData?: boolean;
  title?: string;
  exportFileName?: string;
  feedId?: string;
  pagination?: PaginationData;
  onPageChange?: (page: number) => void;
  enrichments?: AIEnrichment[];
  isRunningEnrichments?: boolean;
  // authContext?: AuthContext; // Required for dynamic table loading
  // Filter props
  filters?: EditableFilter[];
  onFiltersChange?: (filters: EditableFilter[]) => void;
  showFilters?: boolean;
}

const ParentTable = <T,>({
  data = [],
  isLoading = false,
  hasData = false,
  title = 'Data',
  exportFileName = 'export',
  feedId,
  pagination,
  onPageChange,
  enrichments,
  isRunningEnrichments,
  // authContext,
  filters = [],
  onFiltersChange,
  showFilters = false,
}: ParentTableProps<T>) => {
  const [displayColumns, setDisplayColumns] = useState<DisplayColumn[]>([]);
  const [lastValidPagination, setLastValidPagination] =
    useState<PaginationData | null>(null);
  const [hiddenColumnsExpanded, setHiddenColumnsExpanded] = useState(false);
  // const { data: filterSchema } = useFilterSchema();

  // Store pagination data when it's available to persist during loading
  useEffect(() => {
    if (pagination && pagination.total_pages > 1) {
      setLastValidPagination(pagination);
    }
  }, [pagination]);

  useEffect(() => {
    const generateColumns = async () => {
      if (data && data.length > 0) {
        // if (!authContext) {
        //   console.error('Auth context is required for dynamic table loading');
        //   setDisplayColumns([]);
        //   return;
        // }

        try {
          // Extract active filters from data or other sources
          // For now, we'll start with an empty array, but this should be populated
          // based on actual filter state in the parent component
          const activeFilters: string[] = [];

          // Use the consolidated getTableColumns function
          const columns = await getTableColumns({
            rows: data as Record<string, unknown>[],
            activeFilters: activeFilters,
            enrichments: enrichments,
            isRunningEnrichments: isRunningEnrichments,
            // authContext: authContext,
          });
          setDisplayColumns(columns);
        } catch (error) {
          console.error('Failed to generate table columns:', error);
          setDisplayColumns([]);
        }
      }
    };

    generateColumns();
  }, [data, enrichments, isRunningEnrichments]);

  return (
    <div className="h-full pt-4 flex flex-col">
      {/* Header with Total Count - Always visible */}
      <div className="flex justify-between items-center mb-2 flex-shrink-0">
        <ControlPanel
          data={data as Record<string, unknown>[]}
          feedId={feedId}
          exportFileName={exportFileName}
          filters={filters}
          onFiltersChange={onFiltersChange}
          showFilters={showFilters}
        />
        <div className="flex items-center gap-4">
          {/* Processing Indicator */}
          {(isLoading || isRunningEnrichments) && (
            <div className="flex items-center gap-2">
              <div className="relative">
                <div className="w-2 h-2 rounded-full bg-accent/30"></div>
                <div className="absolute inset-0 w-2 h-2 rounded-full bg-accent animate-ping"></div>
              </div>
              <span className="text-sm text-accent font-medium animate-pulse">
                {isRunningEnrichments ? 'Analyzing...' : 'Processing...'}
              </span>
            </div>
          )}

          {/* Visible Rows Count */}
          <div className="text-sm text-gray-600">
            <span
              className={`font-medium ${isLoading || isRunningEnrichments ? 'text-gray-500 animate-pulse' : 'text-gray-900'}`}
            >
              {formattedInt(
                pagination
                  ? pagination.count
                  : Array.isArray(data)
                    ? data.length
                    : 0
              )}
            </span>{' '}
            <span
              className={
                isLoading || isRunningEnrichments
                  ? 'text-gray-400'
                  : 'text-gray-600'
              }
            >
              rows
            </span>
          </div>
        </div>
      </div>

      {/* Filter Summary - Below control panel on the left */}
      {(() => {
        const activeFilters = getActiveFilters(filters);
        // const activeFilters = getActiveFilters(filters, filterSchema);

        return (
          activeFilters.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2 flex-shrink-0">
              {activeFilters.slice(0, 3).map((filter, index) => (
                <FilterDisplay
                  key={`${filter.name}-${index}`}
                  filter={filter}
                  onFilterChange={() => {}} // No-op for readonly
                  onRemove={() => {}} // No-op for readonly
                  readOnly={true}
                />
              ))}
              {activeFilters.length > 3 && (
                <div className="inline-flex items-center px-2 py-0.5 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700">
                  +{activeFilters.length - 3} more
                </div>
              )}
            </div>
          )
        );
      })()}

      {/* Table Content - This is what refreshes and takes remaining height */}
      <div className="flex-1 min-h-0">
        <AnimatePresence mode="wait">
          {!hasData && !isLoading ? (
            <motion.div
              key="no-data"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center h-full min-h-[400px] bg-gray-50 rounded-lg border-2 border-dashed border-gray-300"
            >
              <LoadingIcon
                size="xl"
                icon={<LuDatabase className="w-16 h-16 text-gray-400" />}
                className="mb-4"
              />
              <h3 className="text-xl font-medium text-gray-600 mb-2">
                Your data will appear here
              </h3>
              <p className="text-sm text-gray-500 text-center max-w-md">
                We&apos;re doing some work to fetch your data. This may take a
                few seconds.
              </p>
            </motion.div>
          ) : isLoading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center justify-center h-full min-h-[400px]"
            >
              <div className="flex flex-col items-center">
                <div className="w-12 h-12 border-4 border-gray-200 border-t-gray-800 rounded-full animate-spin mb-4" />
                <p className="text-gray-600">Loading your data...</p>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="data-table"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="h-full flex flex-col"
            >
              <EditTable
                displayColumns={displayColumns}
                rawData={data}
                isLoading={isLoading}
                noSelectedFields={true}
                customNoResultsText={`No ${title.toLowerCase()} found matching your criteria`}
                hiddenColumnsExpanded={hiddenColumnsExpanded}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Table Controls - Fixed at bottom */}
      <div className="relative flex justify-center items-center mt-4 border-gray-200 flex-shrink-0">
        {/* Pagination - Centered */}
        {(() => {
          // Use current pagination if available, otherwise use last valid pagination
          const paginationToShow = pagination || lastValidPagination;
          const shouldShowPagination =
            paginationToShow &&
            paginationToShow.total_pages > 1 &&
            onPageChange;

          if (!shouldShowPagination) return null;

          return (
            <div className={isLoading ? 'opacity-60 pointer-events-none' : ''}>
              <SimplePagination
                currentPage={paginationToShow.page}
                totalPages={paginationToShow.total_pages}
                totalItems={paginationToShow.count}
                pageSize={paginationToShow.page_size}
                onPageChange={onPageChange}
                showPlusSymbol={paginationToShow.total_pages > 100}
              />
            </div>
          );
        })()}

        {/* Hidden Columns Button - Right side */}
        {(() => {
          const hiddenColumns = displayColumns.filter(
            (col) => col.isHidden && !col.isFilterActive
          );

          if (hiddenColumns.length === 0) return null;

          return (
            <div className="absolute right-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() =>
                      setHiddenColumnsExpanded(!hiddenColumnsExpanded)
                    }
                    className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg shadow-sm hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center gap-1 text-xs font-medium text-gray-600">
                      <LuEye className="w-3 h-3" />
                      <span>
                        {hiddenColumnsExpanded ? 'Hide' : 'Show'}{' '}
                        {hiddenColumns.length} columns
                      </span>
                    </div>
                    {hiddenColumnsExpanded ? (
                      <LuChevronLeft className="w-4 h-4 text-gray-400" />
                    ) : (
                      <LuChevronRight className="w-4 h-4 text-gray-400" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  <p>
                    {hiddenColumnsExpanded
                      ? `Hide ${hiddenColumns.length} additional columns`
                      : `Show ${hiddenColumns.length} additional columns`}
                  </p>
                </TooltipContent>
              </Tooltip>
            </div>
          );
        })()}
      </div>
    </div>
  );
};

export default ParentTable;
