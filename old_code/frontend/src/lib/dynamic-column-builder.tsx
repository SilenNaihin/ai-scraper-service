/**
 * Dynamic Column Builder
 *
 * Builds table columns dynamically based on the schema configuration,
 * active filters, and data structure.
 */

import { DisplayColumn } from '@/components/table/types';
import { getFieldIcon, getFieldDisplayName } from './table-icon-mapping';
import {
  AuthContext,
  ColumnMetadata,
  getTableConfiguration,
} from './schema-client';
import { AIEnrichment } from '@/components/table/entities/jobs';
import { IoSparkles } from 'react-icons/io5';

interface TableConfig {
  rows: Record<string, unknown>[];
  activeFilters?: string[]; // Fields being filtered (will be shown even if hidden)
  enrichments?: AIEnrichment[];
  isRunningEnrichments?: boolean;
  authContext: AuthContext; // Required for API calls
}

export const getTableColumns = async ({
  rows,
  activeFilters = [],
  enrichments,
  isRunningEnrichments,
  authContext,
}: TableConfig): Promise<DisplayColumn[]> => {
  if (!rows || rows.length === 0) return [];

  try {
    // Get table configuration from schema
    const tableConfig = await getTableConfiguration(authContext);
    const { available_columns } = tableConfig;

    const tableColumns: DisplayColumn[] = [];

    // Process schema-defined columns
    for (const columnMeta of available_columns) {
      const fieldName = columnMeta.name;
      const isDefaultVisible = columnMeta.default_visible;
      const isFilterActive = activeFilters.includes(fieldName);

      // Determine if column should be hidden
      const isHidden = !isDefaultVisible && !isFilterActive;

      // Build the dynamic column
      const column = buildDynamicColumn(
        rows,
        fieldName,
        columnMeta,
        isHidden,
        isFilterActive
      );

      tableColumns.push(column);
    }

    // Add enrichment columns (always visible)
    if (enrichments && enrichments.length > 0) {
      const enrichmentColumns = buildEnrichmentColumns(
        rows,
        enrichments,
        isRunningEnrichments
      );
      tableColumns.push(...enrichmentColumns);
    }

    return tableColumns;
  } catch (error) {
    console.error('Failed to build dynamic table columns:', error);
    return [];
  }
};

/**
 * Extracts the actual value from job data for a given field path
 * Supports nested objects (company.name) and array access (types[0].name)
 */
const extractFieldValue = (
  row: Record<string, unknown>,
  dataPath: string
): any => {
  try {
    // Handle array access patterns like "types[0].name" or "cities[0].name"
    const arrayPattern = /(\w+)\[(\d+)\]/g;
    let normalizedPath = dataPath;

    // Replace array access with dot notation for easier processing
    normalizedPath = normalizedPath.replace(arrayPattern, '$1.$2');

    const parts = normalizedPath.split('.');
    let value: any = row;

    for (let i = 0; i < parts.length; i++) {
      if (value == null) return null;

      const part = parts[i];

      // Check if this is an array index
      if (/^\d+$/.test(part)) {
        const index = parseInt(part, 10);
        if (Array.isArray(value) && index < value.length) {
          value = value[index];
        } else {
          return null; // Array doesn't exist or index out of bounds
        }
      } else {
        value = value[part];
      }
    }

    return value;
  } catch (error) {
    console.warn(`Error extracting field value for path "${dataPath}":`, error);
    return null;
  }
};

/**
 * Determines the column type based on schema type and actual data
 */
const determineColumnType = (
  schemaType: string,
  fieldName: string,
  sampleData: any[]
): 'string' | 'number' | 'boolean' | 'date' | 'link' => {
  // Check for URL fields
  if (
    fieldName.includes('url') ||
    fieldName.includes('link') ||
    fieldName.includes('website')
  ) {
    return 'link';
  }

  // Map schema types to display column types
  switch (schemaType) {
    case 'boolean':
      return 'boolean';
    case 'number':
      return 'number';
    case 'date':
    case 'datetime':
      return 'date';
    case 'link':
      return 'link';
    case 'computed':
      return 'string'; // Computed fields like salary_range are formatted as strings
    default:
      return 'string';
  }
};

