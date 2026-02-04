import { mapThenAverage, fillIntoListUsing } from "../../../../../../../common/general-helpers";
import { AnalyzedApolloContact, ProcessedApolloSearchResponse, ApolloSelectionSummary, ApolloContactType } from "../processing-and-analysis-types";
import { SelectionStatus } from '../../../../people-search-interface';

function sortByScoreDescending(contacts: AnalyzedApolloContact[]): AnalyzedApolloContact[] {
  return contacts.sort((a, b) =>
    (b.ai_analysis?.overall_score || 0) - (a.ai_analysis?.overall_score || 0));
}

interface MatchSplit {
  goodMatches: AnalyzedApolloContact[];
  poorMatches: AnalyzedApolloContact[];
}

function splitListByMatchRelevance(relevanceThreshold: number, contacts: AnalyzedApolloContact[]): MatchSplit {
  const result: MatchSplit = {
    goodMatches: [],
    poorMatches: [],
  };

  for (const contact of sortByScoreDescending(contacts)) {
    const doesScoreMeetThreshold: boolean = (contact.ai_analysis?.overall_score || 0) >= relevanceThreshold;

    if (doesScoreMeetThreshold && contact.ai_analysis?.is_worth_contacting) {
      result.goodMatches.push(contact);
    } else {
      result.poorMatches.push(contact);
    }
  }

  return result;
}

interface CategorizedContactLists {
  hiringManagers: AnalyzedApolloContact[];
  talentAcq: AnalyzedApolloContact[];
  executives: AnalyzedApolloContact[];
  hrGeneralists: AnalyzedApolloContact[];
  others: AnalyzedApolloContact[];
}

function selectListByContactType(
  categorizedContacts: CategorizedContactLists,
  contactType: ApolloContactType | null
): AnalyzedApolloContact[] {
  if (!contactType) {
    return categorizedContacts.others;
  }

  switch (contactType) {
    case 'hiring_manager':
      return categorizedContacts.hiringManagers;
    case 'talent_acquisition':
      return categorizedContacts.talentAcq;
    case 'executive':
      return categorizedContacts.executives;
    case 'hr_generalist':
      return categorizedContacts.hrGeneralists;
    default:
      return categorizedContacts.others;
  }
}

/**
 * Assumes the contact list is already sorted. This doesn't change the sort order.
 */
function categorizeContacts(contacts: AnalyzedApolloContact[]): CategorizedContactLists {
  const result: CategorizedContactLists = {
    hiringManagers: [],
    talentAcq: [],
    executives: [],
    hrGeneralists: [],
    others: [],
  };

  for (const contact of contacts) {
    const contactType: ApolloContactType | null = contact.ai_analysis.contact_type;
    selectListByContactType(result, contactType).push(contact);
  }

  return result;
}

/**
 * Returns a good distribution of contacts based on their job type and score. Returns sorted from highest to lowest score.
 * 
 * Make sure to keep the MAX_KEPT_RESULTS_PER_SEARCH constant in sync with the results here, or we
 * risk truncating good results.
 */
function getPrioritizedGoodContacts({
  hiringManagers,
  talentAcq,
  executives,
  hrGeneralists,
  others,
}: CategorizedContactLists): AnalyzedApolloContact[] {
  const selectedContacts: AnalyzedApolloContact[] = [];

  function fillUsing(providerList: AnalyzedApolloContact[], maxSlots: number, maxCapacity: number): void {
    fillIntoListUsing(selectedContacts, providerList, maxSlots, maxCapacity);
  }

  // Priority 1: Top 2-3 hiring managers
  fillUsing(hiringManagers, 3, 3);

  // Priority 2: Top 1-2 talent acquisition
  fillUsing(talentAcq, 2, 5);

  // Priority 3: Fill with executives/HR (up to 6 total)
  fillUsing(
    sortByScoreDescending([...executives, ...hrGeneralists, ...others]),
    6,
    6
  );

  return sortByScoreDescending(selectedContacts);
}


