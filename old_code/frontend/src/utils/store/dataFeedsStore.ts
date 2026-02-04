import { create } from 'zustand';
import { JobApiResponse } from '@/components/table/entities/jobs';

interface DataFeed {
  id: string;
  user_input: string;
  summary?: string; // Added summary field
  created_at?: string;
  isOptimistic?: boolean; // Flag for optimistic updates
  isNew?: boolean; // Flag for new feeds that need processing
  isAdvanced?: boolean; // Flag for advanced flow feeds
  [key: string]: any;
}

interface DataFeedsStore {
  feeds: DataFeed[];
  isLoading: boolean;
  error: string | null;
  currentFeedId: string | null;

  // Actions
  setFeeds: (feeds: DataFeed[]) => void;
  addFeedOptimistically: (userInput: string, tempId: string) => void;
  updateFeedWithSummary: (tempId: string, apiResponse: JobApiResponse) => void;
  setCurrentFeedId: (feedId: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  fetchFeeds: (workspaceId: number, token: string) => Promise<void>;
}

const useDataFeedsStore = create<DataFeedsStore>((set, get) => ({
  feeds: [],
  isLoading: false,
  error: null,
  currentFeedId: null,

  setFeeds: (feeds) => set({ feeds, error: null }),

  addFeedOptimistically: (userInput, tempId) => {
    const newFeed: DataFeed = {
      id: tempId,
      user_input: userInput,
      created_at: new Date().toISOString(),
      isOptimistic: true,
    };

    set((state) => ({
      feeds: [newFeed, ...state.feeds], // Add to beginning for newest first
    }));
  },

  updateFeedWithSummary: (tempId, apiResponse) => {
    set((state) => ({
      feeds: state.feeds.map((feed) =>
        feed.id === tempId
          ? {
              ...feed,
              id: String(apiResponse.id),
              summary: apiResponse.summary,
              isOptimistic: false,
            }
          : feed
      ),
      currentFeedId: String(apiResponse.id), // Set as current when updated
    }));
  },

  setCurrentFeedId: (feedId) => set({ currentFeedId: feedId }),

  setLoading: (isLoading) => set({ isLoading }),

  setError: (error) => set({ error }),

  fetchFeeds: async (workspaceId: number, token: string) => {
    const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
    console.log(
      '🔍 DataFeedsStore: fetchFeeds called with workspace:',
      workspaceId,
      'token:',
      token.substring(0, 20) + '...'
    );

    try {
      set({ isLoading: true, error: null });
      console.log('🔍 DataFeedsStore: Set loading=true, making API call...');

      const url = `${API_BASE_URL}/v1/w/${workspaceId}/data-feeds`;
      console.log('🔍 DataFeedsStore: Fetching from URL:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      console.log('🔍 DataFeedsStore: Response status:', response.status);

      if (!response.ok) {
        throw new Error(`Failed to fetch data feeds: ${response.status}`);
      }

      const data = await response.json();
      console.log('✅ DataFeedsStore: Data feeds response:', data);
      console.log('✅ DataFeedsStore: Number of feeds received:', data.length);

      set({ feeds: data, isLoading: false });
      console.log('✅ DataFeedsStore: Feeds set in store');
    } catch (error) {
      console.error('❌ DataFeedsStore: Error fetching data feeds:', error);
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch feeds',
        isLoading: false,
        feeds: [], // Keep empty on error or preserve existing?
      });
    }
  },
}));

export default useDataFeedsStore;
