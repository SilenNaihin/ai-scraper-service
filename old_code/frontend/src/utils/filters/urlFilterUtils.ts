/**
 * Utilities for converting between URL search parameters and filter objects.
 * Handles bidirectional conversion and synchronization with Next.js router.
 * All type parsing and validation is based on backend schema - no hardcoded values.
 */

import {
  EditableFilter,
  FilterFieldConfig,
} from '@/components/table/filters/filters-types';

/**
 * Convert filters to URL search parameters
 * Format: filter[field][operator]=value
 *
 * @param filters - Array of filter objects
 * @returns URLSearchParams object ready for use with Next.js router
 */
export function filtersToURLParams(filters: EditableFilter[]): URLSearchParams {
  const params = new URLSearchParams();

  filters.forEach((filter) => {
    if (
      filter.name &&
      filter.operator &&
      filter.value !== undefined &&
      filter.value !== null &&
      filter.value !== ''
    ) {
      const key = `filter[${filter.name}][${filter.operator}]`;
      params.set(key, String(filter.value));
    }
  });

  return params;
}

/**
 * Convert URL search parameters back to filter objects
 * Parses filter[field][operator]=value format
 *
 * @param searchParams - URLSearchParams from Next.js useSearchParams
 * @param schema - Optional filter schema for type parsing
 * @returns Array of EditableFilter objects
 */
export function urlParamsToFilters(
  searchParams: URLSearchParams,
  schema?: Record<string, FilterFieldConfig>
): EditableFilter[] {
  const filters: EditableFilter[] = [];

  for (const [key, value] of searchParams.entries()) {
    // Match filter[field][operator] pattern
    const match = key.match(/^filter\[([^\]]+)\]\[([^\]]+)\]$/);

    if (match && value) {
      const [, fieldName, operator] = match;

      filters.push({
        name: fieldName,
        operator: operator as any, // Backend validates operator is valid for the field
        value: parseFilterValueFromSchema(value, fieldName, schema),
        type: 'criteria', // Default type for user-created filters
      });
    }
  }

  return filters;
}

/**
 * Parse a string value to the appropriate type based on schema configuration
 *
 * @param value - String value from URL
 * @param fieldName - Name of the filter field
 * @param schema - Filter schema configuration from backend
 * @returns Parsed value with correct type based on schema
 */
function parseFilterValueFromSchema(
  value: string,
  fieldName: string,
  schema?: Record<string, FilterFieldConfig>
): string | number | boolean {
  // Handle boolean values first (universal)
  if (value.toLowerCase() === 'true') return true;
  if (value.toLowerCase() === 'false') return false;

  // Use schema to determine correct type
  if (schema && schema[fieldName]) {
    const fieldConfig = schema[fieldName];

    switch (fieldConfig.type) {
      case 'number':
      case 'date': // Date fields often use numeric values (timestamps, days, etc.)
        const numValue = Number(value);
        if (!isNaN(numValue)) {
          return numValue;
        }
        break;

      case 'choice':
        // For choice fields, try to match the value type from choices
        if (fieldConfig.choices) {
          const choice = fieldConfig.choices.find(
            (c) => c.value.toString() === value
          );
          if (choice) {
            return choice.value; // Return with original type (string, number, etc.)
          }
        }
        // Try to parse as number if it looks numeric
        const choiceNumValue = Number(value);
        if (!isNaN(choiceNumValue)) {
          return choiceNumValue;
        }
        break;

      case 'boolean':
        // Already handled above, but explicit case for clarity
        return value.toLowerCase() === 'true';

      case 'text':
      default:
        // Keep as string
        break;
    }
  }

  // Fallback: try to parse as number if it looks numeric
  const fallbackNumValue = Number(value);
  if (!isNaN(fallbackNumValue) && !isNaN(parseFloat(value))) {
    return fallbackNumValue;
  }

  // Default to string
  return value;
}

/**
 * Build a complete URL with filter parameters
 * Useful for programmatic navigation
 *
 * @param basePath - Base path (e.g., '/jobs')
 * @param filters - Array of filter objects
 * @param otherParams - Additional query parameters
 * @returns Complete URL string
 */
