import { EditableFilter } from '@/components/table/filters/filters-types';

/**
 * Common loading state component for schema loading
 */
export const SchemaLoadingState = () => (
  <div className="flex items-center justify-center h-full min-h-[400px]">
    <div className="flex flex-col items-center">
      <div className="w-12 h-12 border-4 border-gray-200 border-t-gray-800 rounded-full animate-spin mb-4" />
      <p className="text-gray-600">Loading filter schema...</p>
    </div>
  </div>
);

/**
 * Common error state component
 */
interface ErrorStateProps {
  error: string;
  title?: string;
}

export const ErrorState = ({
  error,
  title = 'Error loading data',
}: ErrorStateProps) => (
  <div className="flex-shrink-0 px-6">
    <div className="border-red-200 bg-red-50 rounded-lg p-1 px-3 mt-2">
      <div className="flex items-center gap-3 text-red-700">
        <div className="w-6 h-6 rounded-full bg-red-100 flex items-center justify-center">
          <span className="text-sm">!</span>
        </div>
        <div>
          <h3 className="font-medium">{title}</h3>
          <p className="text-sm text-red-600 mt-1">{error}</p>
        </div>
      </div>
    </div>
  </div>
);

/**
 * Common filter props interface for components
 */
export interface FilterComponentProps {
  filters: EditableFilter[];
  onFiltersChange: (filters: EditableFilter[]) => void;
  showFilters?: boolean;
}

/**
 * Utility to determine if filters should be shown based on workflow type
 */
export const shouldShowFilters = (isAdvancedWorkflow?: boolean): boolean => {
  return !isAdvancedWorkflow;
};

/**
 * Common page header component props
 */
export interface PageHeaderProps {
  title: string;
  subtitle: string;
}

/**
 * Common page header component
 */
export const PageHeader = ({ title, subtitle }: PageHeaderProps) => (
  <div className="bg-white border-b border-gray-200 pt-6 pb-[15px] px-6 flex-shrink-0">
    <div className="flex items-center justify-between">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>
        <p className="text-sm text-gray-500 mt-1">{subtitle}</p>
      </div>
    </div>
  </div>
);
