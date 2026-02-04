import React from 'react';
import { useRouter } from 'next/navigation';
import { GenericTag } from '@/components/shared/styles';
import { FaExternalLinkAlt } from 'react-icons/fa';

import { ColumnDataMap } from '../types';

const LinkedArrayCell: React.FC<ColumnDataMap['linkArray']> = ({
  linkNamePairs,
}) => {
  const router = useRouter();

  if (!linkNamePairs || linkNamePairs.length === 0) {
    return <span>No associated items</span>;
  }

  const handleClick = (e: React.MouseEvent<HTMLDivElement>, link: string) => {
    e.stopPropagation();
    router.push(link);
  };

  return (
    <div className="w-full flex flex-wrap gap-2">
      {linkNamePairs.map((pair) => (
        <div
          key={`linkedPO-${pair.link}`}
          onClick={(e) => handleClick(e, pair.link)}
          className="group cursor-pointer"
        >
          <GenericTag>
            {pair.name}
            <FaExternalLinkAlt className="ml-1 w-3 h-3 group-hover:text-blue-500 transition-opacity" />
          </GenericTag>
        </div>
      ))}
    </div>
  );
};

export default LinkedArrayCell;
