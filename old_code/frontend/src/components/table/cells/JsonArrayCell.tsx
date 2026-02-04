import React, { useState } from 'react';
import { LuChevronDown, LuChevronRight } from 'react-icons/lu';
import { ColumnDataMap } from '../types';

const JsonArrayCell: React.FC<{
  objectArray: ColumnDataMap['objectArray'];
}> = ({ objectArray }) => {
  const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());

  // If array is null/undefined/empty, show placeholder
  if (!objectArray || objectArray.length === 0) {
    return (
      <div className="flex items-center justify-center text-gray-400 text-sm py-4">
        No data
      </div>
    );
  }

  const toggleItemExpanded = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const newExpandedItems = new Set(expandedItems);
    if (newExpandedItems.has(index)) {
      newExpandedItems.delete(index);
    } else {
      newExpandedItems.add(index);
    }
    setExpandedItems(newExpandedItems);
  };

  const renderObjectRow = (obj: Record<string, any>, index: number) => {
    if (!obj || Object.keys(obj).length === 0) {
      return (
        <div
          key={index}
          className="py-2 px-3 border-b border-gray-100 last:border-b-0"
        >
          <div className="text-gray-400 text-xs">Empty object #{index + 1}</div>
        </div>
      );
    }

    const keys = Object.keys(obj);
    const isExpanded = expandedItems.has(index);
    const displayKey = keys[0]; // Show first key-value pair
    const displayValue = obj[displayKey];

    return (
      <div
        key={index}
        className="py-2 px-3 border-b border-gray-100 last:border-b-0"
      >
        {/* Header row with first field */}
        <div className="flex items-start gap-6">
          <div className="flex-1 min-w-0">
            <div className="flex gap-2 items-start">
              <span className="font-medium text-gray-700 text-xs flex-shrink-0">
                {displayKey}:
              </span>
              <span className="text-gray-600 text-xs break-words">
                {typeof displayValue === 'object'
                  ? JSON.stringify(displayValue)
                  : String(displayValue)}
              </span>
            </div>
          </div>

          {/* Expand/collapse button */}
          {keys.length > 1 && (
            <button
              onClick={(e) => toggleItemExpanded(index, e)}
              className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 flex-shrink-0 ml-2"
            >
              {isExpanded ? (
                <>
                  <LuChevronDown className="w-3 h-3" />
                  <span>Hide</span>
                </>
              ) : (
                <>
                  <LuChevronRight className="w-3 h-3" />
                  <span>+{keys.length - 1} more</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Expanded content */}
        {isExpanded && keys.length > 1 && (
          <div className="mt-2 pl-2 border-l-2 border-gray-200 space-y-1">
            {keys.slice(1).map((key) => {
              const value = obj[key];
              return (
                <div key={key} className="flex gap-2">
                  <span className="font-medium text-gray-700 text-xs flex-shrink-0">
                    {key}:
                  </span>
                  <span className="text-gray-600 text-xs break-words">
                    {typeof value === 'object'
                      ? JSON.stringify(value)
                      : String(value)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="pb-1 !min-w-64 h-full relative bg-gray-50">
      {/* Array header */}
      <div className="text-xs text-gray-500 py-1 bg-white px-1">
        {objectArray.length} item{objectArray.length !== 1 ? 's' : ''}
      </div>

      {/* Scrollable content */}
      <div className="max-h-40 overflow-y-auto border-y last:border-b-0 border-gray-200 bg-gray-50">
        {objectArray.map((obj, index) => renderObjectRow(obj, index))}
      </div>
    </div>
  );
};

export default JsonArrayCell;
