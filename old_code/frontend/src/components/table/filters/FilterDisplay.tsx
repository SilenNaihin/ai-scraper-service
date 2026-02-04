'use client';

import React from 'react';
import { LuX, LuChevronDown } from 'react-icons/lu';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FilterOperator, EditableFilter } from './filters-types';
import { useFilterSchema } from '@/hooks/useFilterSchema';

interface FilterDisplayProps {
  filter: EditableFilter;
  onFilterChange: (filter: EditableFilter) => void;
  onRemove: () => void;
  className?: string;
  readOnly?: boolean;
}

const FilterDisplay: React.FC<FilterDisplayProps> = ({
  filter,
  onFilterChange,
  onRemove,
  className = '',
  readOnly = false,
}) => {
  const { data: schema, isLoading, error } = useFilterSchema();

  // Get current field config and available fields from schema
  const fieldConfig = schema?.[filter.name] || null;
  const availableFields = schema ? Object.values(schema) : [];

  // Show loading state
  if (isLoading) {
    return (
      <div className="flex items-center gap-1 bg-gray-50 p-2 rounded-lg animate-pulse">
        <div className="flex-[1.2] h-8 bg-gray-200 rounded" />
        <div className="w-24 h-8 bg-gray-200 rounded" />
        <div className="flex-[2] h-8 bg-gray-200 rounded" />
        <div className="w-4 h-4 bg-gray-200 rounded" />
      </div>
    );
  }

  // Don't render if we don't have config from backend or there's an error
  if (error || !fieldConfig) {
    return null;
  }

  const handleFieldChange = (newFieldName: string) => {
    const newConfig = availableFields.find(
      (field) => field.name === newFieldName
    );
    if (!newConfig) return; // Don't change to unavailable field

    const defaultOperator =
      newConfig.defaultOperator || newConfig.operations[0]?.value || 'eq';

    // Reset value when changing field type
    let defaultValue: string | number | boolean = '';
    if (newConfig.type === 'boolean') {
      defaultValue = true;
    } else if (newConfig.type === 'number') {
      defaultValue = '';
    }

    onFilterChange({
      ...filter,
      name: newFieldName,
      operator: defaultOperator as FilterOperator,
      value: defaultValue,
    });
  };

  const handleOperatorChange = (newOperator: FilterOperator) => {
    onFilterChange({
      ...filter,
      operator: newOperator,
    });
  };

  const handleValueChange = (newValue: string | number | boolean) => {
    onFilterChange({
      ...filter,
      value: newValue,
    });
  };

  const renderValueInput = () => {
    if (readOnly) {
      // Render static value display for readonly mode
      switch (fieldConfig.type) {
        case 'boolean':
          return (
            <div className="h-8 px-2 flex items-center text-sm text-gray-700">
              {filter.value ? 'True' : 'False'}
            </div>
          );

        case 'choice':
          const choices = fieldConfig.choices || [];
          const selectedChoice = choices.find(
            (choice) => choice.value === filter.value
          );
          return (
            <div className="h-8 px-2 flex items-center text-sm text-gray-700 truncate">
              {selectedChoice?.label || filter.value || 'Not selected'}
            </div>
          );

        case 'number':
        case 'text':
        default:
          return (
            <div className="h-8 px-2 flex items-center text-sm text-gray-700 truncate">
              {filter.value || 'Not set'}
            </div>
          );
      }
    }

    // Interactive mode - existing logic
    switch (fieldConfig.type) {
      case 'boolean':
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="h-8 px-2 justify-between text-sm w-full"
              >
                <span className="truncate">
                  {filter.value ? 'True' : 'False'}
                </span>
                <LuChevronDown className="h-3 w-3 opacity-50 ml-1 flex-shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-[80px] z-[220]">
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  handleValueChange(true);
                }}
              >
                True
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  handleValueChange(false);
                }}
              >
                False
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );

      case 'choice':
        const choices = fieldConfig.choices || [];
        const selectedChoice = choices.find(
          (choice) => choice.value === filter.value
        );

        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="h-8 px-2 justify-between text-sm w-full"
              >
                <span className="truncate">
                  {selectedChoice?.label || filter.value || 'Select...'}
                </span>
                <LuChevronDown className="h-3 w-3 opacity-50 ml-1 flex-shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="min-w-[120px] z-[220]"
            >
              {choices.map((choice) => (
                <DropdownMenuItem
                  key={choice.value}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleValueChange(choice.value);
                  }}
                >
                  {choice.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        );

      case 'number':
        return (
          <Input
            type="number"
            value={filter.value as number}
            onChange={(e) => handleValueChange(Number(e.target.value) || 0)}
            placeholder={fieldConfig.placeholder}
            className="h-8 text-sm w-full"
          />
        );

      default: // text, email, url, etc.
        return (
          <Input
            type="text"
            value={filter.value as string}
            onChange={(e) => handleValueChange(e.target.value)}
            placeholder={fieldConfig.placeholder}
            className="h-8 text-sm w-full"
          />
        );
    }
  };

  const currentField = fieldConfig;
  const availableOperations = fieldConfig.operations;
  const currentOperation = availableOperations.find(
    (op) => op.value === filter.operator
  );

  // Format the filter value for display
  const getDisplayValue = () => {
    switch (fieldConfig.type) {
      case 'boolean':
        return filter.value ? 'True' : 'False';
      case 'choice':
        const choices = fieldConfig.choices || [];
        const selectedChoice = choices.find(
          (choice) => choice.value === filter.value
        );
        return selectedChoice?.label || filter.value || 'Not selected';
      default:
        return filter.value || 'Not set';
    }
  };

  // If read-only, render as a compact tag/badge
  if (readOnly) {
    const displayValue = getDisplayValue();
    const operatorLabel = currentOperation?.label || filter.operator || 'is';

    // Check if content might be truncated
    const fieldTruncated = currentField.label.length > 20;
    const valueTruncated = String(displayValue).length > 25;

    return (
      <div
        className={`inline-flex items-center gap-2 bg-gray-50 border border-gray-200 text-gray-700 px-2 py-0.5 rounded-lg text-sm max-w-full hover:bg-gray-100 transition-colors ${className}`}
      >
        <span
          className={`font-medium min-w-0 ${fieldTruncated ? 'truncate' : ''}`}
          style={{ maxWidth: fieldTruncated ? '120px' : 'none' }}
        >
          {currentField.label}
        </span>
        <span className="text-gray-500 font-normal whitespace-nowrap">
          {operatorLabel}
        </span>
        <span
          className={`font-medium min-w-0 ${valueTruncated ? 'truncate' : ''}`}
          style={{ maxWidth: valueTruncated ? '150px' : 'none' }}
        >
          {displayValue}
        </span>
      </div>
    );
  }

  // Interactive mode - existing layout
  return (
    <div className={`flex items-center gap-1 bg-white rounded-lg ${className}`}>
      {/* Field Name */}
      <div className="flex-[1.2] min-w-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="h-8 px-1.5 flex items-center text-xs w-full gap-1"
            >
              <span className="truncate flex-1 text-left">
                {currentField.label}
              </span>
              <LuChevronDown className="h-3 w-3 opacity-50 flex-shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="min-w-[140px] max-h-[200px] overflow-y-auto z-[220]"
          >
            {availableFields.length === 0 ? (
              <DropdownMenuItem disabled>Loading fields...</DropdownMenuItem>
            ) : (
              availableFields.map((field) => (
                <DropdownMenuItem
                  key={field.name}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleFieldChange(field.name);
                  }}
                >
                  {field.label}
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Operator */}
      <div className="flex-shrink-0 w-24">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="h-8 px-1.5 flex items-center text-xs w-full gap-1"
            >
              <span className="truncate flex-1 text-left">
                {currentOperation?.label || filter.operator || 'is'}
              </span>
              <LuChevronDown className="h-3 w-3 opacity-50 flex-shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[120px] z-[220]">
            {availableOperations.map((operation) => (
              <DropdownMenuItem
                key={operation.value}
                onClick={(e) => {
                  e.stopPropagation();
                  handleOperatorChange(operation.value as FilterOperator);
                }}
              >
                {operation.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Value Input */}
      <div className="flex-[2] min-w-0">{renderValueInput()}</div>

      {/* Remove Button - only show in editable mode */}
      {!readOnly && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onRemove}
          className="h-4 w-4 p-0 text-gray-400 hover:text-gray-600 hover:bg-muted flex-shrink-0"
        >
          <LuX className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
};

export default FilterDisplay;
