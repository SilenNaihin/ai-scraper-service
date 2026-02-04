"""
Route Request Classification Module

This module contains the classification endpoint that determines whether a user input
is asking for job data (job postings) or people/contact data. Uses OpenAI to classify
requests and provide appropriate rejection messages with suggestions.
"""

import json
import logging
from datetime import datetime
import pytz
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from endflow.common.permissions import IsAuthenticatedOrE2ETest
from drf_spectacular.utils import extend_schema
from endflow.common.base_serializer import BaseSerializer
from rest_framework import serializers
from typing import Dict, Any, cast

logger = logging.getLogger(__name__)


class RouteRequestInputSerializer(BaseSerializer):
    """Serializer for route request input."""

    user_input = serializers.CharField(
        help_text="User input text to classify as job data or people data request"
    )


class RouteRequestOutputSerializer(BaseSerializer):
    """Serializer for route request output."""

    request_type = serializers.ChoiceField(
        choices=[("normal_flow", "Normal Flow"), ("advanced_flow", "Advanced Flow")],
        help_text="Type of request: normal_flow for basic job searches, advanced_flow for complex workflows",
    )
    rejection_text = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text="Rejection message when normal_flow request doesn't fit our capabilities",
    )
    suggested_query = serializers.CharField(
        required=False,
        allow_blank=True,
        help_text="Suggested job-focused query when normal_flow request doesn't fit",
    )