/**
 * 
 * @param allContactsAnalyzed Full list of all analyzed contacts.
 * @param selectedContacts The list of contacts we determined were most relevant and most likely to bring success.
 * @param matchesOverRelevanceThreshold Contacts that were determined to be relevant and worth contacting, but were not selected as the very best matches.
 * @param matchesUnderRelevanceThreshold Contacts that were determined to be irrelevant and not worth contacting.
 * @returns 
 */
function buildSelectionSummary(
  allContactsAnalyzed: AnalyzedApolloContact[],
  selectedContacts: AnalyzedApolloContact[],
  matchesOverRelevanceThreshold: AnalyzedApolloContact[],
  matchesUnderRelevanceThreshold: AnalyzedApolloContact[]
): ApolloSelectionSummary {
  const {
    hiringManagers: selectedHiringManagers,
    talentAcq: selectedTalentAcq,
    executives: selectedExecutives,
    hrGeneralists: selectedHrGeneralists,
    others: _,
  } = categorizeContacts(selectedContacts);

  return {
    total_contacts_analyzed: allContactsAnalyzed.length,
    contacts_worth_contacting: matchesOverRelevanceThreshold.length,
    contacts_not_worth_contacting: matchesUnderRelevanceThreshold.length,
    hiring_managers_selected: selectedHiringManagers.length,
    talent_acquisition_selected: selectedTalentAcq.length,
    executives_selected: selectedExecutives.length,
    hr_generalists_selected: selectedHrGeneralists.length,
    total_selected: selectedContacts.length,
    average_score_selected: mapThenAverage(
      selectedContacts,
      (c) => c.ai_analysis?.overall_score || 0
    ),
    average_score_all: mapThenAverage(
      allContactsAnalyzed,
      (c) => c.ai_analysis?.overall_score || 0
    ),
    selection_timestamp: new Date().toISOString(),
  };
}

interface ContactWithSelectionStatus extends AnalyzedApolloContact {
  selection_status: SelectionStatus;
}

/**
 * This selection function assumes we're trying to find people a hiring manager can contact
 * to fill a specific job position. We assume each contact has already been scored in the
 * context of the job, and that higher scores denote the contacts a hiring manager is most
 * likely to have success with.
 */
export function intelligentlySelectGoodContactMatchDistribution(
  allAnalyzedContacts: AnalyzedApolloContact[],
  relevanceThreshold: number
): ProcessedApolloSearchResponse {
  const { goodMatches, poorMatches } = splitListByMatchRelevance(relevanceThreshold, allAnalyzedContacts);
  const categorizedContacts: CategorizedContactLists = categorizeContacts(goodMatches);
  const selectedContacts: AnalyzedApolloContact[] = getPrioritizedGoodContacts(categorizedContacts);

  // Format selected contacts - KEEP ALL APOLLO DATA
  const selectedContactsWithSelectionStatus: ContactWithSelectionStatus[] = selectedContacts.map((contact) => ({
    ...contact,
    selection_status: "selected" as const,
  }));

  // Format all analyzed contacts (including not selected) - KEEP ALL APOLLO DATA
  const allAnalyzedContactsWithSelectionStatus = allAnalyzedContacts.map((contact) => {
    let selectionStatus: SelectionStatus;

    if (selectedContacts.includes(contact)) {
      selectionStatus = "selected";
    } else if (goodMatches.includes(contact)) {
      selectionStatus = "relevant_but_not_selected";
    } else {
      selectionStatus = "not_worth_contacting";
    }

    return {
      ...contact,
      selection_status: selectionStatus,
    };
  });

  const summary: ApolloSelectionSummary = buildSelectionSummary(
    allAnalyzedContacts,
    selectedContacts,
    goodMatches,
    poorMatches
  );

  console.log(`🎯 Selected ${selectedContacts.length} final contacts`);
  console.log(
    `📈 Average score (selected): ${summary.average_score_selected}`
  );
  console.log(`📊 Average score (all): ${summary.average_score_all}`);

  return {
    selected_contacts: sortByScoreDescending(selectedContactsWithSelectionStatus),
    all_analyzed_contacts: sortByScoreDescending(allAnalyzedContactsWithSelectionStatus),
    selection_summary: summary,
  };
}

