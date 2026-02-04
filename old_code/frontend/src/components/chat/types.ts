import { JobApiResponse } from '@/components/table/entities/jobs';

export type ThinkingType =
  | 'loading-data'
  | 'grabbing-data'
  | 'ai-planning'
  | 'ai-enriching'
  | 'figuring-icp'
  | 'applying-ai-filters';

export interface ChatMessage {
  question: string;
  answer: string;
  isComplete: boolean;
  functionCalls?: unknown[];
  showThinking?: boolean;
  showResults?: boolean;
  apiData?: JobApiResponse;
  thinkingType?: ThinkingType;
  hasEnrichments?: boolean;
  isIcpDescription?: boolean;
}
