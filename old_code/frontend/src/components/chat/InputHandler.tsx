'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';

import {
  LuArrowUp,
  LuArrowUpRight,
  LuSquare,
  LuGlobe,
  LuTarget,
} from 'react-icons/lu';
import tw from 'tailwind-styled-components';

import { RippleButton } from '@/components/ui/shadcn-io/ripple-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useRouter, useSearchParams } from 'next/navigation';

// Styled components
const TextAreaWrapper = tw.div`
  relative
  bg-white
  rounded-xl
  border
  border-gray-200
  focus-within:ring-2
  focus-within:ring-blue-100
  focus-within:border-blue-300
  transition-all
`;

const QuestionInput = tw.textarea`
  w-full 
  
  text-gray-800 
  placeholder-gray-500 
  focus:outline-none 
  focus:ring-0
  focus:border-none
  border-0
  transition-all 

  px-4
  pt-4

  xs:pr-12
  xs:pl-10
  xs:py-3

  text-sm
  md:text-base
`;

const SubmitButton = tw.button`
   
   
  p-1
  w-8
  h-8
  ml-auto
  flex
  items-center
  justify-center
  bg-gray-800
  text-white
  rounded-lg 
  hover:bg-black
  transition-colors 
  group
  border-0
  shadow-none
`;

interface DemoInputHandlerProps {
  question: string;
  setQuestion: (value: string) => void;
  isLoading: boolean;
  isSubmitHovered: boolean;
  setIsSubmitHovered: (value: boolean) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  onSubmit: (question: string) => void;
  freshChat?: boolean;
  onToggleSuggestions?: () => void;
  autoFocus?: boolean;
  size?: 'md' | 'sm';
  hasActiveThinking?: boolean;
}