/**
 * Formats data for different column types
 */
const formatColumnData = (
  rows: Record<string, unknown>[],
  dataPath: string,
  columnType: 'string' | 'number' | 'boolean' | 'date' | 'link'
): any[] => {
  return rows.map((row, index) => {
    // Handle special computed/display-only columns
    if (dataPath === 'computed_salary_range') {
      // Combine salary_min, salary_max, and currency into a single display
      if (row.salary_min && row.salary_max) {
        const currency = row.salary_currency || 'USD';
        const min = Math.round((row.salary_min as number) / 1000);
        const max = Math.round((row.salary_max as number) / 1000);
        return `${currency} ${min}k - ${max}k`;
      }
      return 'Not specified';
    }

    if (dataPath === 'application_url') {
      return {
        name: row.application_url ? 'Apply' : '',
        link: row.application_url || '',
        hovered: false,
        key: `${row.id}-apply`,
      };
    }

    if (dataPath === 'company.website_url') {
      const websiteUrl = (row.company as Record<string, unknown>)
        ?.website_url as string;
      return {
        name: websiteUrl ? 'Visit' : '',
        link: websiteUrl || '',
        hovered: false,
        key: `${row.id}-website`,
      };
    }

    // Handle fields with null data_path (not available in API)
    if (dataPath === null) {
      return 'Not specified';
    }

    const value = extractFieldValue(row, dataPath);

    switch (columnType) {
      case 'link':
        return {
          name: value ? 'View' : '',
          link: value || '',
          hovered: false,
          key: `${row.id}-${dataPath}`,
        };

      case 'boolean':
        return Boolean(value);

      case 'number':
        // Handle special formatting for salary fields
        if (dataPath === 'salary_min' || dataPath === 'salary_max') {
          if (value === null || value === undefined || value === '')
            return 'Not specified';

          // Handle both string and number values from API
          const numValue =
            typeof value === 'string' ? parseInt(value, 10) : Number(value);
          if (isNaN(numValue) || numValue <= 0) return 'Not specified';

          const currency =
            row.salary_currency === 'USD' ? '$' : row.salary_currency || '$';

          // Format large numbers with 'k' suffix
          if (numValue >= 1000) {
            const inK = Math.round(numValue / 1000);
            return `${currency}${inK}k`;
          } else {
            return `${currency}${numValue.toLocaleString()}`;
          }
        }

        // Default number handling
        return typeof value === 'number'
          ? value
          : value
            ? parseFloat(value) || 0
            : 0;

      case 'date':
        return value ? new Date(value).toLocaleDateString() : '';

      default:
        // Handle special formatting for known fields

        if (dataPath === 'has_remote') {
          return value ? 'Yes' : 'No';
        }

        if (dataPath === 'experience_level') {
          const EXPERIENCE_LEVELS: Record<string, string> = {
            EN: 'Entry Level',
            MI: 'Mid Level',
            SE: 'Senior Level',
            EX: 'Executive',
            IN: 'Internship',
          };
          return EXPERIENCE_LEVELS[value] || value || 'Not specified';
        }

        if (
          dataPath === 'types[0].name' &&
          row.types &&
          (row.types as any[]).length > 0
        ) {
          return (row.types as any[])[0].name || 'Not specified';
        }

        return value ? String(value) : '';
    }
  });
};

/**
 * Builds a dynamic column from schema metadata
 */
