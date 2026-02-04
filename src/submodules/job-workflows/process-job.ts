import { agenticCrawl, generateSearchQueryFromTemplate } from "../ai-web-crawler/crawler";
import { LLMImpl } from "../../service-modules/llm-interface";
import { JobResult, JobDetailsAttributes } from "../../common/scraper-consumer/scraper-consumer";
import { z } from "zod";
import { EnrichmentDefinitionWithSerpStrategy } from "../text-to-filters/define-enrichments";
import { EnrichmentCache, EnrichmentResult } from "../../enrichment-cache";
import { SerpImpl, SerpResult } from "../../service-modules/serp-interface";
import { Result, success, failure } from "../../common/Result";
import { GeneralErrorValue } from "../../common/GeneralErrorValue";
import { assertThat } from "../../common/assert";
import { ProcessedContact, PeopleSearchImpl, SmartSearchRequest } from "./service-modules/people-search-interface";
import { JsonConvertible, Json } from "../../common/JsonConvertible";
// import { DebugFileWriter } from "../../common/DebugFileWriter";

export type EnrichedCompany = {
  // Required fields
  name: string;
  
  // Optional basic info
  website: string | null;
  linkedinUrl: string | null;
  fullLocation: string | null;
  description: string | null;
  tagline: string | null;
  logoUrl: string | null;
  primaryIndustry: string | null;
  
  // Location fields (used for geocoding resolution)
  headquartersCountry: string | null;
  
  // Employee/size info
  employeeCountExact: number | null;
  companySizeCategory: 
    | "SOLO"
    | "STARTUP"
    | "SMALL"
    | "MIDSIZE"
    | "LARGE"
    | "ENTERPRISE_SMALL"
    | "ENTERPRISE_MEDIUM"
    | "ENTERPRISE_LARGE"
    | "ENTERPRISE_XL"
    | null;
  
  // Company classification
  companyCategory: 
    | "FRANCHISE"
    | null;
  
  /**
   * Dynamic enrichments retrieved for this company.
   * Keys are enrichment names (from EnrichmentDefinition.newColumnName).
   * Values are enrichment results (null means information was not found).
   */
  enrichments: Record<string, EnrichmentResult>;
};

const CompanyDetailsFromCrawler = z.object({
  linkedinUrl: z.string().nullable(),
  fullLocation: z.string().nullable(),
  description: z.string().nullable(),
  tagline: z.string().nullable(),
  logoUrl: z.string().nullable(),
  primaryIndustry: z.string().nullable(),
  headquartersCountry: z.string().nullable(),
  employeeCountExact: z.number().nullable(),
  companyCategory: z.enum([
    "FRANCHISE",
  ]).nullable(),
});

const DomainSelectionResultSchema = z.object({
  domain: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  reasoning: z.string(),
});

// Use ContactPerson from do-find-people - it has all fields we need
type Contact = ProcessedContact;

export class ProcessedJobResultAttributes implements JsonConvertible {
  constructor(
    public job_type: string[] | null,
    public posted_on: Date | null
  ) {}
  
  toJson() {
    return {
      job_type: this.job_type,
      posted_on: this.posted_on?.toISOString() ?? null,
    };
  }
}

export class ProcessedJobResult implements JsonConvertible {
  constructor(
    public title: string,
    public description: string | null,
    public listing_url: string,
    public job_board_urls: string[],
    public company_location: string | null,
    public attributes: ProcessedJobResultAttributes,
    public hiringCompany: EnrichedCompany,
    public contacts: Contact[]
  ) {}
  
  toJson() {
    return {
      title: this.title,
      description: this.description,
      listing_url: this.listing_url,
      job_board_urls: this.job_board_urls,
      company_location: this.company_location,
      attributes: this.attributes.toJson(),
      hiringCompany: this.hiringCompany,
      contacts: this.contacts,
    };
  }
}

/**
 * Builds a SmartSearchRequest from job and enriched company data.
 * This converts our internal job data into the format expected by the Apollo search service.
 */
function buildPeopleSearchRequest(
  job: JobResult,
  enrichedCompany: EnrichedCompany
): SmartSearchRequest {
  return {
    job_posting: {
      title: job.title,
      description: job.description || "",
      company_domain: enrichedCompany.website || job.company_domain || "",
      location: job.company_location || undefined
    },
    search_config: {
      relevance_threshold: 60,
      max_results_per_page: 50,
      page: 1
    },
    metadata: {
      company_name: enrichedCompany.name,
      listing_url: job.listing_url
    }
  };
}

