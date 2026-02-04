'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LuX } from 'react-icons/lu';
import DemoInputHandler from '@/components/chat/InputHandler';
import TitleAndStats from '@/components/chat/TitleAndStats';
import FeedSchema from './FeedSchema';
import { ChatMessage } from '@/components/chat/types';
import { AIEnrichment } from '@/components/table/entities/jobs';

interface SideChatProps {
  isVisible: boolean;
  chatHistory: ChatMessage[];
  isLoading: boolean;
  question: string;
  setQuestion: (value: string) => void;
  onSubmit: (question: string) => void;
  isMobile?: boolean;
  onClose?: () => void;
  enrichments?: AIEnrichment[];
  isLoadingEnrichments?: boolean;
  isRunningEnrichments?: boolean;
  isAiComplete?: boolean;
  onRunAI?: () => void;
  onDeployComplete?: () => void;
}

const SideChat: React.FC<SideChatProps> = ({
  isVisible,
  chatHistory,
  isLoading,
  question,
  setQuestion,
  onSubmit,
  isMobile = false,
  onClose,
  enrichments,
  isLoadingEnrichments,
  isRunningEnrichments,
  isAiComplete,
  onRunAI,
  onDeployComplete,
}) => {
  const [isSubmitHovered, setIsSubmitHovered] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Use centralized helpers from auth provider
  // (already de-structured above)

  // Auto-focus input when sidebar becomes visible
  useEffect(() => {
    if (isVisible && inputRef.current) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 500);
    }
  }, [isVisible]);

  // Auto-scroll to bottom when new messages are added
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatHistory]);

  const handleRunAI = () => {
    if (onRunAI) {
      onRunAI();
    }
  };

  // Check if there's any active thinking state
  const hasActiveThinking = chatHistory.some(
    (message) => message.showThinking && !message.isComplete
  );

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ x: isMobile ? '100%' : 0, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: isMobile ? '100%' : 0, opacity: 0 }}
          transition={{
            type: 'spring',
            stiffness: 300,
            damping: 30,
            opacity: { duration: 0.2 },
          }}
          className={`
            ${
              isMobile
                ? 'fixed right-0 inset-y-0 w-full z-50'
                : 'relative h-full w-full'
            }
            bg-white ${
              isMobile ? 'rounded-none' : 'rounded-xl'
            } border border-gray-200
            overflow-hidden
            flex flex-col
          `}
        >
          {/* Mobile close button */}
          {isMobile && onClose && (
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 text-gray-500 hover:text-gray-700 z-10"
            >
              <LuX className="w-5 h-5" />
            </button>
          )}

          {/* Feed Schema Section - Top Half (50%) */}
          {enrichments && enrichments.length > 0 && (
            <div className="h-1/2 border-b border-gray-200 p-4 overflow-y-auto">
              <FeedSchema
                // editable
                enrichments={enrichments}
                isLoadingEnrichments={isLoadingEnrichments}
                isRunningEnrichments={isRunningEnrichments}
                isAiComplete={isAiComplete}
                onRunAI={handleRunAI}
                onDeployComplete={onDeployComplete}
              />
            </div>
          )}

          {/* Chat Section - Conditional positioning */}
          <div
            className={`${enrichments && enrichments.length > 0 ? 'h-1/2' : 'flex-1 flex flex-col justify-end'} flex flex-col overflow-hidden`}
          >
            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto p-6" ref={chatScrollRef}>
              <div className="space-y-4 min-h-full flex flex-col justify-end">
                {chatHistory.map((message, index) => (
                  <div key={index} className="space-y-3">
                    {/* User Question */}
                    {message.question && !message.isIcpDescription && (
                      <div className="bg-gray-100 py-2 px-4 rounded-lg ml-auto max-w-[90%]">
                        <p className="text-sm text-gray-700">
                          {message.question}
                        </p>
                      </div>
                    )}

                    {/* ICP Description Message */}
                    {message.question && message.isIcpDescription && (
                      <div className="bg-blue-50 py-2 px-4 rounded-lg mr-auto max-w-[90%]">
                        <div className="text-xs text-blue-600 font-medium mb-1">
                          Generated ICP:
                        </div>
                        <div className="max-h-20 overflow-y-auto">
                          <p className="text-sm text-gray-700">
                            {message.question}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* AI Response - Thinking */}
                    {message.showThinking && (
                      <div className="py-2 px-4 rounded-lg mr-auto max-w-[90%]">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-3 h-3 border-2 rounded-full ${
                              !message.isComplete
                                ? 'border-gray-400 border-t-transparent animate-spin'
                                : 'border-gray-400'
                            }`}
                          />
                          <span className="text-sm text-gray-700">
                            {message.thinkingType === 'figuring-icp'
                              ? 'Figuring out your ICP'
                              : message.thinkingType === 'applying-ai-filters'
                                ? 'Applying AI filters'
                                : message.thinkingType === 'ai-planning'
                                  ? 'Checking if there are any AI enrichments'
                                  : message.thinkingType === 'ai-enriching'
                                    ? 'Running AI helpers to enrich data'
                                    : message.thinkingType === 'grabbing-data'
                                      ? 'Grabbing relevant data'
                                      : 'Figuring out what data to grab'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Success Message */}
                    {message.isComplete && message.apiData && (
                      <TitleAndStats
                        apiData={message.apiData}
                        title={
                          message.hasEnrichments
                            ? 'Data fetched and enriched successfully with the filters and ai enrichments applied'
                            : 'Data fetched successfully'
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Chat Input - At bottom */}
            <div className="p-4 border-t border-gray-100">
              <DemoInputHandler
                question={question}
                setQuestion={setQuestion}
                isLoading={isLoading}
                isSubmitHovered={isSubmitHovered}
                setIsSubmitHovered={setIsSubmitHovered}
                inputRef={inputRef}
                onSubmit={onSubmit}
                freshChat={false}
                size={'sm'}
                hasActiveThinking={hasActiveThinking}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SideChat;
