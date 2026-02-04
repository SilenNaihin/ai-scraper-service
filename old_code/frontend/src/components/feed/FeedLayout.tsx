'use client';

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LuMenu } from 'react-icons/lu';
import SideChat from './SideChat';
import ParentTable, { PaginationData } from '@/components/table/ParentTable';
import { ChatMessage } from '@/components/chat/types';
import { AIEnrichment, JobApiResponse } from '@/components/table/entities/jobs';
import { PipelineControls } from './PipelineControls';
import { useAuth } from '@/components/provider/authProvider';
import { EditableFilter } from '@/components/table/filters/filters-types';

interface FeedLayoutProps<T = unknown> {
  // Chat-related props
  chatHistory: ChatMessage[];
  isLoading: boolean;
  question: string;
  setQuestion: (value: string) => void;
  onSubmit: (question: string) => void;
  apiData?: JobApiResponse;

  // Table-related props
  tableData?: T[];
  tableTitle?: string;
  exportFileName?: string;

  // Layout state
  isChatInSidebar: boolean;
  isMobile: boolean;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;

  // Main content - can be table or custom content
  children?: React.ReactNode;

  // Feed props
  feedId?: string;

  // Enrichments props
  enrichments?: AIEnrichment[];
  isLoadingEnrichments?: boolean;
  isRunningEnrichments?: boolean;
  isAiComplete?: boolean;
  onRunAI?: () => void;

  // Pipeline controls props
  onApiClick?: () => void;
  onMcpServerClick?: () => void;
  showNotification?: boolean;
  onDeployComplete?: () => void;

  // Advanced workflow flag to determine if chat should be shown
  isAdvancedWorkflow?: boolean;

  // Filter props - to align with jobs page
  filters?: EditableFilter[];
  onFiltersChange?: (filters: EditableFilter[]) => void;

  // Pagination props
  onPageChange?: (page: number) => void;
  currentPage?: number;
}