/**
 * Helper function to check if a job enrichment exists in the cache.
 */
function hasCompanyEnrichment(
  cache: EnrichmentCache,
  {company_domain}: JobResult,
  enrichmentName: string
): EnrichmentResult | null {
  if (!company_domain) {
    return null;
  }
  
  return cache.getResult("COMPANY", company_domain, enrichmentName);
}

function transformAttributes(raw: JobDetailsAttributes): ProcessedJobResultAttributes {
  return new ProcessedJobResultAttributes(
    raw.job_type,
    raw.posted_on ? new Date(raw.posted_on) : null
  );
}

export async function processJob(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  enrichmentCache: EnrichmentCache,
  peopleSearchImpl: PeopleSearchImpl,
  job: JobResult,
  plannedEnrichments: EnrichmentDefinitionWithSerpStrategy[]
  // debugWriter?: DebugFileWriter
): Promise<ProcessedJobResult> {
  // Enrich company information first
  const hiringCompany = await enrichCompany(
    llmImpl,
    serpImpl,
    job,
    plannedEnrichments,
    enrichmentCache
    // debugWriter
  );

  // Fetch real contacts using people search
  let contacts: Contact[] = [];
  
  // Only search for people if we have a company domain
  if (hiringCompany.website) {
    const { data: peopleSearchResult, error: peopleSearchError } = 
      await peopleSearchImpl.searchForPeople(buildPeopleSearchRequest(job, hiringCompany));
    
    if (peopleSearchError) {
      console.error(
        `People search failed for ${job.company_name}: ${peopleSearchError.message}`
      );
      // contacts remains empty array
    } else {
      contacts = peopleSearchResult.contacts;
      console.log(`Found ${contacts.length} contacts for ${job.company_name}`);
    }
  } else {
    console.warn(
      `Skipping people search for ${job.company_name} - no company domain available`
    );
  }

  return new ProcessedJobResult(
    job.title,
    job.description,
    job.listing_url,
    job.job_board_urls,
    job.company_location,
    transformAttributes(job.attributes),
    hiringCompany,
    contacts
  );
}


function makeCompanyLookingForPrompt(companyName: string, companyDomain: string): string {
  return `
Comprehensive information about the company "${companyName}" (domain: "${companyDomain}").

<required-information>
- Company name
- Description (what the company does, its business model, products/services offered)
- Specialties (key capabilities, focus areas, or technical expertise)
- Primary industry (the sector or market the company operates in)
- Customers (target customer segments, customer types, or notable clients)
</required-information>

<less-important-information>
- Logo URL
- Employee count
- Headquarters location
- Social networking URLs (LinkedIn, Twitter, etc.)
- Other contextual information about "${companyName}" (founding date, notable achievements, etc.)
</less-important-information>

This does NOT include potentially conflicting information like external job boards, information about other companies
(e.g. competitors), etc.. If you encounter conflicting information, just ignore it. ONLY include information
directly relevant to company "${companyName}".

This should be a general collection of information about the company. The information should be clear and
understandable so I can structure it later.
`;
}

