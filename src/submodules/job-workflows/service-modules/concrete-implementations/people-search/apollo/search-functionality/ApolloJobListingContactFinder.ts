import z from "zod";
import { getValidRootDomain } from "../../../../../../../common/domain-cleaning/domain-cleaning";
import { waitForMs, mapThenAverage } from "../../../../../../../common/general-helpers";
import { HttpStatus } from "../../../../../../../common/HttpStatus";
import { Result, failure, success } from "../../../../../../../common/Result";
import { RotatingSelector } from "../../../../../../../common/RotatingSelector";
import { SimpleApiResponse } from "../../../../../../../common/SimpleApiResponse";
import { LLMImpl } from "../../../../../../../service-modules/llm-interface";
import { NotifierImpl } from "../../../../../../../service-modules/notifier-interface";
import { ApolloPerson, ApolloSearchResponse } from "../apollo-api-types";
import { ProcessedApolloSearchResponse, AnalyzedApolloContact } from "../processing-and-analysis-types";
import { ApolloApiKeyConfig, loadApolloApiKeys } from "../apollo-key-config";
import { ApolloSearchConfig, FullApolloSearchRequest } from "../search-config-types";
import { JobPosting, SmartSearchRequest } from "../../../../people-search-interface";
import { intelligentlySelectGoodContactMatchDistribution } from "./contact-distribution-selection";
import { formattedSecondsElapsedSince } from "../../../../../../../common/date-helpers";
import { analyzeAndScoreApolloPeopleForJob } from "./analysis-and-scoring";
import { generateApolloSearchCriteriaUsingAI } from "./generate-search-criteria";

/**
 * Represents the full Apollo API search payload structure.
 * Fields are optional to allow proper removal of empty arrays before sending to Apollo API.
 */
interface FullStructuredApolloSearch {
  person_titles?: string[];
  person_seniorities?: string[];
  person_locations?: string[];
  q_organization_domains_list?: string[];
  per_page: number;
  page: number;
  include_similar_titles: boolean;
}

type ApolloSearchFailure =
  | {
      reason: "key-issue";
      apiKey: ApolloApiKeyConfig;
      apolloError: string;
      originalPayload: Record<string, any>;
      responseCode: number | null;
    }
  | {
      reason: "temporary-server-issue";
      apiKey: ApolloApiKeyConfig;
      apolloError: string;
      originalPayload: Record<string, any>;
      responseCode: number | null;
    }
  | {
      reason: "rate-limit" | "other";
      errorMessage: string;
    }
  | {
      reason: "no-keys-available";
    };

export interface FullSearchResult {
  searchResponse: ProcessedApolloSearchResponse;
  generatedSearchCriteria: ApolloSearchConfig;
}

/**
 * NOTE: This search implementation curently assumes that, for a given job listing, we are trying to find
 * employees from the hiring company that a hiring manager is most likely to find success by contacting.
 * 
 * **It doesn't make an attempt to find or select other types of contacts or people at the company.** If you need
 * functionality like that, you'll have to modify this implementation.
 */
export class ApolloJobListingContactFinder {
  private apolloApiKeys: RotatingSelector<ApolloApiKeyConfig>;

  constructor(
    private llmImpl: LLMImpl,
    private notifier: NotifierImpl
  ) {
    this.apolloApiKeys = new RotatingSelector(loadApolloApiKeys());
  }

  private handleSearchErrorApiKeyIssue(
    apiKey: ApolloApiKeyConfig,
    responseCode: number | null,
    apolloError: string,
    originalPayload: Record<string, any>
  ): void {
    this.apolloApiKeys.removeIfPresent(apiKey);
    try {
      const message: string = `Issue with API key ${
        apiKey.details
      }: (HTTP code ${responseCode || "unknown"}) ${
        apolloError
      }\n\nPayload: ${JSON.stringify(
        originalPayload,
        null,
        2
      )}`;

      console.error(message);

      this.notifier.fireNotificationIfInsideThreshold(
        `apollo-api-key-issue:${apiKey.details}`,
        {
          minutes: 30,
        },
        message
      );
    } catch (error) {
      console.error(
        "Error firing slack notification for apollo-api-key-issue"
      );
    }
  }

