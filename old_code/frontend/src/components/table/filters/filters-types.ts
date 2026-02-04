// Simplified filter types - backend schema is the single source of truth

import {
  AuthContext,
  getFilterOperations,
  FilterFieldConfig,
} from '@/lib/schema-client';

// Re-export backend types for consistency
export type FilterFieldType =
  | 'text'
  | 'number'
  | 'boolean'
  | 'choice'
  | 'date'
  | 'datetime'
  | 'email'
  | 'url';

export type FilterOperator =
  // Text operations
  | 'eq'
  | 'contains'
  | 'icontains'
  | 'startswith'
  | 'endswith'
  | 'iexact'
  // Number operations
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  // Boolean operations
  | 'is'
  | 'is_not'
  // Choice operations
  | 'in'
  | 'not_in'
  // Date operations
  | 'before'
  | 'after'
  | 'on'
  // Generic
  | 'ne';

export interface FilterOperation {
  value: FilterOperator;
  label: string;
  description?: string;
}

// Re-export for backward compatibility
export type { FilterFieldConfig };

export interface EditableFilter {
  name: string;
  operator: FilterOperator;
  value: string | number | boolean;
  type?: 'search' | 'AI' | 'criteria';
}

// Simple cache for filter configuration
let dynamicFilterFields: Record<string, FilterFieldConfig> | null = null;

/**
 * Load dynamic filter configuration from backend
 * This is the single source of truth for all filter configurations
 */
export async function loadDynamicFilterConfig(
  authContext?: AuthContext
): Promise<Record<string, FilterFieldConfig>> {
  // Disable caching for debugging
  // if (dynamicFilterFields) {
  //   return dynamicFilterFields;
  // }

  if (!authContext) {
    console.warn('No auth context provided for filter config');
    return {};
  }

  try {
    console.log('🔧 About to call getFilterOperations...');
    const schemaResponse = await getFilterOperations(authContext);
    console.log('🔧 Schema response type:', typeof schemaResponse);
    console.log('🔧 Schema response keys:', Object.keys(schemaResponse || {}));
    console.log('🔧 Filter count:', Object.keys(schemaResponse || {}).length);
    console.log('🔧 All filters:', Object.keys(schemaResponse || {}));
    console.log(
      '🔧 First filter details:',
      schemaResponse[Object.keys(schemaResponse)[0]]
    );
    // Backend already returns data in the correct format - no conversion needed!
    dynamicFilterFields = schemaResponse;
    return dynamicFilterFields;
  } catch (error) {
    console.error('Failed to load dynamic filter config:', error);
    return {};
  }
}

/**
 * Get filter field configuration
 * Returns backend configuration only - no fallback
 */
export function getFilterFieldConfig(
  fieldName: string
): FilterFieldConfig | null {
  // Only return config if we have it from backend
  if (dynamicFilterFields && dynamicFilterFields[fieldName]) {
    return dynamicFilterFields[fieldName];
  }

  // No fallback - if backend doesn't provide it, don't show it
  return null;
}

/**
 * Async version that ensures we have the latest backend configuration
 */
export async function getAsyncFilterFieldConfig(
  fieldName: string,
  authContext?: AuthContext
): Promise<FilterFieldConfig | null> {
  const dynamicConfig = await loadDynamicFilterConfig(authContext);
  return dynamicConfig[fieldName] || null;
}

/**
 * Get all available filter configurations
 * This replaces the old getDynamicFilterFieldConfig function
 */
export async function getDynamicFilterFieldConfig(
  authContext?: AuthContext
): Promise<Record<string, FilterFieldConfig>> {
  return await loadDynamicFilterConfig(authContext);
}

/**
 * Clear the cache to force reload of filter configurations
 */
export function clearFilterConfigCache(): void {
  dynamicFilterFields = null;
}