function makeCompanyEnrichmentPrompt(companyName: string, companyDomain: string, fullData: string): string {
  return `
# INSTRUCTIONS

Given information about a company that was collected from web scraping, extract and structure the data
into the specified JSON format:

{
  "linkedinUrl": string | null,        // The company's LinkedIn profile URL (full URL)
  "fullLocation": string | null,       // Full address/location of the company headquarters
  "description": string | null,        // Detailed description of what the company does
  "tagline": string | null,            // Short one-sentence slogan or tagline
  "logoUrl": string | null,            // URL to the company's logo image
  "primaryIndustry": string | null,    // Main industry the company operates in
  "headquartersCountry": string | null, // Country where company headquarters is located
  "employeeCountExact": number | null, // Exact number of employees (must be a number, not a range)
  "companyCategory": "FRANCHISE" | null // Set to "FRANCHISE" ONLY if the company itself IS a franchise business, otherwise null
}

**ALWAYS output only the valid JSON.** If any field cannot be
determined from the provided information, return null for that field.

**Important Notes:**
- For "employeeCountExact": Only include if an exact number is given (e.g., "50 employees"). Do NOT guess or use ranges.
- For "companyCategory": Set to "FRANCHISE" only if the information explicitly states the company IS a franchise.
  Do NOT set this if the company simply works with franchises or provides services to franchises.
- Return null for any field where information is not available or unclear.

## EXAMPLE 1 (ESTABLISHED COMPANY)

Company: TechVision Solutions (domain: techvisionsolutions.com)

Crawled information:
"""
- Company name: TechVision Solutions
- Founded in 2010
- Headquarters: 1234 Innovation Drive, San Francisco, CA 94105, USA
- Primary industry: Enterprise Software / SaaS
- Description: Leading provider of cloud-based data analytics and business intelligence platforms for Fortune 500 companies
- Tagline: "Transforming data into actionable insights"
- Specializes in real-time analytics, machine learning integration, and predictive modeling
- Target customers: Large enterprises and Fortune 500 companies
- Employee count: 850 employees
- LinkedIn: https://www.linkedin.com/company/techvision-solutions
- Logo available at: https://techvisionsolutions.com/assets/logo.png
- Offices in San Francisco, New York, London, and Tokyo
- Annual revenue: $120M (2023)
"""

## EXAMPLE OUTPUT 1
{
  "linkedinUrl": "https://www.linkedin.com/company/techvision-solutions",
  "fullLocation": "1234 Innovation Drive, San Francisco, CA 94105, USA",
  "description": "Leading provider of cloud-based data analytics and business intelligence platforms for Fortune 500 companies, specializing in real-time analytics, machine learning integration, and predictive modeling",
  "tagline": "Transforming data into actionable insights",
  "logoUrl": "https://techvisionsolutions.com/assets/logo.png",
  "primaryIndustry": "Enterprise Software / SaaS",
  "headquartersCountry": "USA",
  "employeeCountExact": 850,
  "companyCategory": null
}

## EXAMPLE 2 (STARTUP WITH LIMITED INFO)

Company: GreenLeaf AI (domain: greenleaf-ai.com)

Crawled information:
"""
- Company: GreenLeaf AI
- Industry: Artificial Intelligence for Agriculture
- Small startup based in Austin, Texas
- Focus on AI-powered crop monitoring solutions
- Website mentions "small team of dedicated engineers"
"""

## EXAMPLE OUTPUT 2
{
  "linkedinUrl": null,
  "fullLocation": "Austin, Texas",
  "description": "Startup focused on AI-powered crop monitoring solutions for agriculture",
  "tagline": null,
  "logoUrl": null,
  "primaryIndustry": "Artificial Intelligence for Agriculture",
  "headquartersCountry": "USA",
  "employeeCountExact": null,
  "companyCategory": null
}

## REAL INPUT

Company: ${companyName} (domain: ${companyDomain})

Crawled information:
"""
${fullData}
"""

## REAL OUTPUT
{
`;
}

function makeDomainSelectionUserPrompt(
  companyName: string,
  serpResults: SerpResult[]
): string {
  const formattedResults = serpResults.map(({ url, snippet }) => ({
    url,
    snippet
  }));

  return `
# INSTRUCTIONS

Given a company name and a set of search results, the assistant identifies the official company website
domain. The assistant analyzes the URLs and snippets to determine which domain represents the company's
primary website, excluding job boards (linkedin.com, indeed.com, glassdoor.com), social media platforms
(twitter.com, facebook.com), information aggregators (wikipedia.org, crunchbase.com), and news sites.

The output must be in strict JSON format: {"domain": string | null, "confidence": number, "reasoning": string},
where "domain" is the official website domain (or null if it cannot be determined), "confidence" is a score
from 0.0 to 1.0 indicating certainty, and "reasoning" explains the selection. Confidence should be high (0.9-1.0)
when snippets clearly indicate an official site, moderate (0.7-0.89) when the domain is likely official based on
URL and context, and low (below 0.7) when results are ambiguous or no official site is found.

# EXAMPLE 1 (HIGH CONFIDENCE)

Company name:
"""
Stripe
"""

Search results:
"""
[
  {
    "url": "https://stripe.com",
    "snippet": "Stripe: Financial infrastructure for the internet. Millions of companies use Stripe to accept payments, send payouts, and manage their business online."
  },
  {
    "url": "https://www.linkedin.com/company/stripe",
    "snippet": "Stripe | LinkedIn. Follow Stripe to stay up to date with news and jobs."
  },
  {
    "url": "https://stripe.com/about",
    "snippet": "About Stripe - Learn about our mission to increase the GDP of the internet."
  }
]
"""

# EXAMPLE OUTPUT 1
{
  "domain": "stripe.com",
  "confidence": 0.95,
  "reasoning": "Multiple search results point to stripe.com as the official site with clear company-owned content describing their payment infrastructure services. LinkedIn result excluded as it is a job board."
}

# EXAMPLE 2 (AMBIGUOUS)

Company name:
"""
Acme
"""

Search results:
"""
[
  {
    "url": "https://www.acmecorp.com",
    "snippet": "Acme Corporation - Manufacturing solutions since 1950."
  },
  {
    "url": "https://acme-tools.com",
    "snippet": "Acme Tools - Your source for power tools and equipment."
  },
  {
    "url": "https://acmesoftware.io",
    "snippet": "Acme Software - Cloud-based project management platform."
  },
  {
    "url": "https://en.wikipedia.org/wiki/Acme_Corporation",
    "snippet": "Acme Corporation is a fictional corporation that exists in the Looney Tunes universe."
  }
]
"""

# EXAMPLE OUTPUT 2
{
  "domain": null,
  "confidence": 0.4,
  "reasoning": "Multiple distinct companies named 'Acme' found across different industries (manufacturing, tools, software). Without additional context, cannot determine which is the target company."
}

# EXAMPLE 3 (NO OFFICIAL SITE)

Company name:
"""
XYZ123NonexistentCorp
"""

Search results:
"""
[
  {
    "url": "https://www.indeed.com/cmp/Xyz123nonexistentcorp",
    "snippet": "Working at XYZ123NonexistentCorp - See what employees are saying."
  },
  {
    "url": "https://www.glassdoor.com/Overview/Working-at-XYZ123",
    "snippet": "See what it's like to work at XYZ123NonexistentCorp."
  }
]
"""

# EXAMPLE OUTPUT 3
{
  "domain": null,
  "confidence": 0.2,
  "reasoning": "Only job board results found (Indeed, Glassdoor). No official company website detected in search results."
}

# REAL INPUT

Company name:
"""
${companyName}
"""

Search results:
"""
${JSON.stringify(formattedResults, null, 2)}
"""

# REAL OUTPUT
{
`;
}

