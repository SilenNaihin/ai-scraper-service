'use client';

import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { LuChevronDown } from 'react-icons/lu';

interface ThinkingLoadingProps {
  text: string;
  showSpinner?: boolean;
  isActive?: boolean; // Controls whether to show pulsing animation
  showChevron?: boolean; // Controls whether to show the dropdown chevron
  dropdownText?: string; // Text to show in dropdown when expanded
}

const ThinkingLoading: React.FC<ThinkingLoadingProps> = ({
  text,
  showSpinner = true,
  isActive = true,
  showChevron = false,
  dropdownText,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const handleChevronClick = () => {
    if (dropdownText) {
      setIsDropdownOpen(!isDropdownOpen);
    }
  };
  const textChars = text.split('');

  return (
    <div>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-3 px-[34px] py-4"
      >
        {showSpinner && (
          <div
            className={`w-4 h-4 border-2 rounded-full ${
              isActive
                ? 'border-gray-400 border-t-transparent animate-spin'
                : 'border-gray-400'
            }`}
          />
        )}

        <div className="text-base text-gray-500">
          {textChars.map((char, index) => (
            <motion.span
              key={index}
              animate={
                isActive
                  ? {
                      opacity: [0.5, 1, 0.5],
                    }
                  : { opacity: 1 }
              }
              transition={
                isActive
                  ? {
                      duration: 1,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: index * 0.08, // Increased from 0.1 to 0.15 for wider spacing
                    }
                  : {}
              }
            >
              {char}
            </motion.span>
          ))}

          {showChevron && (
            <motion.span
              className={`inline-block ml-1 ${
                dropdownText ? 'cursor-pointer' : ''
              }`}
              onClick={handleChevronClick}
              animate={
                isActive
                  ? {
                      opacity: [0.5, 1, 0.5],
                    }
                  : { opacity: 1 }
              }
              transition={
                isActive
                  ? {
                      duration: 1,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: textChars.length * 0.03,
                    }
                  : {}
              }
            >
              <motion.div
                animate={{ rotate: isDropdownOpen ? 180 : 0 }}
                transition={{ duration: 0.2 }}
              >
                <LuChevronDown className="w-4 h-4 inline-block" />
              </motion.div>
            </motion.span>
          )}
        </div>
      </motion.div>

      {/* Dropdown content */}
      {showChevron && dropdownText && isDropdownOpen && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className="px-[34px] pb-4"
        >
          <div className="ml-7 text-sm text-gray-600 bg-gray-50 p-3 rounded-md border-l-4 border-gray-300">
            {dropdownText}
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default ThinkingLoading;