const DemoInputHandler: React.FC<DemoInputHandlerProps> = ({
  question,
  setQuestion,
  isLoading,
  isSubmitHovered,
  setIsSubmitHovered,
  inputRef,
  onSubmit,
  freshChat = false,
  onToggleSuggestions,
  autoFocus = false,
  size = 'md',
  hasActiveThinking = false,
}) => {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ICP toggle state
  const [isICPMode, setIsICPMode] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState('');

  // Auto-fill ICP query when toggle is enabled
  useEffect(() => {
    if (isICPMode) {
      // Always generate ICP query when in ICP mode
      const websiteText = websiteUrl.trim() || '[your website]';
      const icpQuery = `Find job opportunities for companies similar to ${websiteText}. Analyze their ideal customer profile and identify hiring managers at matching companies.`;
      setQuestion(icpQuery);
    } else if (
      !isICPMode &&
      question.includes('Find job opportunities for companies similar to')
    ) {
      // Clear auto-filled query when toggle is disabled
      setQuestion('');
    }
  }, [isICPMode, websiteUrl, setQuestion, question]);

  // Auto focus functionality
  useEffect(() => {
    if (autoFocus && inputRef.current && freshChat) {
      inputRef.current.focus();
    }
  }, [autoFocus, freshChat, inputRef]);

  // Auto-populate from query parameter
  useEffect(() => {
    const queryParam = searchParams.get('query');

    // Simple approach: if there's a query param and we're on fresh chat, populate it
    if (queryParam && freshChat) {
      setQuestion(queryParam);

      // Clear the query parameter after using it
      setTimeout(() => {
        const newParams = new URLSearchParams(searchParams.toString());
        newParams.delete('query');
        const newUrl = newParams.toString() ? `/?${newParams.toString()}` : '/';
        router.replace(newUrl, { scroll: false });
      }, 100);
    }
  }, [searchParams, freshChat, setQuestion, router]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (question.trim()) {
        onSubmit(question);
      }
    }
  };

  const handleSubmit = () => {
    if (question.trim()) {
      onSubmit(question);
    }
  };

  const handleSuggestionsClick = () => {
    if (onToggleSuggestions) {
      onToggleSuggestions();
    }
  };

  const isDisabled = isLoading || (!freshChat && !hasActiveThinking);

  // ICP mode shows a completely different input layout

  return (
    <>
      {/* ICP Mode - Complete Input Replacement */}
      {isICPMode && freshChat ? (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-3"
        >
          {/* Connected ICP Input Section */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4">
            {/* Header */}
            <div className="flex items-center gap-2">
              <LuTarget className="w-4 h-4 text-accent" />
              <Label className="text-sm font-medium text-accent">
                ICP Analysis
              </Label>
            </div>

            {/* Website URL Input */}
            <div className="space-y-2">
              <div className="relative">
                <LuGlobe className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  id="website-url"
                  type="url"
                  placeholder="https://your-company.com"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && websiteUrl.trim()) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  className="pl-10 bg-white border-gray-200 focus-visible:ring-accent/20 focus-visible:border-accent"
                  autoFocus
                />
              </div>
            </div>

            {/* Generated Query Preview */}
            <div className="space-y-2">
              <div className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 text-sm min-h-[60px] flex items-center">
                <span
                  className={websiteUrl ? 'text-gray-600' : 'text-gray-500'}
                >
                  {question ||
                    `Find job opportunities for companies similar to ${websiteUrl || '[your website]'}. Analyze their ideal customer profile and identify hiring managers at matching companies.`}
                </span>
              </div>
            </div>
          </div>

          {/* Submit Section */}
          <div className="bg-white border border-gray-200 rounded-xl px-2 pb-2 pt-2">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                {/* ICP Mode Toggle - Switch back to normal */}
                <RippleButton
                  onClick={() => setIsICPMode(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-all border-0 shadow-none h-auto bg-accent text-white hover:bg-accent/90"
                  whileHover={{ scale: 1 }}
                  whileTap={{ scale: 1 }}
                >
                  <LuTarget className="w-4 h-4" />
                  <span className="text-sm font-medium">ICP</span>
                </RippleButton>

                {/* Suggestions pill */}
                <RippleButton
                  onClick={handleSuggestionsClick}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 text-white rounded-full text-xs hover:bg-black transition-colors border-0 shadow-none h-auto"
                  whileHover={{ scale: 1 }}
                  whileTap={{ scale: 1 }}
                >
                  <span className="text-sm text-white">Suggestions</span>
                  <LuArrowUpRight className="w-5 h-5 text-white" />
                </RippleButton>
              </div>

              <SubmitButton
                onClick={isLoading ? undefined : handleSubmit}
                onMouseEnter={() => setIsSubmitHovered(true)}
                onMouseLeave={() => setIsSubmitHovered(false)}
                className={`${isDisabled || !websiteUrl ? 'opacity-50 cursor-not-allowed' : ''}`}
                disabled={isDisabled || !websiteUrl}
                title={
                  websiteUrl
                    ? 'Run ICP Analysis workflow'
                    : 'Enter website URL first'
                }
              >
                {isLoading ? (
                  isSubmitHovered ? (
                    <LuSquare className="w-5 h-5" />
                  ) : (
                    <div className="w-5 h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                  )
                ) : (
                  <LuArrowUp className="w-6 h-6" />
                )}
              </SubmitButton>
            </div>
          </div>
        </motion.div>
      ) : (
        // Normal Mode - Regular textarea
        <>
          <TextAreaWrapper>
            <QuestionInput
              ref={inputRef}
              value={question}
              className={size === 'sm' ? 'h-16' : 'h-24'}
              style={{
                resize: 'none',
                outline: 'none',
                border: 'none',
                boxShadow: 'none',
              }}
              disabled={isDisabled}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                setQuestion(e.target.value)
              }
              onKeyDown={handleKeyDown}
              placeholder={
                freshChat
                  ? 'Ask Endflow to create a list of all jobs that...'
                  : hasActiveThinking
                    ? 'Processing your request...'
                    : 'Chat is disabled for now.'
              }
            />
            <div className="px-2 pb-2 flex justify-between">
              {/* Left side: ICP toggle and suggestions */}
              <div className="flex items-center gap-2">
                {/* ICP Mode Toggle */}
                {freshChat && (
                  <RippleButton
                    onClick={() => setIsICPMode(!isICPMode)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-all border-0 shadow-none h-auto ${
                      isICPMode
                        ? 'bg-accent text-white hover:bg-accent/90'
                        : 'bg-accent/10 text-accent hover:bg-accent/20'
                    }`}
                    whileHover={{ scale: 1 }}
                    whileTap={{ scale: 1 }}
                  >
                    <LuTarget className="w-4 h-4" />
                    <span className="text-sm font-medium">ICP</span>
                  </RippleButton>
                )}

                {/* Suggestions pill */}
                {freshChat && (
                  <RippleButton
                    onClick={handleSuggestionsClick}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 text-white rounded-full text-xs hover:bg-black transition-colors border-0 shadow-none h-auto"
                    whileHover={{ scale: 1 }}
                    whileTap={{ scale: 1 }}
                  >
                    <span className="text-sm text-white">Suggestions</span>
                    <LuArrowUpRight className="w-5 h-5 text-white" />
                  </RippleButton>
                )}
              </div>

              <SubmitButton
                onClick={isLoading ? undefined : handleSubmit}
                onMouseEnter={() => setIsSubmitHovered(true)}
                onMouseLeave={() => setIsSubmitHovered(false)}
                className={isDisabled ? 'opacity-50 cursor-not-allowed' : ''}
                title="Submit query"
              >
                {isLoading ? (
                  isSubmitHovered ? (
                    <LuSquare className="w-5 h-5" />
                  ) : (
                    <div className="w-5 h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                  )
                ) : (
                  <LuArrowUp className="w-6 h-6" />
                )}
              </SubmitButton>
            </div>
          </TextAreaWrapper>
        </>
      )}
    </>
  );
};

export default DemoInputHandler;
