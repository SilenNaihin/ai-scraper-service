import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { MdArrowOutward } from 'react-icons/md';
import { ColumnDataMap } from '../types';

const LinkedCell: React.FC<ColumnDataMap['link']> = ({ link, name }) => {
  const router = useRouter();
  const [localHovered, setLocalHovered] = useState(false);

  const clicked = (e: React.MouseEvent<HTMLDivElement, MouseEvent>) => {
    if (!link) {
      console.log('disabled');
    } else {
      e.stopPropagation();
      const url = link.startsWith('/')
        ? link
        : link.startsWith('http')
          ? link
          : `https://${link}`;
      if (link.startsWith('/')) {
        router.push(url);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      console.log('clicked');
    }
  };

  return (
    <div
      className="absolute inset-0 group flex items-center justify-center"
      onMouseEnter={() => setLocalHovered(true)}
      onMouseLeave={() => setLocalHovered(false)}
      onClick={(e) => clicked(e)}
    >
      {link && (
        <div
          className={`gap-2 whitespace-nowrap flex items-center cursor-pointer ${
            localHovered ? 'text-primary underline' : 'text-gray-500'
          }`}
        >
          {name}
          <div className="w-4">
            <MdArrowOutward />
          </div>
        </div>
      )}

      {/* Tooltip showing the actual link */}
      {link && localHovered && (
        <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-1 bg-gray-900 text-white text-xs rounded-md shadow-lg z-50 whitespace-nowrap">
          <div className="truncate max-w-xs">
            {link.startsWith('/')
              ? `${typeof window !== 'undefined' ? window.location.origin : ''}${link}`
              : link.startsWith('http')
                ? link
                : `https://${link}`}
          </div>
          {/* Arrow pointing down */}
          <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-l-4 border-r-4 border-t-4 border-transparent border-t-gray-900"></div>
        </div>
      )}
    </div>
  );
};

export default LinkedCell;