export const buildDynamicColumn = (
  rows: Record<string, unknown>[],
  fieldName: string,
  metadata: ColumnMetadata,
  isHidden: boolean = false,
  isFilterActive: boolean = false
): DisplayColumn => {
  // Use data_path from metadata for data extraction, fallback to fieldName
  const dataPath = metadata.data_path || fieldName;

  const columnType = determineColumnType(metadata.type, fieldName, rows);
  const columnData = formatColumnData(rows, dataPath, columnType);

  const icon = getFieldIcon(fieldName, metadata.type, metadata.label);
  const label = getFieldDisplayName(fieldName, metadata.label);

  return {
    header: {
      name: label,
      icon,
    },
    columnType,
    columnData,
    isHidden,
    isFilterActive,
    filterable: metadata.filterable,
  } as DisplayColumn;
};

/**
 * Builds enrichment columns from AI enrichment data
 */
export const buildEnrichmentColumns = (
  rows: Record<string, unknown>[],
  enrichments: AIEnrichment[],
  isRunningEnrichments: boolean = false
): DisplayColumn[] => {
  if (!enrichments || enrichments.length === 0) {
    return [];
  }

  return enrichments.map((enrichment) => {
    // Determine column type based on enrichment data
    const getDynamicColumnType = (): 'string' | 'number' | 'boolean' => {
      const hasActualBooleanData = rows.some((row) => {
        const rowWithEnrichments = row as Record<string, unknown> & {
          enrichments?: Record<string, { status: string; value: unknown }>;
        };

        if (rowWithEnrichments.enrichments) {
          const enrichmentData =
            rowWithEnrichments.enrichments[enrichment.column_name];

          if (enrichmentData && enrichmentData.status === 'completed') {
            const value = enrichmentData.value;
            return (
              (typeof value === 'boolean' ||
                (typeof value === 'string' &&
                  (value.toLowerCase() === 'true' ||
                    value.toLowerCase() === 'false'))) &&
              value !== 'unknown'
            );
          }
        }
        return false;
      });

      if (hasActualBooleanData) {
        switch (enrichment.output_type) {
          case 'integer':
          case 'number':
            return 'number';
          case 'boolean':
            return 'boolean';
          default:
            return 'string';
        }
      }

      return 'string';
    };

    const columnType = getDynamicColumnType();

    // Format column name for display
    const displayName =
      enrichment.column_name
        ?.replace(/_/g, ' ')
        ?.replace(/\b\w/g, (l) => l.toUpperCase()) || 'Enrichment';

    // Build column data
    const columnData = rows.map((row, index) => {
      const rowWithEnrichments = row as Record<string, unknown> & {
        enrichments?: Record<
          string,
          { status: string; value: unknown; error_message?: string }
        >;
      };

      if (rowWithEnrichments.enrichments) {
        const enrichmentData =
          rowWithEnrichments.enrichments[enrichment.column_name];

        if (enrichmentData && enrichmentData.status) {
          switch (enrichmentData.status) {
            case 'completed':
              const value = enrichmentData.value;

              if (columnType === 'boolean') {
                if (typeof value === 'string') {
                  if (value.toLowerCase() === 'true') return true;
                  if (value.toLowerCase() === 'false') return false;
                }
                return value;
              }

              if (columnType === 'number' && typeof value === 'string') {
                const numValue = parseFloat(value);
                return isNaN(numValue) ? value : numValue;
              }

              return value || 'No result';
            case 'processing':
              return 'Processing...';
            case 'queued':
              return 'Queued...';
            case 'error':
              return enrichmentData.error_message || 'Error';
            default:
              return `Unknown (${enrichmentData.status})`;
          }
        }
      }

      // Fallback for legacy data or if enrichments are running
      if (enrichment.data && enrichment.data[index]) {
        return enrichment.data[index];
      }

      if (isRunningEnrichments) {
        return 'Processing...';
      }

      return '';
    });

    return {
      header: {
        name: displayName,
        icon: <IoSparkles className="w-4 h-4 text-accent" />,
      },
      columnType,
      columnData,
      isHidden: false, // Enrichments are always visible
      isFilterActive: false,
    } as DisplayColumn;
  });
};