interface EnrichmentPlan {
  enrichmentName: string;
  lookingFor: string;
  searchQuery: string;
}

interface EnrichmentPlansWithExistingResults {
  plans: EnrichmentPlan[];
  existingValues: Record<string, EnrichmentResult>;
}

function formatCompanyInfoForSearchQueryGenerator(enrichedCompany: EnrichedCompany): string {
  return `- Name: ${enrichedCompany.name}
- Website: ${enrichedCompany.website || "N/A"}
- Description: ${enrichedCompany.description || "N/A"}
- Industry: ${enrichedCompany.primaryIndustry || "N/A"}
- Location: ${enrichedCompany.fullLocation || enrichedCompany.headquartersCountry || "N/A"}
- Employee Count: ${enrichedCompany.employeeCountExact || "N/A"}`;
}

/**
 * Plans enrichment crawls for a company by generating specific search queries
 * from enrichment templates. Checks cache first and only plans uncached enrichments.
 */
async function planCompanyEnrichments(
  llmImpl: LLMImpl,
  job: JobResult,
  enrichedCompany: EnrichedCompany,
  additionalEnrichments: EnrichmentDefinitionWithSerpStrategy[],
  enrichmentCache: EnrichmentCache
): Promise<EnrichmentPlansWithExistingResults> {
  if (additionalEnrichments.length === 0) {
    return { plans: [], existingValues: {} };
  }

  const enrichmentPlans: EnrichmentPlan[] = [];
  const existingValues: Record<string, EnrichmentResult> = {};

  for (const enrichment of additionalEnrichments) {
    const enrichmentName = enrichment.definition.newColumnName;
    
    // Check cache first using the helper function
    const cachedResult: EnrichmentResult | null = hasCompanyEnrichment(enrichmentCache, job, enrichmentName);

    if (cachedResult !== null) {
      existingValues[enrichmentName] = cachedResult;
      continue; // Skip planning for cached enrichments
    }

    const searchQuery: string = await generateSearchQueryFromTemplate(
      llmImpl,
      enrichment.serpStrategy.serpQueryTemplate,
      formatCompanyInfoForSearchQueryGenerator(enrichedCompany)
    );

    enrichmentPlans.push({
      enrichmentName,
      lookingFor: enrichment.serpStrategy.lookingFor,
      searchQuery,
    });
  }

  return { plans: enrichmentPlans, existingValues };
}

async function findCompanyDomain(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  companyName: string,
  confidenceThreshold: number = 0.7
): Promise<Result<{ url: string | null }, GeneralErrorValue>> {
  try {
    const serpResults: SerpResult[] = await serpImpl.search(
      `company information for ${companyName}`,
      8 
    );

    if (serpResults.length === 0) {
      return success({ url: null });
    }
    
    const selection = await llmImpl.doOneShotCompletionToStructuredJson(
      null,
      makeDomainSelectionUserPrompt(companyName, serpResults),
      DomainSelectionResultSchema
    );
    
    if (selection.confidence >= confidenceThreshold && selection.domain) {
      return success({ url: selection.domain });
    }
    return success({ url: null });
  }
  catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    return failure({ message: errorMsg });
  }
}

