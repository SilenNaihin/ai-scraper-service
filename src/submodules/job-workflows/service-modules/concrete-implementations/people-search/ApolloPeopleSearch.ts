import { HttpStatus } from '../../../../../common/HttpStatus';
import { Result, success, failure } from '../../../../../common/Result';
import { SimpleApiResponse } from '../../../../../common/SimpleApiResponse';
import { LLMImpl } from '../../../../../service-modules/llm-interface';
import { NotifierImpl } from '../../../../../service-modules/notifier-interface';
import {
  FullSearchResult,
  ApolloJobListingContactFinder,
} from './apollo/search-functionality/ApolloJobListingContactFinder';
import { AnalyzedApolloContact } from './apollo/processing-and-analysis-types';
import {
  ProcessedContact,
  ProcessedPeopleSearchResult,
  PeopleSearchImpl,
  isValidProcessedContact,
  SmartSearchRequest,
} from '../../people-search-interface';

const MAX_KEPT_RESULTS_PER_SEARCH = 6;

/**
 * Maps an AnalyzedContact from the search API to the standardized ContactPerson format.
 *
 * Key transformations:
 * - Filters out placeholder emails
 * - Creates full_name with fallback logic
 * - Flattens nested organization data
 * - Converts AI analysis scores to strings
 *
 * @param person - The analyzed contact from Apollo search
 * @param isGoodMatchForCriteria - Whether this contact was a good match for the type of contact we're looking for.
 */
function mapApolloPersonToUniformContact(
  person: AnalyzedApolloContact,
  isGoodMatchForCriteria: boolean = false
): ProcessedContact {
  // Handle email filtering - remove placeholder emails
  let email: string | undefined = undefined;
  if (person.email && person.email !== 'email_not_unlocked@domain.com') {
    email = person.email;
  }

  // Create full_name with fallback logic
  const fullName =
    person.name ||
    `${person.first_name || ''} ${person.last_name || ''}`.trim() ||
    undefined;

  return {
    // Identifiers
    id: person.id,

    // Basic info
    first_name: person.first_name || '',
    last_name: person.last_name || '',
    full_name: fullName || '',

    // Contact info
    linkedin_url: person.linkedin_url || undefined,
    email: email,
    phone: undefined, // Apollo doesn't provide phone numbers

    // Professional info
    title: person.title || undefined,
    headline: person.headline || undefined,
    seniority: person.seniority || undefined,
    company_name: person.organization.name || undefined,
    company_linkedin_url: person.organization.linkedin_url || undefined,

    // Location
    country: person.country || undefined,
    state: person.state || undefined,
    city: person.city || undefined,

    // Media
    profile_pic_url: person.photo_url || undefined,

    // AI Analysis
    confidence_score: person.ai_analysis.overall_score.toString(),
    role_classification: person.ai_analysis.contact_type,
    isGoodMatchForCriteria,
  };
}

function mapAndSelectHighestQualityContacts(
  fullSearchResult: FullSearchResult
): Result<ProcessedPeopleSearchResult, SimpleApiResponse> {
  function condenseToValidProcessedContacts(
    contacts: AnalyzedApolloContact[]
  ): ProcessedContact[] {
    return contacts
      .map((person: AnalyzedApolloContact) =>
        mapApolloPersonToUniformContact(person, false)
      )
      .filter(isValidProcessedContact);
  }

  function sortDescendingByConfidenceScore(
    contacts: ProcessedContact[]
  ): ProcessedContact[] {
    return contacts.sort((a, b) => {
      const scoreA: number = parseFloat(a.confidence_score || '0');
      const scoreB: number = parseFloat(b.confidence_score || '0');
      return scoreB - scoreA;
    });
  }

  const { searchResponse } = fullSearchResult;

  console.log(
    `Processing search results: ${searchResponse.selected_contacts.length} selected, ${searchResponse.all_analyzed_contacts.length} analyzed`
  );

  // Step 1: Map and filter selected contacts (marked as isGoodMatchForCriteria=true)
  const goodContactMatches: ProcessedContact[] =
    sortDescendingByConfidenceScore(
      condenseToValidProcessedContacts(searchResponse.selected_contacts)
    );
  console.log(`Valid selected contacts: ${goodContactMatches.length}`);

  // Step 2: Map and filter all analyzed contacts (marked as isGoodMatchForCriteria=false)
  const allAnalyzedContacts: ProcessedContact[] =
    sortDescendingByConfidenceScore(
      condenseToValidProcessedContacts(searchResponse.all_analyzed_contacts)
    );
  console.log(`Valid analyzed contacts: ${allAnalyzedContacts.length}`);

  // Start by retrieving all the high-quality contacts we found, up to the limit.
  const contactsToPresent: ProcessedContact[] = goodContactMatches.slice(
    0,
    MAX_KEPT_RESULTS_PER_SEARCH
  );

  // If we have fewer than MAX_KEPT_RESULTS_PER_SEARCH, backfill from analyzed contacts
  if (contactsToPresent.length < MAX_KEPT_RESULTS_PER_SEARCH) {
    const neededCount: number =
      MAX_KEPT_RESULTS_PER_SEARCH - contactsToPresent.length;
    const selectedIds = new Set(contactsToPresent.map((c) => c.id));

    const additionalContacts: ProcessedContact[] = allAnalyzedContacts
      .filter((contact) => !selectedIds.has(contact.id)) // Ensure we don't add duplicates
      .slice(0, neededCount);

    contactsToPresent.push(...additionalContacts);
  }

  console.log(`Final processed contacts: ${contactsToPresent.length}`);

  return success({
    contacts: contactsToPresent,
  });
}

/**
 * This only searches for a specific kind of contact.
 * See {@link ApolloJobListingContactFinder} for more information.
 */
export class ApolloPeopleSearch extends PeopleSearchImpl {
  private apolloSearchService: ApolloJobListingContactFinder;

  constructor(llmImpl: LLMImpl, notifier: NotifierImpl) {
    super();
    this.apolloSearchService = new ApolloJobListingContactFinder(
      llmImpl,
      notifier
    );
  }

  async searchForPeople(
    searchRequest: SmartSearchRequest
  ): Promise<Result<ProcessedPeopleSearchResult, SimpleApiResponse>> {
    try {
      console.log(
        `Invoking people search for: ${searchRequest.job_posting.title} at ${searchRequest.job_posting.company_domain}`
      );

      // Call the Apollo search service
      const { data: fullSearchResult, error: searchError } =
        await this.apolloSearchService.handleSimpleApolloSearch(searchRequest);

      // Handle search service errors
      if (searchError) {
        console.error('Search service error:', searchError.message);
        return failure(searchError);
      }

      // Validate that we received data
      if (!fullSearchResult) {
        return failure({
          message: 'Search service returned no data',
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        });
      }

      // Process the search results through our filtering and selection logic
      const processedResult =
        mapAndSelectHighestQualityContacts(fullSearchResult);

      if (processedResult.error) {
        return processedResult;
      }

      console.log(
        `Successfully processed search: ${processedResult.data.contacts.length} contacts ready`
      );

      return processedResult;
    } catch (error) {
      console.error('Unexpected error in searchForPeople:', error);
      return failure({
        message: `People search failed: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      });
    }
  }
}