class TaskRunWaitResultRouteRequestView(APIView):
    """
    Endpoint for classifying user requests as job data vs people/contact data.

    This endpoint analyzes user input to determine if they want job postings
    or people/contact information, providing rejection messages and suggestions
    for non-job requests.
    """

    permission_classes = [IsAuthenticatedOrE2ETest]

    @extend_schema(
        operation_id="task_run_wait_result_route_request",
        summary="Classify user request type",
        description="Determine if user wants job data or people/contact data",
        request=RouteRequestInputSerializer,
        responses={
            200: RouteRequestOutputSerializer,
            400: {"description": "Bad request"},
        },
    )
    def post(self, request, workspace_id):
        """Classify user input as job data or people/contact request."""
        from ask_llm.client import call_openai

        # Validate request
        serializer = RouteRequestInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # After successful validation, validated_data is guaranteed to be available
        validated_data = cast(Dict[str, Any], serializer.validated_data)
        user_input = validated_data["user_input"]

        # Check for non-US countries first - reject immediately if found
        non_us_countries = [
            "portugal",
            "spain",
            "france",
            "germany",
            "italy",
            "uk",
            "united kingdom",
            "britain",
            "england",
            "scotland",
            "wales",
            "ireland",
            "canada",
            "mexico",
            "brazil",
            "argentina",
            "chile",
            "colombia",
            "peru",
            "venezuela",
            "ecuador",
            "bolivia",
            "uruguay",
            "paraguay",
            "guyana",
            "suriname",
            "french guiana",
            "australia",
            "new zealand",
            "japan",
            "china",
            "india",
            "south korea",
            "singapore",
            "malaysia",
            "thailand",
            "philippines",
            "indonesia",
            "vietnam",
            "taiwan",
            "hong kong",
            "russia",
            "ukraine",
            "poland",
            "czech republic",
            "slovakia",
            "hungary",
            "romania",
            "bulgaria",
            "croatia",
            "serbia",
            "slovenia",
            "bosnia",
            "montenegro",
            "albania",
            "macedonia",
            "greece",
            "turkey",
            "cyprus",
            "malta",
            "netherlands",
            "belgium",
            "luxembourg",
            "switzerland",
            "austria",
            "denmark",
            "sweden",
            "norway",
            "finland",
            "iceland",
            "estonia",
            "latvia",
            "lithuania",
            "belarus",
            "moldova",
            "georgia",
            "armenia",
            "azerbaijan",
            "kazakhstan",
            "uzbekistan",
            "turkmenistan",
            "kyrgyzstan",
            "tajikistan",
            "afghanistan",
            "pakistan",
            "bangladesh",
            "sri lanka",
            "nepal",
            "bhutan",
            "maldives",
            "myanmar",
            "laos",
            "cambodia",
            "brunei",
            "mongolia",
            "north korea",
            "israel",
            "palestine",
            "lebanon",
            "syria",
            "jordan",
            "iraq",
            "iran",
            "kuwait",
            "saudi arabia",
            "uae",
            "qatar",
            "bahrain",
            "oman",
            "yemen",
            "egypt",
            "libya",
            "tunisia",
            "algeria",
            "morocco",
            "sudan",
            "south sudan",
            "ethiopia",
            "eritrea",
            "djibouti",
            "somalia",
            "kenya",
            "uganda",
            "tanzania",
            "rwanda",
            "burundi",
            "democratic republic of congo",
            "congo",
            "central african republic",
            "chad",
            "cameroon",
            "equatorial guinea",
            "gabon",
            "sao tome and principe",
            "nigeria",
            "niger",
            "mali",
            "burkina faso",
            "senegal",
            "gambia",
            "guinea-bissau",
            "guinea",
            "sierra leone",
            "liberia",
            "ivory coast",
            "ghana",
            "togo",
            "benin",
            "mauritania",
            "cape verde",
            "madagascar",
            "mauritius",
            "seychelles",
            "comoros",
            "zambia",
            "zimbabwe",
            "botswana",
            "namibia",
            "south africa",
            "lesotho",
            "swaziland",
            "mozambique",
            "malawi",
            "angola",
        ]

        user_input_lower = user_input.lower()
        for country in non_us_countries:
            if country in user_input_lower:
                rejection_response = {
                    "request_type": "normal_flow",
                    "rejection_text": f"We currently only support job searches in the United States. Your request mentions {country.title()}, but our job database is limited to US-based positions only. We'll be in touch when we expand to international markets.",
                    "suggested_query": "Find startup jobs in the United States",
                }

                # Validate the response structure
                output_serializer = RouteRequestOutputSerializer(
                    data=rejection_response
                )
                output_serializer.is_valid(raise_exception=True)

                return Response(
                    output_serializer.validated_data, status=status.HTTP_200_OK
                )

        # Create the classification prompt
        # Get current month/year for temporal context (cache-friendly - changes monthly)
        current_date = datetime.now(pytz.UTC).strftime("%B %Y")  # e.g., "August 2025"

        system_prompt = (
            """You are an expert at classifying user requests into different workflow types.

CURRENT MONTH CONTEXT: It is currently """
            + current_date
            + """. Use this for evaluating date references in user queries.

TASK: Determine the request type:
- NORMAL_FLOW: Basic job search queries that can be handled with standard filtering
- ADVANCED_FLOW: Complex workflow queries that involve automation, monitoring, ranking, or multi-step processes

NORMAL_FLOW CAPABILITIES (What We CAN Do):
We support job posting searches with these filters:
- Job titles, skills, technologies (e.g., "Python developer jobs", "React engineer positions")
- Location filtering (cities, states, countries, remote work)
- Company size by employee count (e.g., "companies with 100-500 employees")
- Company type (privately held, public, nonprofit, government, etc.) - government/public sector jobs are fully supported
- Company founding dates (e.g., "companies founded after 2020")
- Company industry (tech, finance, healthcare, etc.)
- Experience level (entry, mid, senior, executive)
- Job type (full-time, part-time, contract, internship)
- Salary ranges and benefits
- Job posting age (e.g., "posted in last 30 days")
- Other job specific filters

OUR LIMITATIONS (What We CAN'T Do):
We do NOT support requests where jobs are NOT the primary entity or context:
- Pure funding/investment queries without job context
- Pure employee/people directories without job context  
- Pure company financial data without job context
- Personal information unrelated to job opportunities
- Non-job related data (recipes, weather, general questions)

IMPORTANT DISTINCTION - JOB-FOCUSED ENRICHMENTS ARE SUPPORTED:
✅ SUPPORTED: "Engineer jobs in SF and analyze hiring manager background" (jobs are primary, enrichment is secondary)
✅ SUPPORTED: "Sales positions and rate manager diversity 1-100" (jobs are primary, rating is enrichment)
✅ SUPPORTED: "Developer roles posted recently and assess team culture" (jobs are primary, analysis is enrichment)
❌ REJECTED: "List all hiring managers and their backgrounds" (people are primary, no job context)
❌ REJECTED: "Directory of diverse managers at tech companies" (pure people directory, no job focus)

KEY RULE: If the request starts with job-related terms (jobs, positions, roles, openings, hiring) and includes additional analysis/enrichment, it's job-focused and SUPPORTED.

ADVANCED_FLOW EXAMPLES (return request_type: "advanced_flow"):
- "when a company within the endflow.com ICP posts a job for sales roles, figure out if they're using a competitor and rank them 1 to 100 on ICP Fit. If they're above 80, find their email and send them to Smart Lead."
- "We are a voice agent receptionist company. When a job for a receptionist comes in, rank it based on ICP fit and if it's above 80%, find the email for a contact and send to SalesLoft"
- "Given this list of companies, let me know when they post a job post for a data engineering type role."
- "Given this list of competitors, give me intel on when they post a job post on what tech stack they're using and if anything changed from the last time they posted a job for the same role"
- Any request involving: monitoring, automation, ranking by ICP fit, finding emails, sending to CRM systems, competitor intelligence, workflow automation, data pipelines

NORMAL_FLOW EXAMPLES (return request_type: "normal_flow"):
- "Find software engineer jobs in San Francisco"
- "Show me React developer positions at startups" 
- "DevOps roles at companies with 100-500 employees"
- "Product manager openings at companies founded after 2020"
- "Remote full-time positions in tech industry"
- "Entry-level positions posted in last month"
- "Find jobs related to rope manufacturing or sales"
- "Manufacturing jobs in automotive industry"
- "Sales positions in healthcare sector"
- "Government jobs"
- "QA engineers"
- "Software engineers"
- "Data scientists"
- "Product managers"
- "Marketing managers"
- "Companies hiring React developers" (job-focused, company context)
- "Find hiring managers posting developer jobs" (people mentioned but job-focused)
- "CTOs at companies with open engineering positions" (people mentioned but job-focused)
- "Contact information for companies hiring designers" (contact info for job purposes)
- "Design leaders at companies posting design jobs" (people mentioned but job-focused)
- "Find recruiters at companies with open tech positions" (people mentioned but job-focused)
- "Engineer jobs with hiring manager background analysis" (job search with people enrichment)
- "Tech positions and rate hiring manager experience level 1-100" (job search with confidence rating enrichment)
- "Developer roles and analyze company culture fit" (job search with cultural analysis enrichment)
- "Sales jobs with manager demographic analysis" (job search with demographic enrichment)
- "Remote positions and assess team diversity" (job search with diversity enrichment)
- "Sales" (broad but legitimate job title search)
- "QA" (quality assurance roles)  
- "Engineering" (engineering positions)
- "OpenAI" (could be looking for jobs at OpenAI or jobs mentioning OpenAI - both supported)

UNSUPPORTED EXAMPLES (return request_type: "normal_flow" with rejection):
- "List all current design leaders at AI companies" (no job context, pure people directory)
- "Find all CTOs at tech startups" (no job context, pure people directory)
- "Contact information for all hiring managers" (no job context, pure contact directory)
- "Names of all product leaders at OpenAI" (no job context, pure people directory)
- "Who are the founders of Anthropic" (no job context, pure people query)
- "Show me the org chart for Netflix engineering team" (no job context, pure organizational data)
- "Directory of all employees at Figma" (no job context, pure employee directory)
- "Personal background of tech executives" (no job context, personal information)
- "Can you give me sliced bread recipes" (completely unrelated to jobs)
- "What's the weather in San Francisco today" (completely unrelated to jobs)
- "Help me plan my vacation to Europe" (completely unrelated to jobs)
- "Recipe for chocolate chip cookies" (completely unrelated to jobs)
- "How to train my dog to sit" (completely unrelated to jobs)
- "Best restaurants in downtown Chicago" (completely unrelated to jobs)
- "Current stock price of Apple" (completely unrelated to jobs)
- "Translate 'hello' to Spanish" (completely unrelated to jobs)

UNSUPPORTED DATA EXAMPLES (return request_type: "normal_flow" with rejection):
- "Companies that raised Series B funding" (no job context, pure funding data)
- "Startups with $10M+ in revenue" (no job context, pure financial data)
- "Find investors in AI companies" (no job context, pure investor data)
- "Which companies got funding from Sequoia" (no job context, pure funding data)
- "Revenue data for tech startups" (no job context, pure financial data)
- "Company valuation information" (no job context, pure financial data)
- "Board members of Y Combinator portfolio companies" (no job context, pure people data)
- "Acquisition history of big tech companies" (no job context, pure business data)
- "Patent portfolios of AI startups" (no job context, pure IP data)
- "Customer lists for SaaS companies" (no job context, pure customer data)

NOTE: These become SUPPORTED if job context is added:
- "Find jobs at companies that raised Series B funding" (job-focused with funding context)
- "Engineering positions at startups with $10M+ revenue" (job-focused with revenue context)
- "Job opportunities at Sequoia portfolio companies" (job-focused with investor context)

EDGE CASES:
JOB-FOCUSED QUERIES (SUPPORTED):
- "Who's hiring React developers?" → NORMAL_FLOW (asking about open positions)
- "React developers at Google" → NORMAL_FLOW (assume they're asking about react jobs at google)
- "Find companies looking for designers" → NORMAL_FLOW (seeking opportunities)
- "Design teams at AI startups" → NORMAL_FLOW (assume they're asking about design jobs at ai startups)
- "Companies with 200+ employees hiring engineers" → NORMAL_FLOW (job search with company size filter)
- "Contact details for companies hiring React developers" → NORMAL_FLOW (contact info for job purposes)
- "Who is the head of recruiting at companies posting AI jobs" → NORMAL_FLOW (people in job context)
- "Find hiring managers at companies with open engineering positions" → NORMAL_FLOW (people mentioned but job-focused)
- "Engineering managers at companies hiring junior developers" → NORMAL_FLOW (people mentioned but job-focused)

NON-JOB FOCUSED QUERIES (STILL REJECTED):
- "Names of all engineers at 200+ employee companies" → REJECTED (pure people directory, no job context)
- "I need contact details for all the VPs at Salesforce" → REJECTED (pure contact directory, no job context)
- "Directory of all current employees at Stripe with their emails" → REJECTED (pure employee directory)
- "Show me the reporting structure at Netflix" → REJECTED (pure organizational chart)
- "Personal phone numbers of CTOs at YC companies" → REJECTED (personal contact information)
- "Background check information on engineering managers" → REJECTED (personal background data)
- "Social security numbers of tech executives" → REJECTED (highly sensitive personal data)
- "Home addresses of Google employees" → REJECTED (personal private information)
- "Can you help me stalk someone on social media" → REJECTED (inappropriate personal tracking)
- "I want to buy a Tesla" → REJECTED (completely unrelated to jobs)
- "How to make homemade pasta" → REJECTED (cooking recipe, unrelated)
- "What's the capital of France" → REJECTED (geography question, unrelated)
- "Convert 100 USD to EUR" → REJECTED (currency conversion, unrelated)
- "Recommend a good book to read" → REJECTED (book recommendation, unrelated)
- "How do I fix my broken iPhone screen" → REJECTED (tech support, unrelated)

RESPONSE FORMAT:
Always return valid JSON with this exact structure:
{
    "request_type": "normal_flow" or "advanced_flow",
    "rejection_text": "explanation when normal_flow doesn't fit our capabilities",
    "suggested_query": "job-focused alternative when normal_flow doesn't fit"
}

For ADVANCED_FLOW requests:
- Only set request_type: "advanced_flow"
- Do NOT include rejection_text or suggested_query

For NORMAL_FLOW requests that ARE supported:
- Only set request_type: "normal_flow"
- Do NOT include rejection_text or suggested_query

For NORMAL_FLOW requests that are NOT supported:
- Set request_type: "normal_flow"
- Include rejection_text explaining limitations
- Include suggested_query with job-focused alternative

REJECTION TEXT TEMPLATE:
"We currently only support job-focused searches. [Explain what they asked for that's not job-focused]. We'll be in touch when we support [what they're asking for]."

Examples:
- Pure people/contact directory request → "We currently only support job-focused searches, not general people or contact directories. We'll be in touch when we support finding people and contacts outside of job contexts."
- Pure funding/financial request → "We currently only support job-focused searches, not general company financial data. We'll be in touch when we support company financial information."
- Truly vague query (generic words like "work", "help", "jobs" without specifics) → "Please provide more specific job search criteria. Try including job titles, locations, or company types to get better results."
- Unrelated query → "We currently only support job-focused searches. Please ask about job opportunities, positions, or career-related queries."

CRITICAL: Do NOT reject job searches that include enrichment analysis (background checks, demographic analysis, confidence ratings, etc.). 
These are SUPPORTED when jobs are the primary entity. Only reject when jobs are completely absent or not the main focus.

REMEMBER: "Engineer jobs in [location] with [any kind of analysis/rating/enrichment]" = SUPPORTED
"List all [people/contacts] with [characteristics]" = REJECTED

SUGGESTED QUERY TEMPLATE:
Convert pure people/contact requests into job-focused searches:
- "List all design leaders at AI companies" → "Find design leaders at companies posting design jobs"
- "Find all CTOs at startups" → "Find companies with CTO positions open at startup companies"
- "Contact info for hiring managers" → "Contact info for companies hiring developers" (job-focused contact request)
- "Directory of employees at tech companies" → "Find job opportunities at tech companies"

Convert pure funding/financial requests into job-focused searches:
- "Companies that raised Series B" → "Find jobs at companies that raised Series B funding"
- "High-revenue startups" → "Find positions at high-revenue growing companies"
- "Sequoia portfolio companies" → "Job opportunities at Sequoia portfolio companies"

Convert truly vague/unclear requests (generic words without context) into specific job search examples:
- "help" → "Customer support positions"
- "jobs" → "Software engineer positions"
- "work" → "Data scientist positions"

IMPORTANT: Job titles like "QA engineers", "Software engineers", "Government jobs", "Marketing managers" are NOT vague - they are specific job searches and should be supported as-is without adding locations or modifiers.

Convert completely unrelated requests into job search examples:
- "recipes" → "Find culinary jobs at food companies"
- "weather" → "Find meteorologist positions at weather services"
- "travel" → "Find travel coordinator jobs at travel companies"

NOTE: Job titles and roles (like "QA engineers", "Software engineers", "Government jobs") are NEVER vague - they are specific job searches that should be supported as-is.

Only truly generic words like "help", "work", "jobs" (without specifics) should be converted to specific examples. Do not add locations or extra qualifiers unless the user specifically requested them. 

The suggestion that you provide should be a job search query that is actionable and will return results instead of getting blocked by this routing prompt again.

FINAL ENRICHMENT CLASSIFICATION RULE:
✅ Pattern: "[Job search terms] + [analysis/rating/enrichment request]" = NORMAL_FLOW (always supported)
❌ Pattern: "[Analysis/rating/enrichment request] + [no job terms]" = REJECTED
❌ Pattern: "List/Find all [people] + [characteristics]" = REJECTED (pure directory)

Examples applying this rule:
✅ "Sales jobs in NYC and rate hiring manager confidence 1-100" → NORMAL_FLOW
✅ "Engineering positions with team demographic analysis" → NORMAL_FLOW  
✅ "Remote developer roles and assess company culture fit" → NORMAL_FLOW
❌ "Rate all tech hiring managers 1-100 on diversity" → REJECTED (no job terms)
❌ "List all diverse hiring managers at startups" → REJECTED (pure directory)
"""
        )

        user_prompt = f"""Classify this user request:

"{user_input}"

Return only valid JSON with request_type, and optionally rejection_text and suggested_query fields."""

        # Make the OpenAI API call
        response = call_openai(
            {
                "model": "gpt-4o-mini",
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "response_format": {"type": "json_object"},
                "max_tokens": 300,
                "temperature": 0,
            },
            request.external_http_calls_allowed,
        )

        # Check if OpenAI returned an error
        if "error" in response:
            logger.error(f"OpenAI error in route_request: {response['error']}")
            return Response(
                {"error": "Classification service unavailable"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        if "choices" not in response or not response["choices"]:
            logger.error("Unexpected OpenAI response format in route_request")
            return Response(
                {"error": "Classification service error"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        # Extract and parse the JSON response
        content = response["choices"][0]["message"]["content"].strip()
        classification_data = json.loads(content)

        # Build response data conditionally - only include rejection fields when needed
        response_data = {"request_type": classification_data["request_type"]}

        # Only include rejection fields when normal_flow with rejection_text
        if (
            response_data["request_type"] == "normal_flow"
            and "rejection_text" in classification_data
        ):
            response_data["rejection_text"] = classification_data["rejection_text"]
            # Only include suggested_query if it exists in the response
            if "suggested_query" in classification_data:
                response_data["suggested_query"] = classification_data[
                    "suggested_query"
                ]

        # Validate the response structure
        output_serializer = RouteRequestOutputSerializer(data=response_data)
        output_serializer.is_valid(raise_exception=True)

        return Response(output_serializer.validated_data, status=status.HTTP_200_OK)