  /**
   * @returns null if the loop should continue, or SimpleApiResponse if the loop should exit with an error
   */
  private async _handleSearchLoopSearchError(
    searchError: ApolloSearchFailure
  ): Promise<SimpleApiResponse | null> {
    switch (searchError.reason) {
      case "temporary-server-issue": {
        console.warn(
          `⚠️  Apollo API returned 422 error (temporary server issue): ${searchError.apolloError}. Waiting 5 seconds before retry...`
        );
        await waitForMs(5000);
        return null;
      }
      case "key-issue": {
        this.handleSearchErrorApiKeyIssue(
          searchError.apiKey,
          searchError.responseCode,
          searchError.apolloError,
          searchError.originalPayload
        );
        return null;
      }
      case "rate-limit":
        await waitForMs(500);
        return null;
      case "no-keys-available": {
        try {
          this.notifier.fireNotificationIfInsideThreshold(
            "apollo-api-keys-exhausted",
            {
              minutes: 30,
            },
            "No more Apollo API keys are available. Please rotate in some keys."
          );
        } catch (error) {
          console.error(
            "Error firing slack notification for apollo-api-keys-exhausted"
          );
        }

        return {
          message:
            "We are unable to handle your request at this time. Please try again later.",
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        };
      }
      case "other": {
        return {
          message:
            "Find people search failed. Please try again in a few moments.",
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        };
      }
    }
  }

