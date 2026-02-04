import z from "zod";
import { LLMImpl } from "../../../service-modules/llm-interface";
import { ProcessedCrawlResult } from "../crawler";

function makeEvaluationUserPrompt(lookingFor: string, currentProcessedResults: ProcessedCrawlResult[]): string {
  return `
# INSTRUCTIONS

Given a description of what information we're looking for and the current set of extracted information,
the assistant evaluates whether the information gathered so far is sufficient to satisfy the request.

The "looking for" description will contain two sections marked with XML tags:
- <required-information>: Information that is essential and must be found
- <less-important-information>: Information that is nice to have but not critical

The assistant evaluates the sufficiency using a three-level scale based on what information has been gathered:
- Use "MISSING_REQUIRED_INFO" when any required information is still missing
- Use "HAS_ALL_REQUIRED_BUT_INSUFFICIENT_OPTIONAL_INFO" when all required information is present but some less-important information is missing
- Use "HAS_ALL_NEEDED_INFO" when all requested information (both required and less-important) is adequately present

The output must be in strict JSON format: {"sufficiency_level": string, "reasoning": string}, where
"sufficiency_level" is one of the three values above, and "reasoning" provides clear explanation about
what information has been found and what (if anything) is still missing.

# EXAMPLE 1 (MISSING_REQUIRED_INFO)

We are looking for:
"""
<required-information>
- Company name
- Company description
- Primary industry
- Specialties
- Customer base
</required-information>

<less-important-information>
- Headquarters location
- Employee count
- Social media URLs
</less-important-information>
"""

Current extracted information:
"""
- Company name: Acme Corp
- Founded in 2015
- Primary industry: Software
- Headquarters: San Francisco, CA
"""

# EXAMPLE OUTPUT 1
{
  "sufficiency_level": "MISSING_REQUIRED_INFO",
  "reasoning": "We have some required information (company name, primary industry) but are missing critical required fields: company description, specialties, and customer base. These are essential to understanding what the company does and who they serve. Optional information about headquarters has been found."
}

# EXAMPLE 2 (HAS_ALL_REQUIRED_BUT_INSUFFICIENT_OPTIONAL_INFO)

We are looking for:
"""
<required-information>
- Company name
- Company description
- Primary industry
- Specialties
- Customer base
</required-information>

<less-important-information>
- Headquarters location
- Employee count
- Social media URLs
</less-important-information>
"""

Current extracted information:
"""
- Company name: Acme Corp
- Primary industry: Software as a Service (SaaS)
- Description: Provides cloud-based project management tools for enterprise clients
- Specialties: Agile project management, team collaboration, workflow automation
- Target customers: Fortune 500 companies and large enterprises
"""

# EXAMPLE OUTPUT 2
{
  "sufficiency_level": "HAS_ALL_REQUIRED_BUT_INSUFFICIENT_OPTIONAL_INFO",
  "reasoning": "All required information is present: company name, description, industry classification, specialties, and customer base are well-covered. However, we are missing less-important information such as headquarters location, employee count, and social media URLs. The core company profile is complete."
}

# EXAMPLE 3 (HAS_ALL_NEEDED_INFO)

We are looking for:
"""
<required-information>
- Company name
- Company description
- Primary industry
- Specialties
- Customer base
</required-information>

<less-important-information>
- Headquarters location
- Employee count
- Social media URLs
</less-important-information>
"""

Current extracted information:
"""
- Company name: Acme Corp
- Founded in 2015
- Primary industry: Software as a Service (SaaS)
- Description: Provides cloud-based project management tools for enterprise clients
- Specialties: Agile project management, team collaboration, workflow automation
- Target customers: Fortune 500 companies and large enterprises
- Headquarters: San Francisco, CA
- Employee count: 500+ employees
- LinkedIn: linkedin.com/company/acme-corp
- Twitter: twitter.com/acmecorp
"""

# EXAMPLE OUTPUT 3
{
  "sufficiency_level": "HAS_ALL_NEEDED_INFO",
  "reasoning": "Comprehensive coverage of all requested information. All required fields are present (name, description, industry, specialties, customer base) and all less-important fields have also been found (headquarters location, employee count, social media URLs). We have a complete picture of the company."
}

# REAL INPUT

We are looking for:
"""
${lookingFor}
"""

Current extracted information:
"""
${currentProcessedResults.map(r => r.condensedPoints).join('\n\n')}
"""

# REAL OUTPUT
`;
}

export type SufficiencyLevel = "MISSING_REQUIRED_INFO" | "HAS_ALL_REQUIRED_BUT_INSUFFICIENT_OPTIONAL_INFO" | "HAS_ALL_NEEDED_INFO";

interface EvaluationResultSchema {
  sufficiencyLevel: SufficiencyLevel;
  reasoning: string;
}

const EvaluationResultZodSchema = z.object({
  sufficiency_level: z.enum(["MISSING_REQUIRED_INFO", "HAS_ALL_REQUIRED_BUT_INSUFFICIENT_OPTIONAL_INFO", "HAS_ALL_NEEDED_INFO"]),
  reasoning: z.string(),
});

export async function evaluateIfInfoIsSufficient(llmImpl: LLMImpl, lookingFor: string, currentProcessedResults: ProcessedCrawlResult[]): Promise<EvaluationResultSchema> {
  const { sufficiency_level, reasoning } = await llmImpl.doOneShotCompletionToStructuredJson(
    null, 
    makeEvaluationUserPrompt(lookingFor, currentProcessedResults), 
    EvaluationResultZodSchema
  );

  return {
    sufficiencyLevel: sufficiency_level,
    reasoning,
  };
}
