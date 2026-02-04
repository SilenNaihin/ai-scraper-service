import React from 'react';
import { GenericTag } from '@/components/shared/styles';

interface StringArrayCellProps {
  items: string[];
  mode?: 'list' | 'tags';
}

const StringArrayCell: React.FC<StringArrayCellProps> = ({
  items,
  mode = 'list',
}) => {
  // If items is null/undefined/empty, show placeholder
  if (!items || items.length === 0) {
    return (
      <div className="flex items-center justify-center text-gray-400 text-sm py-2">
        No items
      </div>
    );
  }

  // Tags mode - using existing GenericTag component
  if (mode === 'tags') {
    return (
      <div className="flex flex-wrap gap-1 py-1">
        {items.map((item: string, index: number) => (
          <GenericTag key={`tag-${index}`}>{item}</GenericTag>
        ))}
      </div>
    );
  }

  // List mode - bullet point list (default)
  return (
    <div className="py-1">
      <ul className="list-disc pl-4 space-y-0.5 text-sm text-gray-700">
        {items.map((item: string, index: number) => (
          <li key={index} className="leading-relaxed">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default StringArrayCell;
