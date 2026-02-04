import { z } from "zod";
import { CrawlerLink } from "../../../common/scraper-consumer/scraper-consumer";
import { LLMImpl } from "../../../service-modules/llm-interface";

function makePickerUserPrompt(lookingFor: string, evaluatorReasoning: string | null, links: CrawlerLink[]): string {
  const statusText: string = evaluatorReasoning ?? "This is the first pass. We have currently collected no information.";

  return `

# INSTRUCTIONS

Given a set of links, a description of what information we're crawling for, and the current status
of information gathered, the assistant picks the set of links most likely to contain the missing or
needed information. The assistant should prioritize links that are likely to fill the gaps identified
in the current information status.

The list of links is provided in the format {"links": [{"text": display_text, "href": url, "display_type": ui_display_type}]},
where "href" is the actual URL of the link and "text" is what users see in the webpage. The
output must be in a strict JSON format {"reasoning": string, "next_relevant_links": string[]},
where "reasoning" is an explanation for the choice of links and "next_relevant_links" is the list of URLs
the assistant determines are most likely to contain the information we're looking for. Each of the output
links MUST be present in the input list. Each of the output links must be the URL only. Additionally, the assistant
is allowed to output an empty "next_relevant_links" list if it deems none of the linked pages
deserve further inspection.

Also, please **avoid social media links like linkedin and twitter** since they are hard or impossible to crawl.

# EXAMPLE INPUT

We are looking for:
"""
General information about the company. This includes things like company name, description,
specialties, primary industry, customers, etc.. 
"""

Current information status:
"""
We have basic identification details (name, founding date, industry) but are missing key information about the company's description, specialties, and customer base. Need more comprehensive information about what the company does and who they serve.
"""

{
  links: [
    {
      "text": "About",
      "href": "https://example.com/about",
      "display_type": "REGULAR_LINK"
    },
    {
      "text": "Contact",
      "href": "https://example.com/contact",
      "display_type": "REGULAR_LINK"
    },
    {
      "text": "Products",
      "href": "https://example.com/products",
      "display_type": "REGULAR_LINK"
    },
    {
      "text": "Customers",
      "href": "https://example.com/customers",
      "display_type": "REGULAR_LINK"
    }
  ]
}

# EXAMPLE OUTPUT
{
  "reasoning": "Since we're missing company description, specialties, and customer information, the 'About' page is most likely to provide the company description and specialties. The 'Customers' page will give us information about their customer base and who they serve. The 'Products' page can also help understand their specialties through what they offer."
  "next_relevant_links": [
    "https://example.com/about",
    "https://example.com/customers",
    "https://example.com/products"
  ]
}

# REAL INPUT

We are looking for:
"""
${lookingFor}
"""

Current information status:
"""
${statusText}
"""

${JSON.stringify(links)}

# REAL OUTPUT
`;
}

interface LinkPickerResultSchema {
  reasoning: string;
  next_relevant_links: string[];
}

const LinkPickerResultZodSchema = z.object({
  reasoning: z.string(),
  next_relevant_links: z.array(z.string()),
});

export async function pickLinks(
  llmImpl: LLMImpl, 
  lookingFor: string, 
  evaluatorReasoning: string | null,
  links: CrawlerLink[]
): Promise<LinkPickerResultSchema> {
  return llmImpl.doOneShotCompletionToStructuredJson(
    null, 
    makePickerUserPrompt(lookingFor, evaluatorReasoning, links), 
    LinkPickerResultZodSchema
  );
}