  private async doSearchWithApolloPayload(
    apolloPayload: Record<string, any>
  ): Promise<Result<ApolloPerson[], ApolloSearchFailure>> {
    // TODO: Select from a rotating queue? The current implementation tries to use a key until it has no more credits.
    // Not sure which is better.
    const apiKey = this.apolloApiKeys.getNext();

    if (!apiKey) {
      return failure({
        reason: "no-keys-available",
      });
    }

    const headers = {
      "X-API-Key": apiKey.key,
      "Content-Type": "application/json",
      "Accept-Language": "en-US",
    };

    console.log(`🔍 Searching Apollo with API key index: ${apiKey.details}`);
    // console.log(`📋 Apollo payload: ${JSON.stringify(apolloPayload, null, 2)}`);

    try {
      const response = await fetch(
        "https://api.apollo.io/api/v1/mixed_people/search",
        {
          method: "POST",
          headers,
          body: JSON.stringify(apolloPayload),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        if (response.status === 429) {
          return failure({
            reason: "rate-limit",
            errorMessage: errorText,
          });
        }

        // Check if this is a 422 error which indicates temporary server issues
        if (response.status === 422) {
          return failure({
            reason: "temporary-server-issue",
            apiKey: apiKey,
            apolloError: errorText,
            originalPayload: apolloPayload,
            responseCode: response.status,
          });
        }

        // For other errors, assume they are due to invalid API keys. They don't document the status
        // code for "out of credits".
        return failure({
          reason: "key-issue",
          apiKey: apiKey,
          apolloError: errorText,
          originalPayload: apolloPayload,
          responseCode: response.status,
        });
      }

      const data = (await response.json()) as ApolloSearchResponse;
      const people = data.people || [];
      const pagination = data.pagination || {};
      const totalResults = pagination.total_entries || 0;

      console.log(
        `📊 Found ${people.length} people from Apollo (total available: ${totalResults})`
      );

      // Log some details about the first few people found
      if (people.length > 0) {
        console.log("👥 Sample contacts found:");
        people.slice(0, 3).forEach((person, i) => {
          const name = person.name || "Unknown";
          const title = person.title || "Unknown";
          const company = person.organization?.name || "Unknown";
          console.log(`   ${i + 1}. ${name} - ${title} at ${company}`);
        });
      }

      return success(people);
    } catch (error) {
      console.error("Failed to search Apollo: ", error);
      return failure({
        reason: "other",
        errorMessage: (error as Error).message,
      });
    }
  }

  private async _executeSearchLoop(
    apolloPayload: FullStructuredApolloSearch
  ): Promise<Result<ApolloPerson[], SimpleApiResponse>> {
    while (true) {
      if (this.apolloApiKeys.size() === 0) {
        try {
          this.notifier.fireNotificationIfInsideThreshold(
            "apollo-api-keys-exhausted",
            {
              minutes: 30,
            },
            "No more Apollo API keys are available. Please rotate in some keys."
          );
        } catch (error) {
          console.error(
            "Error firing slack notification for apollo-api-keys-exhausted"
          );
        }

        return failure({
          message:
            "We are unable to handle your request at this time. Please try again later.",
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        });
      }

      const { data: searchResult, error: searchError } =
        await this.doSearchWithApolloPayload(apolloPayload);

      if (searchResult !== null) {
        console.log("SEARCH SUCCEEDED");
        return success(searchResult);
      }

      if (searchError) {
        const errorResponse = await this._handleSearchLoopSearchError(searchError);
        if (errorResponse) {
          return failure(errorResponse);
        }
        continue;
      }
    }

  }

  /**
   * Search Apollo API for people - matches working n8n workflow exactly
   * Equivalent to Python's apollo_people_search method
   */
  async apolloPeopleSearch(
    request: FullApolloSearchRequest
  ): Promise<Result<ApolloPerson[], SimpleApiResponse>> {
    function cleanArray(arr: string[]): string[] {
      if (!arr || !Array.isArray(arr)) return [];
      return arr
        .map(cleanString)
        .filter((item) => !!item);
    };

    function cleanString(s: string): string {
      return s ? s.trim() : "";
    };

    const companyDomain: string | null = getValidRootDomain(
      cleanString(request.job_posting.company_domain)
    );

    if (!companyDomain) {
      return failure({
        message: `Invalid or missing company domain "${request.job_posting.company_domain}"`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const apolloPayload: FullStructuredApolloSearch = {
      person_titles: cleanArray(request.apollo_search.person_titles),
      person_seniorities: cleanArray(request.apollo_search.person_seniorities),
      person_locations: cleanArray(request.apollo_search.locations.person_locations || []),
      q_organization_domains_list: [companyDomain],
      per_page: Math.min(request.search_config.max_results_per_page, 100), // Apollo max is 100
      page: request.search_config.page,
      include_similar_titles: true,
    };

    // console.log(JSON.stringify(apolloPayload, null, 2));

    // IMPORTANT! We need to remove keys containing empty arrays in order
    // to avoid apollo search issues. When apollo encounters an empty array,
    // 
    for (const key of Object.keys(apolloPayload)) {
      const typedKey = key as keyof FullStructuredApolloSearch;
      if (
        Array.isArray(apolloPayload[typedKey]) &&
        apolloPayload[typedKey]?.length === 0
      ) {
        delete apolloPayload[typedKey];
      }
    }

    return this._executeSearchLoop(apolloPayload);
  }

  /**
   * Core handler for simple Apollo search logic that can be used independently
   * Takes a SmartSearchRequest and returns SearchResponse or error
   */
  async handleSimpleApolloSearch(
    smartRequest: SmartSearchRequest
  ): Promise<Result<FullSearchResult, SimpleApiResponse>> {
    const startTime = new Date();

    try {
      console.log(
        `🚀 Starting simplified search for: ${smartRequest.job_posting.title} at ${smartRequest.job_posting.company_domain}`
      );

      const searchCriteria: ApolloSearchConfig = await generateApolloSearchCriteriaUsingAI(
        this.llmImpl,
        smartRequest.job_posting
      );

      const fullSearchRequest: FullApolloSearchRequest = {
        ...smartRequest,
        apollo_search: searchCriteria,
      };

      // console.log(
      //   JSON.stringify({ fullSearchRequest: searchRequest }, null, 2)
      // );

      // Step 1: Search Apollo API
      const { data: people, error: searchError } =
        await this.apolloPeopleSearch(fullSearchRequest);

      if (searchError) {
        return failure(searchError);
      }

      if (!people || people.length === 0) {
        const { secondsAsNumber: executionTimeSeconds } = formattedSecondsElapsedSince(startTime);

        return success({
          generatedSearchCriteria: searchCriteria,
          searchResponse: {
            selected_contacts: [],
            all_analyzed_contacts: [],
            selection_summary: {
              total_contacts_analyzed: 0,
              contacts_worth_contacting: 0,
              contacts_not_worth_contacting: 0,
              hiring_managers_selected: 0,
              talent_acquisition_selected: 0,
              executives_selected: 0,
              hr_generalists_selected: 0,
              total_selected: 0,
              average_score_selected: 0,
              average_score_all: 0,
              selection_timestamp: new Date().toISOString(),
            },
            execution_time_seconds: executionTimeSeconds,
          },
        });
      }

      const scoredContacts: AnalyzedApolloContact[] = await analyzeAndScoreApolloPeopleForJob(
        this.llmImpl,
        people,
        smartRequest.job_posting
      );

      const results: ProcessedApolloSearchResponse = intelligentlySelectGoodContactMatchDistribution(
        scoredContacts,
        smartRequest.search_config.relevance_threshold
      );

      const {
        secondsAsNumber: executionTimeSeconds,
        secondsAsString: executionTimeString,
      } = formattedSecondsElapsedSince(startTime);

      results.execution_time_seconds = executionTimeSeconds;
      console.log(`⚡ Total execution time: ${executionTimeString}s`);

      return success({
        generatedSearchCriteria: searchCriteria,
        searchResponse: results,
      });
    } catch (error) {
      const {
        secondsAsString: executionTimeString,
      } = formattedSecondsElapsedSince(startTime);
      console.log(`❌ Error after ${executionTimeString}s: ${(error as Error).stack}`);

      // It's fine to show the error message now that this service is not public-facing.
      const errorMessage: string = error instanceof Error ? error.message : "Unknown error";

      return failure({
        message: `Find people search failed with error: ${errorMessage}`,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      });
    }
  }
}
