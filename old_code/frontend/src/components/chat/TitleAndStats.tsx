'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { LuCheck } from 'react-icons/lu';

interface TitleAndStatsProps {
  apiData: any;
  title?: string;
}

const TitleAndStats: React.FC<TitleAndStatsProps> = ({
  apiData,
  title = 'Data fetched successfully',
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="py-2 px-4 rounded-lg mr-auto max-w-[90%]"
    >
      <div className="flex items-start gap-2">
        <div className="flex-shrink-0 w-5 h-5 bg-green-100 rounded-full flex items-center justify-center mt-0.5">
          <LuCheck className="w-3 h-3 text-green-600" />
        </div>
        <div className="flex-1">
          <p className="text-sm text-gray-700 font-medium mb-1">{title}</p>
          <div className="text-xs text-gray-600 space-y-1">
            <div className="flex justify-between">
              <span>Results found:</span>
              <span className="font-medium">
                {apiData?.data?.count || 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Page size:</span>
              <span className="font-medium">
                {apiData?.page_size || 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Filters applied:</span>
              <span className="font-medium">
                {apiData?.filters?.length || 0}
              </span>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default TitleAndStats;
