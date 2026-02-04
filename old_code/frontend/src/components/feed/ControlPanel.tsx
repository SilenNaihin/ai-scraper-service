'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { LuActivity, LuHistory, LuWebhook } from 'react-icons/lu';
import { Button } from '@/components/ui/button';
import { Export } from '@/components/table/buttons/Export';
import { AnalyticsModal } from '@/components/analytics/AnalyticsModal';
import { WebhookModal } from '@/components/feed/WebhookModal';
import { getAnalyticsData } from '@/components/analytics/analyticsData';
import { Filters } from '@/components/table/filters/Filters';
import { EditableFilter } from '@/components/table/filters/filters-types';

interface ControlPanelProps {
  data?: Record<string, unknown>[];
  feedId?: string;
  exportFileName?: string;
  onTriggerClick?: () => void;
  triggerIcon?: React.ReactNode;
  buttonText?: string;
  isEstablishedProject?: boolean;
  // Filter props
  filters?: EditableFilter[];
  onFiltersChange?: (filters: EditableFilter[]) => void;
  showFilters?: boolean;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  data,
  feedId,
  exportFileName,
  onTriggerClick,
  triggerIcon,
  buttonText,
  isEstablishedProject = false,
  filters = [],
  onFiltersChange,
  showFilters = false,
}) => {
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);
  const [isWebhookModalOpen, setIsWebhookModalOpen] = useState(false);
  const analyticsData = getAnalyticsData(isEstablishedProject);
  return (
    <div className="flex items-center gap-4">
      {/* Control Panel with 3 buttons */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.3 }}
        className="flex items-center gap-0 bg-gray-50 border rounded-lg p-0.5"
      >
        {/* Filter component - if filters are enabled */}
        {showFilters && onFiltersChange && (
          <Filters
            filters={filters}
            onFiltersChange={onFiltersChange}
            className="text-gray-700 hover:bg-white hover:shadow-sm rounded-md transition-all duration-200 text-xs font-medium px-3 py-1.5 gap-1.5 border-0 bg-transparent"
          />
        )}

        {/* Export using integrated Export component */}
        {feedId && data && (
          <Export
            data={data}
            feedId={feedId}
            exportFileName={exportFileName}
            variant="control-panel"
            className="text-gray-700 hover:bg-white hover:shadow-sm rounded-md transition-all duration-200 text-xs font-medium px-3 py-1.5 gap-1.5 border-0 bg-transparent"
          />
        )}
        {/* {user?.is_admin && (
          <>
            <Button
              variant="ghost"
              size="sm"
              className="text-gray-700 hover:bg-white hover:shadow-sm rounded-md transition-all duration-200 text-xs font-medium px-3 py-1.5 gap-1.5"
              onClick={() => setIsWebhookModalOpen(true)}
            >
              <motion.div
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-1.5"
              >
                <LuWebhook className="w-3.5 h-3.5" />
                Webhook
              </motion.div>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-gray-700 hover:bg-white hover:shadow-sm rounded-md transition-all duration-200 text-xs font-medium px-3 py-1.5 gap-1.5"
              onClick={() => setIsAnalyticsOpen(true)}
            >
              <motion.div
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-1.5"
              >
                <LuActivity className="w-3.5 h-3.5" />
                Analytics
              </motion.div>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="text-gray-700 hover:bg-white hover:shadow-sm rounded-md transition-all duration-200 text-xs font-medium px-3 py-1.5 gap-1.5"
            >
              <motion.div
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-1.5"
              >
                <LuHistory className="w-3.5 h-3.5" />
                History
              </motion.div>
            </Button>
          </>
        )} */}
      </motion.div>

      {/* Optional Trigger button */}
      {onTriggerClick && (
        <Button
          variant="outline"
          size="sm"
          className="bg-blue-50 hover:bg-blue-100 text-blue-600 border-blue-200 text-sm font-medium"
          onClick={onTriggerClick}
        >
          <motion.div
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            className="flex items-center gap-2"
          >
            {triggerIcon}
            <span>{buttonText || 'Trigger'}</span>
          </motion.div>
        </Button>
      )}

      {/* Analytics Modal - Only for admin users */}
      {/* {user?.is_admin && (
        <AnalyticsModal
          isOpen={isAnalyticsOpen}
          onClose={() => setIsAnalyticsOpen(false)}
          data={analyticsData}
        />
      )} */}

      {/* Webhook Modal */}
      <WebhookModal
        isOpen={isWebhookModalOpen}
        onClose={() => setIsWebhookModalOpen(false)}
      />
    </div>
  );
};
