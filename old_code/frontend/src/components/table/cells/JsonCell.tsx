import React, { useState } from 'react';
import { LuChevronDown, LuChevronRight } from 'react-icons/lu';
import { ColumnDataMap } from '../types';

const JsonCell: React.FC<{ object: ColumnDataMap['object'] }> = ({
  object,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  // If object is null/undefined, show placeholder
  if (!object || Object.keys(object).length === 0) {
    return (
      <div className="flex items-center justify-center text-gray-400 text-sm">
        No data
      </div>
    );
  }

  const keys = Object.keys(object);
  const displayKeys = keys.slice(0, 2); // Show first 2 keys
  const hasMore = keys.length > 2;

  const toggleExpanded = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExpanded(!isExpanded);
  };

  if (isExpanded) {
    return (
      <div className="py-2">
        <button
          onClick={toggleExpanded}
          className="flex items-center gap-1 text-xs text-gray-600 hover:text-gray-800 mb-2"
        >
          <LuChevronDown className="w-3 h-3" />
          Collapse
        </button>
        <div className="text-xs space-y-1 max-h-32 overflow-y-auto">
          {keys.map((key) => {
            const value = object[key];
            return (
              <div key={key} className="flex gap-2">
                <span className="font-medium text-gray-700 min-w-0 flex-shrink-0">
                  {key}:
                </span>
                <span className="text-gray-600 break-words min-w-0">
                  {typeof value === 'object'
                    ? JSON.stringify(value)
                    : String(value)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="py-1">
      <div className="text-xs space-y-1">
        {displayKeys.map((key) => {
          const value = object[key];
          return (
            <div key={key} className="flex gap-2">
              <span className="font-medium text-gray-700 min-w-0 flex-shrink-0">
                {key}:
              </span>
              <span className="text-gray-600 truncate min-w-0">
                {typeof value === 'object'
                  ? JSON.stringify(value)
                  : String(value)}
              </span>
            </div>
          );
        })}
        {hasMore && (
          <button
            onClick={toggleExpanded}
            className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 mt-1"
          >
            <LuChevronRight className="w-3 h-3" />+{keys.length - 2} more
          </button>
        )}
      </div>
    </div>
  );
};

export default JsonCell;