export function buildFilterURL(
  basePath: string,
  filters: EditableFilter[],
  otherParams?: Record<string, string>
): string {
  const params = filtersToURLParams(filters);

  // Add other parameters
  if (otherParams) {
    Object.entries(otherParams).forEach(([key, value]) => {
      params.set(key, value);
    });
  }

  const queryString = params.toString();
  return queryString ? `${basePath}?${queryString}` : basePath;
}

/**
 * Get current filters from URL search parameters with schema support
 * Convenience function for Next.js components
 *
 * @param searchParams - Current URL search parameters
 * @param schema - Optional filter schema for proper type parsing
 * @returns Array of EditableFilter objects from URL
 */
export function useFiltersFromURL(
  searchParams: URLSearchParams,
  schema?: Record<string, FilterFieldConfig>
): EditableFilter[] {
  return urlParamsToFilters(searchParams, schema);
}

/**
 * Merge auto-injected filters with URL filters
 * URL filters take precedence over auto-injected ones
 *
 * @param autoFilters - Auto-injected filters from backend
 * @param urlFilters - User filters from URL parameters
 * @returns Merged filter array
 */
export function mergeFilters(
  autoFilters: EditableFilter[],
  urlFilters: EditableFilter[]
): EditableFilter[] {
  // Create a map from auto filters
  const filterMap = new Map<string, EditableFilter>();

  // Add auto filters first
  autoFilters.forEach((filter) => {
    filterMap.set(filter.name, filter);
  });

  // Override with URL filters
  urlFilters.forEach((filter) => {
    filterMap.set(filter.name, { ...filter, type: 'criteria' });
  });

  return Array.from(filterMap.values());
}

/**
 * Schema-based filter validation utilities
 * All validation rules come from backend schema configuration
 */
export const filterValidation = {
  /**
   * Validate filter value based on schema configuration
   *
   * @param filter - Filter to validate
   * @param schema - Schema configuration from backend
   * @returns Validation error message or null if valid
   */
  validateFilter: (
    filter: EditableFilter,
    schema?: Record<string, FilterFieldConfig>
  ): string | null => {
    if (!schema || !schema[filter.name]) {
      return null; // No schema config available, skip validation
    }

    const fieldConfig = schema[filter.name];
    const validationRules = (fieldConfig as any).validation_rules || {};

    // Apply validation rules from schema
    if (typeof filter.value === 'string') {
      // Min length validation
      if (
        validationRules.min_length &&
        filter.value.length < validationRules.min_length
      ) {
        return `Must be at least ${validationRules.min_length} characters long`;
      }

      // Required keywords validation
      if (
        validationRules.required_keywords &&
        Array.isArray(validationRules.required_keywords)
      ) {
        const value = validationRules.case_insensitive_keywords
          ? filter.value.toLowerCase()
          : filter.value;

        const hasRequiredKeyword = validationRules.required_keywords.some(
          (keyword: string) => {
            const searchKeyword = validationRules.case_insensitive_keywords
              ? keyword.toLowerCase()
              : keyword;
            return value.includes(searchKeyword);
          }
        );

        if (!hasRequiredKeyword) {
          return `Must contain one of: ${validationRules.required_keywords.join(', ')}`;
        }
      }

      // Max length validation
      if (
        validationRules.max_length &&
        filter.value.length > validationRules.max_length
      ) {
        return `Must be no more than ${validationRules.max_length} characters long`;
      }
    }

    // Type-specific validation
    switch (fieldConfig.type) {
      case 'number':
        if (typeof filter.value !== 'number' && isNaN(Number(filter.value))) {
          return 'Must be a valid number';
        }
        break;

      case 'choice':
        if (
          fieldConfig.choices &&
          !fieldConfig.choices.some((c) => c.value === filter.value)
        ) {
          const validOptions = fieldConfig.choices
            .map((c) => c.label)
            .join(', ');
          return `Must be one of: ${validOptions}`;
        }
        break;

      case 'boolean':
        if (typeof filter.value !== 'boolean') {
          return 'Must be true or false';
        }
        break;
    }

    return null; // Valid
  },

  /**
   * Validate all filters in a list using schema configuration
   *
   * @param filters - Array of filters to validate
   * @param schema - Schema configuration from backend
   * @returns Object with field names as keys and error messages as values
   */
  validateAllFilters: (
    filters: EditableFilter[],
    schema?: Record<string, FilterFieldConfig>
  ): Record<string, string> => {
    const errors: Record<string, string> = {};

    if (!schema) {
      return errors;
    }

    // Track filter counts for max_count_per_query validation
    const filterCounts: Record<string, number> = {};

    // Validate each filter
    for (let i = 0; i < filters.length; i++) {
      const filter = filters[i];

      // Count occurrences of each filter type
      filterCounts[filter.name] = (filterCounts[filter.name] || 0) + 1;

      // Validate individual filter
      const error = filterValidation.validateFilter(filter, schema);
      if (error) {
        errors[`${filter.name}_${filterCounts[filter.name]}`] = error;
      }
    }

    // Check max_count_per_query constraints
    Object.entries(filterCounts).forEach(([fieldName, count]) => {
      const fieldConfig = schema[fieldName];
      const validationRules = (fieldConfig as any)?.validation_rules;
      if (fieldConfig && validationRules?.max_count_per_query) {
        const maxCount = validationRules.max_count_per_query;
        if (count > maxCount) {
          errors[`${fieldName}_count`] =
            `Only ${maxCount} ${fieldName} filter${maxCount > 1 ? 's' : ''} allowed per query`;
        }
      }
    });

    return errors;
  },
};

