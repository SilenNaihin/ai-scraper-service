import { JobApiResponse, AIEnrichment } from '@/components/table/entities/jobs';
import { ChatMessage } from '@/components/chat/types';
import useDataFeedsStore from '@/utils/store/dataFeedsStore';

export interface AdvancedFlowParams {
  feedId: string;
  userInput: string;
  workspaceId: number;
  authToken: string;
  setChatHistory: (messages: ChatMessage[]) => void;
  setCurrentApiData: (data: JobApiResponse | null) => void;
  setEnrichments: (enrichments: AIEnrichment[]) => void;
  setIcpDescription?: (icp: string) => void;
}

export const runAdvancedDemoFlow = async ({
  feedId,
  userInput,
  workspaceId,
  authToken,
  setChatHistory,
  setCurrentApiData,
  setEnrichments,
  setIcpDescription,
}: AdvancedFlowParams): Promise<JobApiResponse> => {
  const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

  try {
    // Stage 1: "Figuring out your ICP" - Persona steps
    const icpMessage: ChatMessage = {
      question: userInput,
      answer: '',
      isComplete: false,
      showThinking: true,
      showResults: false,
      thinkingType: 'figuring-icp',
    };
    setChatHistory([icpMessage]);

    // Step 1: Extract company domain
    console.log('Advanced Flow Step 1: Extracting company domain...');
    const domainResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/extract-company-domain/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          text_to_extract_company_domain_from: userInput,
        }),
      }
    );

    if (!domainResponse.ok) {
      throw new Error(
        `Domain extraction failed with status ${domainResponse.status}`
      );
    }

    const domainData = await domainResponse.json();
    const companyDomain = domainData.company_domain;
    console.log('✅ Company domain extracted:', companyDomain);

    // Step 2: Get website info
    console.log('Advanced Flow Step 2: Getting website info...');
    const websiteResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/get-website-info/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          company_domain: companyDomain,
        }),
      }
    );

    if (!websiteResponse.ok) {
      throw new Error(
        `Website info fetch failed with status ${websiteResponse.status}`
      );
    }

    const websiteData = await websiteResponse.json();
    const websiteContent = websiteData.main_page;
    console.log('✅ Website info retrieved');

    // Step 3: Generate ICP description
    console.log('Advanced Flow Step 3: Generating ICP description...');
    const icpResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/website-info-to-icp-description/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          website_content: websiteContent,
        }),
      }
    );

    if (!icpResponse.ok) {
      throw new Error(
        `ICP description generation failed with status ${icpResponse.status}`
      );
    }

    const icpData = await icpResponse.json();
    console.log('✅ ICP description generated');

    // Step 3.5: Update data feed with combined ICP + user input
    console.log(
      'Advanced Flow Step 3.5: Updating data feed with ICP-enriched prompt...'
    );

    const enrichedPrompt = `${userInput}\n\nContext: ${icpData.icp_description}`;
    console.log('📝 Full enriched prompt:', enrichedPrompt);

    const updateFeedResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/data-feeds/${feedId}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          user_input: enrichedPrompt,
        }),
      }
    );

    if (!updateFeedResponse.ok) {
      throw new Error(
        `Data feed update with ICP failed with status ${updateFeedResponse.status}`
      );
    }

    await updateFeedResponse.json();
    console.log(
      '✅ Data feed updated with ICP-enriched prompt for feed ID:',
      feedId
    );

    // Stage 2: "Figuring out what data to grab" - Filter processing
    const icpCompleteMessage: ChatMessage = {
      question: userInput,
      answer: '',
      isComplete: true,
      showThinking: true,
      showResults: false,
      thinkingType: 'figuring-icp',
    };

    // Store ICP description for use in canonical enrichments
    if (setIcpDescription) {
      setIcpDescription(icpData.icp_description);
    }

    // Add ICP description as a user message from the left
    const icpDescriptionMessage: ChatMessage = {
      question: icpData.icp_description,
      answer: '',
      isComplete: true,
      showThinking: false,
      showResults: false,
      isIcpDescription: true, // Special flag to style differently
    };

    const loadingDataMessage: ChatMessage = {
      question: '',
      answer: '',
      isComplete: false,
      showThinking: true,
      showResults: false,
      thinkingType: 'loading-data',
    };
    setChatHistory([
      icpCompleteMessage,
      icpDescriptionMessage,
      loadingDataMessage,
    ]);

    // Step 4: Process text-to-filters (includes original user input in the data feed)
    console.log('Advanced Flow Step 4: Processing text-to-filters...');
    const filtersResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/text-to-filters-for-data-feed/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          data_feed_id: feedId,
        }),
      }
    );

    if (!filtersResponse.ok) {
      throw new Error(
        `Text-to-filters processing failed with status ${filtersResponse.status}`
      );
    }
    console.log('✅ Text-to-filters processing completed');

    // Step 5: Build summary
    console.log('Advanced Flow Step 5: Building summary...');
    const summaryResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/build-summary/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          data_feed_id: feedId,
        }),
      }
    );

    if (!summaryResponse.ok) {
      throw new Error(
        `Build summary failed with status ${summaryResponse.status}`
      );
    }
    console.log('✅ Build summary completed');

    // Stage 3: "Grabbing relevant data" - Data fetching
    const loadingCompleteMessage: ChatMessage = {
      question: '',
      answer: '',
      isComplete: true,
      showThinking: true,
      showResults: false,
      thinkingType: 'loading-data',
    };

    const grabbingInProgressMessage: ChatMessage = {
      question: '',
      answer: '',
      isComplete: false,
      showThinking: true,
      showResults: false,
      thinkingType: 'grabbing-data',
    };
    setChatHistory([
      icpCompleteMessage,
      icpDescriptionMessage,
      loadingCompleteMessage,
      grabbingInProgressMessage,
    ]);

    // Step 6: Update data feed data
    console.log('Advanced Flow Step 6: Updating data feed data...');
    const dataResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/get-data-feed-content/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          data_feed_id: feedId,
          page_size: 20,
        }),
      }
    );

    if (!dataResponse.ok) {
      throw new Error(
        `Update data feed data failed with status ${dataResponse.status}`
      );
    }
    console.log('✅ Data feed data updated');

    // Step 7: Get final data feed
    console.log('Advanced Flow Step 7: Fetching final data feed...');
    const finalResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/data-feeds/${feedId}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
      }
    );

    if (!finalResponse.ok) {
      throw new Error(
        `Final data feed fetch failed with status ${finalResponse.status}`
      );
    }

    const finalData = await finalResponse.json();
    console.log('✅ Final data feed fetched successfully:', finalData);

    // Update state with the final data
    setCurrentApiData(finalData);

    // Update sidebar with the summary from GET response
    if (finalData.summary) {
      const { feeds, setFeeds } = useDataFeedsStore.getState();
      const updatedFeeds = feeds.map((feed) =>
        feed.id === feedId
          ? {
              ...feed,
              summary: finalData.summary,
              isNew: false,
              isAdvanced: false,
            }
          : feed
      );
      setFeeds(updatedFeeds);
    }

    // Show final chat history with data loaded
    const grabbingCompleteMessage: ChatMessage = {
      question: '',
      answer: '',
      isComplete: true,
      showThinking: true,
      showResults: false,
      thinkingType: 'grabbing-data',
    };

    const dataLoadedMessage: ChatMessage = {
      question: '',
      answer: '',
      isComplete: true,
      showThinking: false,
      showResults: false,
      apiData: finalData,
      hasEnrichments: false,
    };

    setChatHistory([
      icpCompleteMessage,
      icpDescriptionMessage,
      loadingCompleteMessage,
      grabbingCompleteMessage,
      dataLoadedMessage,
    ]);

    // Step 8: Create AI Enrichment Filters with generated competitor prompt
    console.log('Advanced Flow Step 8: Creating AI enrichment filters...');

    // Generate competitor mention prompt using GPT-4
    console.log('Generating competitor analysis prompt...');
    const competitorPromptResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/gpt4/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          prompt: `Based on this ICP description: "${icpData.icp_description}"

Generate a comprehensive competitor analysis prompt that identifies companies that would compete for the same talent or serve similar markets. Include:
1. Types of companies (e.g., "sales automation platforms", "marketing technology companies")  
2. Specific competitor examples (as many as you can think of)
3. Format as: "companies that [description], examples include [list]"

Return a complete prompt that can be used to analyze job postings for competitor mentions. The prompt should instruct to return in this format:
- "Yes, [competitor name], [brief description of why they're a competitor]" if found
- "No" if none mentioned`,
          max_tokens: 300,
          temperature: 0.5,
        }),
      }
    );

    if (!competitorPromptResponse.ok) {
      throw new Error(
        `Competitor prompt generation failed with status ${competitorPromptResponse.status}`
      );
    }

    const competitorPromptResult = await competitorPromptResponse.json();
    const generatedCompetitorPrompt =
      competitorPromptResult.response ||
      'Analyze this job posting and determine if it mentions any competitors to Clay (sales/marketing automation tools like HubSpot, Salesforce, Outreach, Apollo, etc.). Return "Yes, [competitor name], [brief description]" if found, or "No" if none mentioned.';

    console.log('✅ Generated competitor prompt:', generatedCompetitorPrompt);

    // Step 4: Define AI enrichments using the agent_icp workflow
    console.log('Advanced Flow Step 4: Defining AI enrichments...');
    const enrichmentsPrompt = `${userInput}\n\nICP Description: ${icpData.icp_description}`;

    const defineEnrichmentsResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/define-enrichments-for-data-feed/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          data_feed: feedId,
          enrichments_prompt: enrichmentsPrompt,
        }),
      }
    );

    if (!defineEnrichmentsResponse.ok) {
      throw new Error(
        `Enrichments definition failed with status ${defineEnrichmentsResponse.status}`
      );
    }

    const enrichmentsData = await defineEnrichmentsResponse.json();
    const aiEnrichments = enrichmentsData.output.ai_enrichments.map(
      (enr: {
        column_name: string;
        prompt_template: string;
        output_type?: string;
      }) => ({
        column_name: enr.column_name,
        prompt_template: enr.prompt_template,
        data: [],
        output_type: enr.output_type || 'text',
      })
    );

    console.log('✅ AI enrichments defined:', aiEnrichments);
    setEnrichments(aiEnrichments);

    // Step 5: Generate job search filters
    console.log('Advanced Flow Step 5: Generating job search filters...');
    const jobFiltersResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/text-to-filters-for-data-feed/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          data_feed_id: feedId,
          filters_prompt: enrichmentsPrompt,
        }),
      }
    );

    if (!jobFiltersResponse.ok) {
      throw new Error(
        `Filters generation failed with status ${jobFiltersResponse.status}`
      );
    }

    await jobFiltersResponse.json();
    console.log('✅ Job search filters generated');

    // Step 6: Get data feed content (populate with job data)
    console.log('Advanced Flow Step 6: Fetching job data...');
    const getDataResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/get-data-feed-content/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          data_feed_id: feedId,
          page_size: 20,
        }),
      }
    );

    if (!getDataResponse.ok) {
      throw new Error(
        `Data feed content fetch failed with status ${getDataResponse.status}`
      );
    }

    await getDataResponse.json();
    console.log('✅ Job data populated');

    // Step 7: Run AI enrichments
    console.log('Advanced Flow Step 7: Running AI enrichments...');
    const runEnrichmentsResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/run-enrichments/`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          data_feed_id: feedId,
        }),
      }
    );

    if (!runEnrichmentsResponse.ok) {
      throw new Error(
        `Enrichments execution failed with status ${runEnrichmentsResponse.status}`
      );
    }

    await runEnrichmentsResponse.json();
    console.log('✅ AI enrichments completed');

    // Step 8: Get final enriched data
    console.log('Advanced Flow Step 8: Retrieving enriched results...');
    const finalDataResponse = await fetch(
      `${API_BASE_URL}/v1/w/${workspaceId}/data-feeds/${feedId}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
      }
    );

    if (!finalDataResponse.ok) {
      throw new Error(
        `Final data retrieval failed with status ${finalDataResponse.status}`
      );
    }

    const enrichedFinalData = await finalDataResponse.json();
    console.log('✅ Final enriched data retrieved');

    // Step 9: Conditional hiring manager discovery (if any company has ICP score > 80%)
    let hiringManagersFound = false;
    try {
      // Check if any jobs have high ICP fit scores
      const jobs = enrichedFinalData?.data?.results || [];
      const hasHighICPScores = jobs.some(
        (job: { enrichments?: Record<string, string | number> }) => {
          const icpScore = job?.enrichments?.['ICP Fit Score'];
          if (!icpScore) return false;

          // Parse ICP score (handle percentages, decimals, strings)
          const scoreStr = String(icpScore).replace('%', '').trim();
          const scoreNum = parseFloat(scoreStr);
          return !isNaN(scoreNum) && scoreNum > 80;
        }
      );

      if (hasHighICPScores) {
        console.log(
          'Advanced Flow Step 9: High ICP scores found, discovering hiring managers...'
        );

        const hiringManagersResponse = await fetch(
          `${API_BASE_URL}/v1/w/${workspaceId}/tasks/run-wait-result/find-hiring-managers/`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
              data_feed_id: feedId,
              min_icp_score: 80,
              max_contacts_per_company: 3,
              contact_types: ['hiring_manager', 'recruiter', 'hr_director'],
            }),
          }
        );

        if (hiringManagersResponse.ok) {
          const hiringManagersData = await hiringManagersResponse.json();
          hiringManagersFound = hiringManagersData.contacts_selected > 0;
          console.log(
            `✅ Found ${hiringManagersData.contacts_selected} hiring managers`
          );
        } else {
          console.log(
            '⚠️ Hiring managers discovery failed, continuing without contacts'
          );
        }
      } else {
        console.log(
          'ℹ️ No high ICP scores found, skipping hiring manager discovery'
        );
      }
    } catch (error) {
      console.log('⚠️ Error in hiring manager discovery, continuing:', error);
    }

    // Show final message with enrichments available
    const finalMessageWithEnrichments: ChatMessage = {
      question: '',
      answer: '',
      isComplete: true,
      showThinking: false,
      showResults: false,
      apiData: finalData,
      hasEnrichments: true,
    };

    setChatHistory([
      icpCompleteMessage,
      icpDescriptionMessage,
      loadingCompleteMessage,
      grabbingCompleteMessage,
      finalMessageWithEnrichments,
    ]);

    console.log('✅ Agent ICP workflow completed successfully');
    if (hiringManagersFound) {
      console.log(
        '🎯 Bonus: Hiring managers discovered for high-scoring companies!'
      );
    }

    return enrichedFinalData;
  } catch (error) {
    console.error('Error in advanced demo flow:', error);
    throw error;
  }
};
