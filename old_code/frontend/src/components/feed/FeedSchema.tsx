'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LuChevronDown, LuChevronRight, LuPlay } from 'react-icons/lu';
import { IoSparkles } from 'react-icons/io5';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

import { AIEnrichment } from '@/components/table/entities/jobs';
import { useAuth } from '@/components/provider/authProvider';

interface FeedSchemaProps {
  enrichments?: AIEnrichment[];
  editable?: boolean;
  isLoadingEnrichments?: boolean;
  isRunningEnrichments?: boolean;
  isAiComplete?: boolean;
  onRunAI?: () => void;
  onDeployComplete?: () => void;
}

import { toast } from 'react-hot-toast';

const FeedSchema: React.FC<FeedSchemaProps> = ({
  enrichments,
  editable = false,
  isLoadingEnrichments,
  isRunningEnrichments,
  isAiComplete,
  onRunAI,
  onDeployComplete,
}) => {
  const { user } = useAuth();
  const [expandedEnrichments, setExpandedEnrichments] = useState<Set<number>>(
    new Set()
  );
  const [isDeploying, setIsDeploying] = useState(false);
  const [isDeployed, setIsDeployed] = useState(false);

  // Toggle enrichment expanded state
  const toggleEnrichmentExpanded = (index: number) => {
    setExpandedEnrichments((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  return (
    <div className="space-y-4">
      {/* AI Enrichments Section - Available for all users */}
      {enrichments && enrichments.length > 0 && (
        <div className="relative">
          <div className="flex items-center gap-2 mb-2">
            <IoSparkles className="w-4 h-4 text-accent" />
            <h3 className="text-sm font-medium text-gray-700">
              AI Enrichments
            </h3>
          </div>
          <div>
            {enrichments && enrichments.length > 0 ? (
              <div className="space-y-2">
                <AnimatePresence>
                  {enrichments.map((enrichment, index) => (
                    <motion.div
                      key={`enrichment-${index}`}
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="mb-2 border border-gray-200 rounded-lg overflow-hidden"
                    >
                      <button
                        onClick={() => toggleEnrichmentExpanded(index)}
                        className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
                      >
                        <span className="text-sm font-medium text-gray-700">
                          {enrichment.column_name
                            ?.replace(/_/g, ' ')
                            ?.replace(/\b\w/g, (l) => l.toUpperCase()) ||
                            'Enrichment'}
                        </span>
                        {expandedEnrichments.has(index) ? (
                          <LuChevronDown className="w-4 h-4 text-gray-500" />
                        ) : (
                          <LuChevronRight className="w-4 h-4 text-gray-500" />
                        )}
                      </button>
                      <AnimatePresence>
                        {expandedEnrichments.has(index) && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="p-3 bg-white border-t border-gray-200">
                              {editable ? (
                                <Textarea
                                  value={enrichment.prompt_template}
                                  readOnly
                                  placeholder="AI enrichment prompt..."
                                  className="w-full resize-none"
                                />
                              ) : (
                                <div className="text-sm text-gray-700">
                                  {enrichment.prompt_template}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            ) : (
              <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded text-sm text-gray-600">
                {isLoadingEnrichments
                  ? 'Loading AI enrichments...'
                  : 'No AI enrichments available'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Run AI Button - Available for all users, Deploy only for admin */}
      {onRunAI && enrichments && enrichments.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
        >
          <Button
            onClick={async () => {
              if (!isAiComplete && !isRunningEnrichments) {
                // Run AI - available for all users
                onRunAI();
              } else if (
                isAiComplete &&
                !isDeploying &&
                !isDeployed &&
                user?.is_admin
              ) {
                // Deploy - only for admin users
                setIsDeploying(true);
                toast.loading('Deploying...', { id: 'deploy' });
                await new Promise((r) => setTimeout(r, 2000));
                toast.success(
                  'Deployed successfully! Choose an output type for the data to go or leave it blank to be populated in the table on Endflow.',
                  { id: 'deploy' }
                );
                setIsDeploying(false);
                setIsDeployed(true);
                onDeployComplete?.();
              }
            }}
            disabled={
              isRunningEnrichments ||
              isDeploying ||
              isDeployed ||
              (isAiComplete && !user?.is_admin)
            }
            className={`w-full ${
              isDeployed
                ? 'bg-white text-black border border-black'
                : 'bg-gray-900 hover:bg-black text-white border-0'
            } shadow-sm transition-all duration-200 h-10 font-medium disabled:opacity-50 disabled:cursor-not-allowed`}
            size="default"
          >
            {isRunningEnrichments ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2" />
                Running AI
              </>
            ) : isDeploying ? (
              'Deploying...'
            ) : isDeployed ? (
              'Deployed'
            ) : isAiComplete ? (
              user?.is_admin ? (
                'Deploy'
              ) : (
                'Finished enriching'
              )
            ) : (
              <>
                <LuPlay className="w-4 h-4 mr-2" />
                Run AI
              </>
            )}
          </Button>
        </motion.div>
      )}
    </div>
  );
};

export default FeedSchema;