async function enrichCompany(
  llmImpl: LLMImpl,
  serpImpl: SerpImpl,
  job: JobResult,
  additionalEnrichments: EnrichmentDefinitionWithSerpStrategy[],
  enrichmentCache: EnrichmentCache
  // debugWriter?: DebugFileWriter
): Promise<EnrichedCompany> {
  const result: EnrichedCompany = {
    name: job.company_name,
    website: job.company_domain || null,
    linkedinUrl: null,
    fullLocation: null,
    description: null,
    tagline: null,
    logoUrl: null,
    primaryIndustry: null,
    headquartersCountry: null,
    employeeCountExact: null,
    companySizeCategory: null,
    companyCategory: null,
    enrichments: {},
  };

  // =============================================================================
  // PART 0: Domain Discovery (if needed)
  // =============================================================================
  
  if (!job.company_domain) {
    const { data, error: domainDiscoveryError } = await findCompanyDomain(
      llmImpl,
      serpImpl,
      job.company_name
    );
    
    if (domainDiscoveryError) {
      console.error(`Failed to discover domain for "${job.company_name}": ${domainDiscoveryError.message}`);
      return result;
    }

    if (!data.url) {
      console.warn(`Could not discover domain for "${job.company_name}", skipping enrichment`);
      return result;
    } 

    job.company_domain = data.url;
    result.website = data.url;
  }

  // =============================================================================
  // PART 1: Base Company Details
  // =============================================================================

  // This variable technically isn't needed. However, it helps ensure
  // the narrowing rules are respected later inside `.map()` calls (nested scopes).
  const companyDomain: string = job.company_domain;

  // This assertion also isn't required, but is a good sanity check.
  assertThat(
    "Company domain is always present if we make it to the crawling stage.",
    !!companyDomain,
  );

  const { data: fullData, error: generalCompanyCrawlError } = await agenticCrawl(
    llmImpl,
    serpImpl,
    // Fetch base company information from company website
    makeCompanyLookingForPrompt(job.company_name, companyDomain),
    { type: "given-urls", urls: [companyDomain] }
    // debugWriter
  );

  if (generalCompanyCrawlError) {
    console.error(`Failed to crawl company details for "${job.company_name}": ${generalCompanyCrawlError.message}`);
    // Return minimal result with just company name and domain if we were unable to crawl.
    return result;
  }

  const crawlerDetails = await llmImpl.doOneShotCompletionToStructuredJson(
    null,
    makeCompanyEnrichmentPrompt(job.company_name, companyDomain, fullData),
    CompanyDetailsFromCrawler
  );

  // Merge info the crawler found into the result. Assume enrichments are still empty.
  Object.assign(result, crawlerDetails);

  // =============================================================================
  // PART 2: Per-Company Enrichment Planning
  // =============================================================================
  
  const { plans: enrichmentPlans, existingValues } = await planCompanyEnrichments(
    llmImpl,
    job,
    result,
    additionalEnrichments,
    enrichmentCache
  );

  // Apply cached enrichment values initially - we'll crawl for the rest in part 3.
  result.enrichments = existingValues;

  // =============================================================================
  // PART 3: Execute Enrichment Crawls
  // =============================================================================

  if (enrichmentPlans.length === 0) {
    return result;
  }

  // Handles all crawls in parallel. I'll assume our crawler can handle rate limiting.
  await Promise.all(
    enrichmentPlans.map(async ({lookingFor, enrichmentName, searchQuery}) => {
      const { data: crawlResult, error: enrichmentCrawlError } = await agenticCrawl(
        llmImpl,
        serpImpl,
        lookingFor,
        { type: "serp-find-urls", query: searchQuery, resultLimit: 5 }
      );

      if (enrichmentCrawlError) {
        console.error(`Failed to crawl for "${enrichmentName}": ${enrichmentCrawlError.message}`);
      }

      // This way, the value will be set to null if an error occurred or nothing meaningful was found.
      const enrichmentResult: EnrichmentResult = { value: crawlResult?.trim() || null };
      result.enrichments[enrichmentName] = enrichmentResult;
      enrichmentCache.setResult(
        "COMPANY",
        companyDomain,
        enrichmentName,
        enrichmentResult
      );
    })
  );

  return result;
}