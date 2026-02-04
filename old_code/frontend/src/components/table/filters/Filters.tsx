'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LuFilter, LuPlus } from 'react-icons/lu';

import { WhiteButton } from '@/components/shared/WhiteButton';
import { Button } from '@/components/ui/button';
import FilterDisplay from '@/components/table/filters/FilterDisplay';
import { EditableFilter } from '@/components/table/filters/filters-types';
import { useFilterSchema } from '@/hooks/useFilterSchema';
import { getActiveFilters } from '@/utils/filters/urlFilterUtils';

interface FiltersProps {
  filters: EditableFilter[];
  onFiltersChange: (filters: EditableFilter[]) => void;
  className?: string;
}

interface AllFiltersProps {
  filters: EditableFilter[];
  onFiltersChange: (filters: EditableFilter[]) => void;
  isOpen: boolean;
  onClose: () => void;
  readOnly?: boolean;
}

// AllFilters component for dropdown usage
export const AllFilters: React.FC<AllFiltersProps> = ({
  filters,
  onFiltersChange,
  isOpen,
  onClose,
  readOnly = false,
}) => {
  const { data: schema, isLoading: schemaLoading } = useFilterSchema();

  // Track all filters (including empty ones) locally for UI purposes
  const [allFilters, setAllFilters] = useState<EditableFilter[]>(filters);
  // Track if there are pending changes that haven't been applied
  const [hasPendingChanges, setHasPendingChanges] = useState(false);

  // Update local filters when props change
  useEffect(() => {
    setAllFilters(filters);
    setHasPendingChanges(false); // Reset pending changes when props update
  }, [filters]);

  // Apply changes handler
  const handleApplyChanges = () => {
    if (!hasPendingChanges) return;

    const validFilters = getActiveFilters(allFilters, schema);
    onFiltersChange(validFilters);
    setHasPendingChanges(false);
  };

  const handleFilterChange = (index: number, updatedFilter: EditableFilter) => {
    if (readOnly) return; // Don't allow changes in read-only mode

    const newFilters = [...allFilters];
    newFilters[index] = updatedFilter;
    setAllFilters(newFilters);
    setHasPendingChanges(true); // Mark as having pending changes
  };

  const handleRemoveFilter = (index: number) => {
    if (readOnly) return; // Don't allow changes in read-only mode

    const newFilters = allFilters.filter((_, i) => i !== index);
    setAllFilters(newFilters);
    setHasPendingChanges(true); // Mark as having pending changes
  };

  const handleAddFilter = () => {
    if (readOnly) return; // Don't allow changes in read-only mode

    const newFilter: EditableFilter = {
      name: 'vec_text',
      operator: 'contains',
      value: '',
      type: 'criteria',
    };
    const newFilters = [...allFilters, newFilter];
    setAllFilters(newFilters);
    // Note: Changes will only be applied when user clicks "Apply Changes"
  };

  const content = (
    <div onClick={(e: React.MouseEvent) => e.stopPropagation()}>
      {schemaLoading ? (
        <div className="flex items-center justify-center py-8">
          <div className="w-6 h-6 border-2 border-gray-200 border-t-gray-800 rounded-full animate-spin" />
          <span className="ml-2 text-gray-600">Loading filters...</span>
        </div>
      ) : allFilters.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <LuFilter className="h-8 w-8 mx-auto mb-2 text-gray-300" />
          <p className="text-sm">No filters applied</p>
          {!readOnly && (
            <button
              onClick={handleAddFilter}
              className="flex items-center gap-1 px-2 py-1 text-xs text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors mt-2 mx-auto"
            >
              <LuPlus className="w-3 h-3" />
              Add filter
            </button>
          )}
        </div>
      ) : (
        <>
          <div className={readOnly ? 'flex flex-wrap gap-2' : 'space-y-3'}>
            {allFilters.map((filter, index) => (
              <FilterDisplay
                key={`${filter.name}-${index}`}
                filter={filter}
                onFilterChange={(updatedFilter) =>
                  handleFilterChange(index, updatedFilter)
                }
                onRemove={() => handleRemoveFilter(index)}
                className={readOnly ? '' : 'bg-gray-50'}
                readOnly={readOnly}
              />
            ))}

            {!readOnly && (
              <button
                onClick={handleAddFilter}
                className="flex items-center gap-1 px-2 py-1 text-xs text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
              >
                <LuPlus className="w-3 h-3" />
                Add filter
              </button>
            )}
          </div>

          {/* Apply Changes Button - Only show when there are pending changes */}
          {!readOnly && hasPendingChanges && (
            <div className="flex justify-end">
              <Button
                onClick={handleApplyChanges}
                size="sm"
                className="bg-gray-900 hover:bg-black text-white font-medium h-7 text-xs px-3 transition-colors"
              >
                Apply Changes
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: -10, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          className="absolute z-[200] mt-2 min-w-[600px] bg-white rounded-lg shadow-xl border border-gray-200 left-0 p-4"
          onClick={(e: React.MouseEvent) => e.stopPropagation()}
          onMouseDown={(e: React.MouseEvent) => e.stopPropagation()}
        >
          {content}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// Filter button component for control panel
export const Filters: React.FC<FiltersProps> = ({
  filters,
  onFiltersChange,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // Check if the click is outside our dropdown container
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        // Also check if the click is on a shadcn dropdown portal element
        const target = event.target as Element;
        const isDropdownPortal =
          target.closest('[data-radix-popper-content-wrapper]') ||
          target.closest('[data-radix-dropdown-menu-content]') ||
          target.closest('[data-radix-select-content]') ||
          target.closest('.radix-dropdown-menu-content');

        if (!isDropdownPortal) {
          setIsOpen(false);
        }
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const { data: schema } = useFilterSchema();
  const activeFilters = getActiveFilters(filters, schema);
  const hasFilters = activeFilters.length > 0;

  return (
    <div className="relative z-[150]" ref={dropdownRef}>
      <WhiteButton
        onClick={(e: React.MouseEvent) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        buttonIcon={<LuFilter className="h-4 w-4" />}
        variant="ghost"
        className={className}
      >
        <div className="flex items-center gap-2">
          <span className="font-medium">Filter</span>
          {hasFilters && (
            <span className="px-2 py-0.5 bg-gray-900 text-white text-xs rounded font-medium">
              {activeFilters.length}
            </span>
          )}
        </div>
      </WhiteButton>

      {/* Render dropdown in portal-like behavior with higher z-index */}
      <div className="relative">
        <AllFilters
          filters={filters}
          onFiltersChange={onFiltersChange}
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
        />
      </div>
    </div>
  );
};