/**
 * Debug utilities for development with schema support
 */
export const filterDebugUtils = {
  /**
   * Log current filter state and URL parameters with schema context
   */
  logFilterState: (
    filters: EditableFilter[],
    searchParams: URLSearchParams,
    schema?: Record<string, FilterFieldConfig>
  ) => {
    if (process.env.NODE_ENV === 'development') {
      console.group('🔍 Filter Debug');
      console.log('Current Filters:', filters);
      console.log('URL Params:', Array.from(searchParams.entries()));
      console.log('Generated URL:', filtersToURLParams(filters).toString());

      if (schema) {
        console.log('Schema Available for fields:', Object.keys(schema));

        // Show validation results
        const validationErrors = filterValidation.validateAllFilters(
          filters,
          schema
        );
        if (Object.keys(validationErrors).length > 0) {
          console.warn('Validation Errors:', validationErrors);
        } else {
          console.log('✅ All filters valid');
        }
      } else {
        console.warn('No schema config available for validation');
      }

      console.groupEnd();
    }
  },

  /**
   * Test filter conversion roundtrip with schema validation
   */
  testConversion: (
    filters: EditableFilter[],
    schema?: Record<string, FilterFieldConfig>
  ) => {
    if (process.env.NODE_ENV === 'development') {
      const params = filtersToURLParams(filters);
      const converted = urlParamsToFilters(params, schema);

      console.log('🔄 Filter Conversion Test:');
      console.log('Original:', filters);
      console.log('URL Params:', params.toString());
      console.log('Converted back:', converted);

      const originalJson = JSON.stringify(filters);
      const convertedJson = JSON.stringify(converted);
      const roundTripSuccess = originalJson === convertedJson;

      console.log(
        roundTripSuccess ? '✅ Round trip successful' : '❌ Round trip failed'
      );

      if (!roundTripSuccess) {
        console.log('Differences:', {
          original: JSON.parse(originalJson),
          converted: JSON.parse(convertedJson),
        });
      }
    }
  },
};

/**
 * Filter out system/auto-injected filters and empty filters
 * Returns only user-created filters that have values and should be displayed in the UI
 * Uses the same logic as FilterDisplay component to determine which filters are valid
 */
export const getActiveFilters = (
  filters: EditableFilter[],
  schema?: Record<string, any>
): EditableFilter[] => {
  const activeFilters = filters.filter((filter) => {
    const hasValue =
      filter.value !== null &&
      filter.value !== undefined &&
      String(filter.value).trim() !== '';

    // Use the same logic as FilterDisplay - only show filters that have schema config
    const hasSchemaConfig = schema ? !!schema[filter.name] : true; // Default to true if no schema provided

    const isValidUserFilter = hasValue && hasSchemaConfig;

    return isValidUserFilter;
  });

  return activeFilters;
};
