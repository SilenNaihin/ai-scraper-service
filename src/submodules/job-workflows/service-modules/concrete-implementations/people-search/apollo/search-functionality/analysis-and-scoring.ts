import z from "zod";
import { ApolloPerson, ApolloEmploymentHistoryEntry } from "../apollo-api-types";
import { AnalyzedApolloContact, ApolloContactAnalysis } from "../processing-and-analysis-types";
import { JobPosting } from "../../../../people-search-interface";
import { LLMImpl } from "../../../../../../../service-modules/llm-interface";

interface ContactForAI {
  index: number;
  name: string;
  title: string;
  company: string;
  industry: string;
  company_size: string;
  seniority: string;
  is_current: boolean;
  linkedin: string;
}

function mapApolloPeopleForAnalysis(people: ApolloPerson[]): ContactForAI[] {
  return people.map((person, index) => {
    const currentJob: ApolloEmploymentHistoryEntry = person.employment_history?.[0] || {};

    return {
      index,
      name: person.name || "Unknown",
      title: person.title || "Unknown",
      company: person.organization?.name || "Unknown",
      // TODO: Get industry and company size from organization?
      // industry: person.organization?.industry || "",
      // company_size: String(
      //   person.organization?.estimated_num_employees || "Unknown"
      // ),
      seniority: person.seniority || "",
      is_current: currentJob.current || false,
      linkedin: person.linkedin_url || "",
      // TODO: Maybe remove these entirely? They aren't present on the apollo organization
      // data included in the people search response.
      industry: "",
      company_size: "Unknown",
    };
  })
}

const SYSTEM_PROMPT: string = `You are an expert recruiter analyzing multiple contacts for hiring outreach. Score each contact and categorize their role type.

CRITICAL: We want people who HIRE others, not people who DO the job themselves.

For each contact, analyze:
1. HIRING AUTHORITY: Can they make or influence hiring decisions? (0-100)
2. ROLE RELEVANCE: Would they be involved in hiring for this position? (0-100)
3. SENIORITY MATCH: Are they senior enough to make hiring decisions? (0-100)
4. DECISION MAKING POWER: Do they have authority/influence in hiring? (0-100)

IMPORTANT RULES:
- Peers of the role (same job title/level) should score LOW (under 40)
- Only contact people who HIRE, not people who DO the work
- Talent Acquisition/HR roles score HIGH regardless of seniority
- Management roles score HIGH if they manage similar functions

Respond with a JSON array, one object per contact in the same order:
[
{
  "index": 0,
  "overall_score": 0-100,
  "hiring_authority_score": 0-100,
  "role_relevance_score": 0-100,
  "seniority_score": 0-100,
  "decision_power_score": 0-100,
  "contact_type": "hiring_manager/talent_acquisition/hr_generalist/executive/peer_role/other",
  "contact_priority": "high/medium/low",
  "reasoning": "Brief explanation",
  "is_worth_contacting": true/false
}
]`;

function buildUserPrompt(contactsForAI: ContactForAI[], jobPosting: JobPosting): string {
  const contactsText: string = contactsForAI
    .map(
      (contact, i) => `${i + 1}. Name: ${contact.name}
  Title: ${contact.title}
  Company: ${contact.company}
  Industry: ${contact.industry}
  Seniority: ${contact.seniority}
  Currently Active: ${contact.is_current}`
    )
    .join("\n\n");

  return `JOB POSTING TO FILL:
Title: ${jobPosting.title}
Location: ${jobPosting.location}
Description: ${jobPosting.description}

CONTACTS TO ANALYZE:
${contactsText}

Analyze each contact's relevance for hiring decisions for the job posting above. Return scores in the same order as listed.`;
}

/**
 * Enforces the structure of the evaluation responses given for each contact.
 */
const ContactAnalysisSchema = z.object({
  index: z.number(),
  overall_score: z.number(),
  hiring_authority_score: z.number(),
  role_relevance_score: z.number(),
  seniority_score: z.number(),
  decision_power_score: z.number(),
  contact_type: z.enum(['hiring_manager', 'talent_acquisition', 'hr_generalist', 'executive', 'peer_role', 'other']),
  contact_priority: z.enum(['high', 'medium', 'low']),
  reasoning: z.string(),
  is_worth_contacting: z.boolean(),
});

export async function analyzeAndScoreApolloPeopleForJob(
  llmImpl: LLMImpl,
  people: ApolloPerson[],
  jobPosting: JobPosting
): Promise<AnalyzedApolloContact[]> {
  if (people.length === 0) {
    return [];
  }

  const contactsForAI: ContactForAI[] = mapApolloPeopleForAnalysis(people);
  console.log(`🤖 Analyzing ${contactsForAI.length} contacts with AI...`);

  try {
    const aiScores: ApolloContactAnalysis[] = await llmImpl.doOneShotCompletionToStructuredJson(
      SYSTEM_PROMPT,
      buildUserPrompt(contactsForAI, jobPosting),
      z.array(ContactAnalysisSchema)
    );

    // Combine AI scores with full contact data
    const scoredContacts: AnalyzedApolloContact[] = [];
    aiScores.forEach((score: ApolloContactAnalysis) => {
      if (score.index < people.length) {
        scoredContacts.push({
          // NOTE: This relies on the LLM not hallucinating the index. Not great for older LLMs, but newer ones
          // (even GPT 4o-mini) seem to handle this well. 
          // TODO: Try to guarantee that the indices make sense. Maybe have the LLM include the contact name in
          // each analysis entry alongside the index so we have a second frame of reference?
          ...people[score.index],
          ai_analysis: score,
          analysis_timestamp: new Date().toISOString(),
        });
      }
    });

    console.log(
      `✅ AI analysis complete: ${scoredContacts.length} contacts scored`
    );
    return scoredContacts;
  } catch (error) {
    const errorMessage: string = error instanceof Error ? error.message : "Unknown error";
    const message: string = `❌ AI analysis failed: ${errorMessage}`;

    console.error(message);
    throw new Error(message);
  }
}