const FeedLayout = <T,>({
  // Chat props
  chatHistory,
  isLoading,
  question,
  setQuestion,
  onSubmit,
  apiData,

  // Table props
  tableData,
  tableTitle = 'Data',
  exportFileName = 'export',

  // Layout props
  isChatInSidebar,
  isMobile,
  isMobileMenuOpen,
  setIsMobileMenuOpen,

  // Custom content
  children,

  // Feed props
  feedId,

  // Enrichments props
  enrichments,
  isLoadingEnrichments,
  isRunningEnrichments,
  isAiComplete,
  onRunAI,

  // Pipeline controls props
  onApiClick,
  onMcpServerClick,
  showNotification,
  onDeployComplete,

  // Advanced workflow, filter, and pagination props
  isAdvancedWorkflow = false,
  filters = [],
  onFiltersChange,
  onPageChange,
  currentPage = 1,
}: FeedLayoutProps<T>) => {
  const { user, getAuthContext } = useAuth();

  // Show chat when it's an advanced workflow OR when there are enrichments available
  const shouldShowChat =
    isAdvancedWorkflow || (enrichments && enrichments.length > 0);
  const computedPagination: PaginationData | undefined = apiData
    ? {
        count: apiData.data?.count ?? 0,
        next: null,
        previous: null,
        page: currentPage,
        page_size: apiData.page_size ?? 0,
        total_pages:
          apiData.page_size && apiData.data?.count
            ? Math.max(1, Math.ceil(apiData.data.count / apiData.page_size))
            : 1,
      }
    : undefined;
  return (
    <motion.div
      className="h-full w-full min-h-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      {/* Mobile Menu Button */}
      {isMobile && isChatInSidebar && shouldShowChat && !isMobileMenuOpen && (
        <button
          onClick={() => setIsMobileMenuOpen(true)}
          className="fixed top-4 right-4 z-50 p-2 bg-white rounded-lg shadow-lg border border-gray-200"
        >
          <LuMenu className="w-5 h-5 text-gray-700" />
        </button>
      )}

      {/* Desktop: flex layout, Mobile: overlay layout */}
      {!isMobile && isChatInSidebar ? (
        // Desktop layout - always flex, sidebar animates in/out
        <div className="flex h-full">
          {/* Main content - takes remaining space */}
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Only show pipeline controls when we have data and user is admin */}
            {tableData && tableData.length > 0 && user?.is_admin && (
              <div className="flex-none px-4 pt-4 -mb-4">
                <PipelineControls
                  onApiClick={onApiClick}
                  onMcpServerClick={onMcpServerClick}
                  showNotification={showNotification}
                />
              </div>
            )}
            <div
              className={`flex-1 min-h-0 px-4 ${tableData && tableData.length > 0 && user?.is_admin ? 'pb-4' : 'py-4'}`}
            >
              {children || (
                <ParentTable
                  data={tableData}
                  isLoading={isLoading}
                  hasData={!!tableData}
                  title={tableTitle}
                  exportFileName={exportFileName}
                  feedId={feedId}
                  pagination={computedPagination}
                  onPageChange={onPageChange}
                  enrichments={enrichments}
                  isRunningEnrichments={isRunningEnrichments}
                  authContext={getAuthContext() || undefined}
                  filters={filters}
                  onFiltersChange={onFiltersChange}
                  showFilters={!isAdvancedWorkflow}
                />
              )}
            </div>
          </div>

          {/* Sidebar - fixed width with slide-in animation */}
          <AnimatePresence>
            {shouldShowChat && (
              <motion.div
                key="sidebar"
                className="w-[33%] min-w-[400px] max-w-[500px] shrink-0 py-4 pr-4"
                initial={{ x: '100%', opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: '100%', opacity: 0 }}
                transition={{
                  type: 'spring',
                  stiffness: 300,
                  damping: 30,
                  opacity: { duration: 0.2 },
                }}
              >
                <SideChat
                  isVisible={true}
                  chatHistory={chatHistory}
                  isLoading={isLoading}
                  question={question}
                  setQuestion={setQuestion}
                  onSubmit={onSubmit}
                  isMobile={false}
                  onClose={() => setIsMobileMenuOpen(false)}
                  enrichments={enrichments}
                  isLoadingEnrichments={isLoadingEnrichments}
                  isRunningEnrichments={isRunningEnrichments}
                  isAiComplete={isAiComplete}
                  onRunAI={onRunAI}
                  onDeployComplete={onDeployComplete}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        // Mobile layout or no sidebar - full width content with overlay
        <>
          <div className="h-full flex flex-col">
            {/* Only show pipeline controls when we have data and user is admin */}
            {tableData && tableData.length > 0 && user?.is_admin && (
              <div className="flex-none px-8 pt-4 -mb-4">
                <PipelineControls
                  onApiClick={onApiClick}
                  onMcpServerClick={onMcpServerClick}
                  showNotification={showNotification}
                />
              </div>
            )}
            <div className="flex-1 min-h-0 px-8 pb-8">
              {children || (
                <ParentTable
                  data={tableData}
                  isLoading={isLoading}
                  hasData={!!tableData}
                  title={tableTitle}
                  exportFileName={exportFileName}
                  feedId={feedId}
                  pagination={computedPagination}
                  onPageChange={onPageChange}
                  enrichments={enrichments}
                  isRunningEnrichments={isRunningEnrichments}
                  authContext={getAuthContext() || undefined}
                  filters={filters}
                  onFiltersChange={onFiltersChange}
                  showFilters={!isAdvancedWorkflow}
                />
              )}
            </div>
          </div>

          {/* Mobile overlay sidebar with enhanced slide-in animation */}
          <AnimatePresence>
            {shouldShowChat && (
              <motion.div
                key="mobile-sidebar"
                className="fixed inset-0 z-50"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <SideChat
                  isVisible={isMobileMenuOpen}
                  chatHistory={chatHistory}
                  isLoading={isLoading}
                  question={question}
                  setQuestion={setQuestion}
                  onSubmit={onSubmit}
                  isMobile={true}
                  onClose={() => setIsMobileMenuOpen(false)}
                  enrichments={enrichments}
                  isLoadingEnrichments={isLoadingEnrichments}
                  isRunningEnrichments={isRunningEnrichments}
                  isAiComplete={isAiComplete}
                  onRunAI={onRunAI}
                  onDeployComplete={onDeployComplete}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </motion.div>
  );
};

export default FeedLayout;
