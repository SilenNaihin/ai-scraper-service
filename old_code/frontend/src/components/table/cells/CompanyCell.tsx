import { useState } from 'react';
import { BiGlobe } from 'react-icons/bi';
import { FaBuilding } from 'react-icons/fa';

interface CompanyCellProps {
  name: string;
  website?: string;
  logoUrl?: string;
}

export const CompanyCell = ({ name, website, logoUrl }: CompanyCellProps) => {
  const [isHovered, setIsHovered] = useState(false);
  const truncatedName = name.length > 30 ? `${name.slice(0, 30)}...` : name;

  return (
    <div
      className="flex px-6 items-center h-full hover:bg-gray-50 justify-between gap-2 w-full max-w-full"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        if (!website) {
          console.log('no website');
        } else {
          const url = website.startsWith('/')
            ? website
            : website.startsWith('http')
            ? website
            : `https://${website}`;
          window.open(url, '_blank', 'noopener,noreferrer');
          console.log('clicked');
        }
      }}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <div className="h-8 w-8 min-w-[2rem] flex-shrink-0 border border-gray-200 rounded-lg flex items-center justify-center overflow-hidden">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={`${name} logo`}
              className="w-full h-full object-contain"
            />
          ) : (
            <FaBuilding className="text-gray-300 w-5 h-5" />
          )}
        </div>
        {website ? (
          <div className="flex items-center justify-between gap-2 min-w-0 flex-1 text-blue-600 hover:text-blue-800">
            <span className="truncate" title={name}>
              {truncatedName}
            </span>
            <div
              className={`flex-shrink-0 ${
                isHovered ? 'text-blue-600' : 'text-gray-400'
              }`}
            >
              <BiGlobe className="w-4 h-4" />
            </div>
          </div>
        ) : (
          <span className="text-gray-700 truncate" title={name}>
            {truncatedName}
          </span>
        )}
      </div>
    </div>
  );
};
