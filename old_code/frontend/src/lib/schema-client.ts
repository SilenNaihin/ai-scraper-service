/**
 * Unified Schema Client
 *
 * Consolidates filter schema and table configuration fetching into a single client.
 * Replaces filter-schema-client.ts and table-schema-client.ts to eliminate redundancy.
 */

/**
 * Auth context interface for API calls
 */
export interface AuthContext {
  authToken: string;
  workspaceId: number;
}

/**
 * Filter field configuration interface
 */
export interface FilterFieldConfig {
  name: string;
  label: string;
  type: string;
  operations: Array<{
    value: string;
    label: string;
    description?: string;
  }>;
  choices?: Array<{
    value: string | number;
    label: string;
    description?: string;
  }>;
  placeholder?: string;
  defaultOperator?: string;
}

/**
 * Schema response interfaces
 */
export interface FilterSchemaResponse {
  [key: string]: {
    name: string;
    label: string;
    type: string;
    operations: Array<{
      value: string;
      label: string;
      description?: string;
    }>;
    choices?: Array<{
      value: string | number;
      label: string;
      description?: string;
    }>;
    placeholder?: string;
    defaultOperator: string;
  };
}

export interface ColumnMetadata {
  name: string;
  label: string;
  type: string;
  sortable: boolean;
  default_visible: boolean;
  description: string;
  placeholder: string;
  choices: Array<{
    value: string | number;
    label: string;
    description?: string;
  }>;
  data_path: string; // Path to access the actual data in job object (e.g., "company.name", "types[0].name")
  filterable: boolean; // Whether this column can be filtered (for showing filter icon)
}

export interface TableConfiguration {
  default_columns: string[];
  available_columns: ColumnMetadata[];
  column_metadata: Record<string, ColumnMetadata>;
}

/**
 * Available schema formats
 */
export type SchemaFormat =
  | 'just_fields'
  | 'full_schema'
  | 'available_operations'
  | 'system_prompt_descriptions'
  | 'natural_language_mapping'
  | 'table_configuration';

/**
 * Unified cache for all schema data
 */
let schemaCache: Partial<Record<SchemaFormat, unknown>> = {};

/**
 * Core fetch function for schema data
 */
async function fetchSchemaData<T = unknown>(
  authContext: AuthContext,
  format: SchemaFormat
): Promise<T> {
  const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
  const { authToken, workspaceId } = authContext;

  const response = await fetch(
    `${API_BASE_URL}/v1/w/${workspaceId}/filters/schema/?formats=${format}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error('🚨 Schema API Error Response:', {
      status: response.status,
      statusText: response.statusText,
      body: errorText,
    });
    throw new Error(
      `Failed to fetch schema data (${format}): ${response.status} - ${errorText}`
    );
  }

  const data = await response.json();

  return data as T;
}

/**
 * Get schema data with caching
 */
async function getCachedSchemaData<T = unknown>(
  authContext: AuthContext,
  format: SchemaFormat
): Promise<T> {
  // Disable caching for debugging
  // if (schemaCache[format]) {
  //   console.log(`🔧 Using cached data for ${format}`);
  //   return schemaCache[format] as T;
  // }

  try {
    const data = await fetchSchemaData<T>(authContext, format);
    schemaCache[format] = data;
    return data;
  } catch (error) {
    console.error(`Failed to fetch schema data (${format}):`, error);
    throw error;
  }
}

/**
 * Clear all cached schema data
 */
export function clearSchemaCache(): void {
  schemaCache = {};
}

/**
 * Clear specific format from cache
 */
export function clearSchemaFormatCache(format: SchemaFormat): void {
  delete schemaCache[format];
}

// =============================================================================
// FILTER SCHEMA FUNCTIONS (from filter-schema-client.ts)
// =============================================================================

/**
 * Fetch available filter operations from the centralized API
 */
export async function fetchFilterOperations(
  authContext: AuthContext
): Promise<FilterSchemaResponse> {
  return await fetchSchemaData<FilterSchemaResponse>(
    authContext,
    'available_operations'
  );
}

/**
 * Fetch just the filter field names
 */
export async function fetchFilterFields(
  authContext: AuthContext
): Promise<string[]> {
  return await fetchSchemaData<string[]>(authContext, 'just_fields');
}

/**
 * Fetch the complete filter schema
 */
export async function fetchFullSchema(
  authContext: AuthContext
): Promise<unknown> {
  return await fetchSchemaData(authContext, 'full_schema');
}

/**
 * Convert API response to frontend-compatible format
 */
export function convertToFilterFieldConfig(
  apiResponse: FilterSchemaResponse
): Record<string, FilterFieldConfig> {
  const config: Record<string, FilterFieldConfig> = {};

  for (const [name, schema] of Object.entries(apiResponse)) {
    config[name] = {
      name: schema.name,
      label: schema.label,
      type: schema.type as FilterFieldConfig['type'],
      operations: schema.operations as FilterFieldConfig['operations'],
      choices: schema.choices,
      placeholder: schema.placeholder,
      defaultOperator:
        schema.defaultOperator as FilterFieldConfig['defaultOperator'],
    };
  }

  return config;
}

/**
 * Get filter operations with caching
 */
export async function getFilterOperations(
  authContext: AuthContext
): Promise<FilterSchemaResponse> {
  return await getCachedSchemaData<FilterSchemaResponse>(
    authContext,
    'available_operations'
  );
}

// =============================================================================
// TABLE SCHEMA FUNCTIONS (from table-schema-client.ts)
// =============================================================================

/**
 * Fetches table configuration from the API
 */
export async function fetchTableConfiguration(
  authContext: AuthContext
): Promise<TableConfiguration> {
  return await fetchSchemaData<TableConfiguration>(
    authContext,
    'table_configuration'
  );
}

/**
 * Gets table configuration with caching
 */
export async function getTableConfiguration(
  authContext: AuthContext
): Promise<TableConfiguration> {
  try {
    // Backend returns properly formatted TableConfiguration
    return await getCachedSchemaData<TableConfiguration>(
      authContext,
      'table_configuration'
    );
  } catch (error) {
    console.error('Failed to fetch table configuration:', error);
    // Return minimal fallback configuration
    return {
      default_columns: [],
      available_columns: [],
      column_metadata: {},
    };
  }
}

/**
 * Gets column metadata for a specific field
 */
export async function getColumnMetadata(
  fieldName: string,
  authContext: AuthContext
): Promise<ColumnMetadata | null> {
  const config = await getTableConfiguration(authContext);
  return config.column_metadata[fieldName] || null;
}

/**
 * Gets default visible columns
 */
export async function getDefaultColumns(
  authContext: AuthContext
): Promise<string[]> {
  const config = await getTableConfiguration(authContext);
  return config.default_columns;
}

/**
 * Gets all available columns
 */
export async function getAvailableColumns(
  authContext: AuthContext
): Promise<ColumnMetadata[]> {
  const config = await getTableConfiguration(authContext);
  return config.available_columns;
}

// =============================================================================
// BACKWARD COMPATIBILITY ALIASES
// =============================================================================

/**
 * @deprecated Use clearSchemaCache() instead
 */
export const clearFilterOperationsCache = clearSchemaCache;

/**
 * @deprecated Use clearSchemaCache() instead
 */
export const clearTableConfigCache = clearSchemaCache;
