'use client';

import React, { useState } from 'react';
import {
  LuBriefcase,
  LuTable,
  LuFileText,
  LuWebhook,
  LuServer,
  LuChevronDown,
} from 'react-icons/lu';
import { IoSparkles } from 'react-icons/io5';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { WebhookModal } from './WebhookModal';

interface PipelineControlsProps {
  onApiClick?: () => void;
  onMcpServerClick?: () => void;
  showNotification?: boolean;
}

export const PipelineControls: React.FC<PipelineControlsProps> = ({
  onApiClick,
  onMcpServerClick,
  showNotification = false,
}) => {
  const [isMiddleSectionHovered, setIsMiddleSectionHovered] = useState(false);
  const [notificationClicked, setNotificationClicked] = useState(false);
  const [isWebhookModalOpen, setIsWebhookModalOpen] = useState(false);

  return (
    <div className="w-full py-3.5">
      {/* Controls row - all aligned horizontally */}
      <div className="flex items-center w-full">
        {/* Left side - Jobs input */}
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="p-2 border border-gray-200 text-gray-700 rounded-md font-medium text-sm flex items-center gap-2 cursor-pointer hover:bg-gray-50 transition-colors">
              <LuBriefcase className="w-4 h-4 " />
              Input
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>Daily job data</p>
          </TooltipContent>
        </Tooltip>

        {/* Pipeline flow - clickable unit with lines and sparkles */}
        <Tooltip>
          <TooltipTrigger asChild>
            <div
              className="flex items-center flex-1 mx-4 cursor-pointer"
              onMouseEnter={() => setIsMiddleSectionHovered(true)}
              onMouseLeave={() => setIsMiddleSectionHovered(false)}
            >
              {/* Left line */}
              <div
                className={`flex-1 h-px ${
                  isMiddleSectionHovered ? 'bg-accent' : 'bg-gray-400'
                }`}
              />

              {/* Sparkles in middle */}
              <div className="px-3">
                <IoSparkles
                  className={`w-4 h-4 ${
                    isMiddleSectionHovered ? 'text-accent' : 'text-gray-600'
                  }`}
                />
              </div>

              {/* Right line */}
              <div
                className={`flex-1 h-px ${
                  isMiddleSectionHovered ? 'bg-accent' : 'bg-gray-400'
                }`}
              />
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>Data lineage</p>
          </TooltipContent>
        </Tooltip>

        {/* Table icon */}
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="p-2 border border-gray-200 rounded-md cursor-pointer hover:bg-gray-50 transition-colors mr-4">
              <LuTable className="w-4 h-4 text-gray-700" />
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>Data in Endflow</p>
          </TooltipContent>
        </Tooltip>

        {/* Output dropdown with notification */}
        <div className="relative">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="text-gray-700 border-gray-200 hover:bg-gray-50"
              >
                <span className="flex items-center gap-2">
                  <span className="text-sm font-medium">Output</span>
                  <LuChevronDown className="w-4 h-4" />
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem onClick={onApiClick} className="cursor-pointer">
                <LuFileText className="w-4 h-4 mr-2" />
                API
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setIsWebhookModalOpen(true)}
                className={`cursor-pointer ${
                  notificationClicked ? 'relative' : ''
                }`}
              >
                <LuWebhook className="w-4 h-4 mr-2" />
                Webhook
                {notificationClicked && (
                  <div className="absolute right-2 w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onMcpServerClick}
                className="cursor-pointer"
              >
                <LuServer className="w-4 h-4 mr-2" />
                MCP Server
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Notification circle */}
          {showNotification && !notificationClicked && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setNotificationClicked(true)}
                  className="absolute -top-1 -right-1 w-3 h-3 bg-accent rounded-full animate-pulse hover:animate-none hover:bg-red-600 transition-colors z-10"
                />
              </TooltipTrigger>
              <TooltipContent>
                <p>Attach your webhook to start receiving data in real-time.</p>
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Webhook Modal */}
      <WebhookModal
        isOpen={isWebhookModalOpen}
        onClose={() => setIsWebhookModalOpen(false)}
      />
    </div>
  );
};
