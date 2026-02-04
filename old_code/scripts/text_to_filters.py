"""
Text to Filters Conversion Module

This module contains functions to convert user input text into structured filters
for querying the JobData API. Uses OpenAI to dynamically parse user input into
structured filter configurations.
"""

import json
import logging
from rest_framework import serializers
from endflow.common.base_serializer import BaseSerializer
from endflow.filters.industries import INDUSTRIES
from endflow.filters.transformers import (
    get_llm_filter_choices,
    get_jobdata_filter_choices,
    generate_system_prompt_descriptions,
)

# Job types mapping for job type filtering
# This data was retrieved from /api/jobtypes endpoint
JOB_TYPES = [
    {"id": 1, "name": "Full Time"},
    {"id": 2, "name": "Part Time"},
    {"id": 3, "name": "Temporary"},
    {"id": 4, "name": "Internship"},
    {"id": 5, "name": "Freelance"},
    {"id": 6, "name": "Contract"},
]

# Common job type mappings for text-to-filter conversion
JOB_TYPE_KEYWORD_MAPPINGS = {
    "full-time": [1],  # Full Time
    "full time": [1],  # Full Time
    "fulltime": [1],  # Full Time
    "fte": [1],  # Full Time
    "permanent": [1],  # Full Time
    "part-time": [2],  # Part Time
    "part time": [2],  # Part Time
    "parttime": [2],  # Part Time
    "pt": [2],  # Part Time
    "temporary": [3],  # Temporary
    "temp": [3],  # Temporary
    "internship": [4],  # Internship
    "intern": [4],  # Internship
    "student": [4],  # Internship
    "freelance": [5],  # Freelance
    "freelancer": [5],  # Freelance
    "independent": [5],  # Freelance
    "contract": [6],  # Contract
    "contractor": [6],  # Contract
    "consulting": [6],  # Contract
    "consultant": [6],  # Contract
}

# Company types mapping for company type filtering
# This data was retrieved from /api/companytypes endpoint
COMPANY_TYPES = [
    {"id": 8, "name": "Educational"},
    {"id": 2, "name": "Government Agency"},
    {"id": 3, "name": "Nonprofit"},
    {"id": 5, "name": "Partnership"},
    {"id": 1, "name": "Privately Held"},
    {"id": 4, "name": "Public Company"},
    {"id": 6, "name": "Self-Employed"},
    {"id": 7, "name": "Self-Owned"},
]

# Common company type mappings for text-to-filter conversion
COMPANY_TYPE_KEYWORD_MAPPINGS = {
    # Privately Held (ID: 1) - Most common for startups, private companies
    "privately held": [1],
    "private": [1],
    "private company": [1],
    "private companies": [1],
    "startup": [1],
    "startups": [1],
    "venture-backed": [1],
    "venture backed": [1],
    "series a": [1],  # Investment stages typically = privately held
    "series b": [1],
    "series c": [1],
    "seed stage": [1],
    "pre-ipo": [1],
    "pre ipo": [1],
    "growth stage": [1],
    "late stage": [1],
    "early stage": [1],
    "funded": [1],
    "vc-backed": [1],
    "vc backed": [1],
    # Public Company (ID: 4)
    "public": [4],
    "public company": [4],
    "public companies": [4],
    "publicly traded": [4],
    "publicly held": [4],
    "listed company": [4],
    "listed companies": [4],
    "fortune 500": [4],
    "fortune 1000": [4],
    "nasdaq": [4],
    "nyse": [4],
    "stock exchange": [4],
    "ipo": [4],
    "post-ipo": [4],
    "post ipo": [4],
    # Government Agency (ID: 2)
    "government": [2],
    "gov": [2],
    "federal": [2],
    "state government": [2],
    "local government": [2],
    "public sector": [2],
    "government agency": [2],
    "municipal": [2],
    "city government": [2],
    "county": [2],
    "defense": [2],
    "military": [2],
    # Nonprofit (ID: 3)
    "nonprofit": [3],
    "non-profit": [3],
    "non profit": [3],
    "charity": [3],
    "charitable": [3],
    "foundation": [3],
    "ngo": [3],
    "501c3": [3],
    "501(c)(3)": [3],
    "mission-driven": [3],
    "social impact": [3],
    # Educational (ID: 8)
    "educational": [8],
    "education": [8],
    "school": [8],
    "university": [8],
    "college": [8],
    "academic": [8],
    "k-12": [8],
    "higher education": [8],
    "learning": [8],
    "edtech": [8],  # Educational technology companies
    # Self-Employed (ID: 6)
    "self-employed": [6],
    "self employed": [6],
    "freelance": [6],
    "freelancer": [6],
    "independent": [6],
    "contractor": [6],
    "consulting": [6],
    "consultant": [6],
    "solo": [6],
    "individual": [6],
    # Partnership (ID: 5)
    "partnership": [5],
    "law firm": [5],  # Many law firms are partnerships
    "accounting firm": [5],  # Many accounting firms are partnerships
    "consulting firm": [5],  # Some consulting firms are partnerships
    "professional services": [5],
    # Self-Owned (ID: 7)
    "self-owned": [7],
    "self owned": [7],
    "family business": [7],
    "family-owned": [7],
    "family owned": [7],
    "owner-operated": [7],
    "small business": [7],
    "mom and pop": [7],
    "bootstrapped": [7],  # Often self-owned without external funding
}

logger = logging.getLogger(__name__)


class LLMFilterSerializer(BaseSerializer):
    """
    Serializer for validating OpenAI's response.
    Only includes filters that the LLM is allowed to control.
    """

    # Filter name - only filters the LLM can choose from (from centralized schema)
    name = serializers.ChoiceField(choices=get_llm_filter_choices())

    # Operator - constrain to valid operators for each filter type
    operator = serializers.ChoiceField(
        choices=[
            "contains",  # For text fields like title, location, company
            "eq",  # For exact matches
            "gte",  # For numerical fields like salary, company_min_size (>=)
            "lte",  # For numerical fields like salary, company_max_size (<=)
            "",  # Empty operator for simple filters like page_size, max_age
        ]
    )

    # Value - this can be string, number, or boolean depending on the filter
    # We use JSONField to allow flexible value types
    value = serializers.JSONField()

    def validate(self, data):
        """
        Custom validation for vec_text filter to enforce search term optimization criteria.
        """
        # Only validate vec_text filters
        if data["name"] == "vec_text":
            vec_text_value = data["value"]

            # Ensure vec_text value is a string
            if not isinstance(vec_text_value, str):
                raise serializers.ValidationError(
                    f"vec_text value must be a string, got {type(vec_text_value).__name__}: {vec_text_value}"
                )

            # Rule 1: Minimum 6 characters
            if len(vec_text_value) < 6:
                raise serializers.ValidationError(
                    f"vec_text value must be at least 6 characters long. Got {len(vec_text_value)} characters: '{vec_text_value}'"
                )

            # Rule 2: Must contain either 'job' or 'position' (case insensitive)
            vec_text_lower = vec_text_value.lower()
            if "job" not in vec_text_lower and "position" not in vec_text_lower:
                raise serializers.ValidationError(
                    f"vec_text value must contain either 'job' or 'position' (case insensitive). Got: '{vec_text_value}'"
                )

        return data


class JobDataFilterSerializer(BaseSerializer):
    """
    Serializer for validating filters before sending to JobData API.
    Includes all possible filters including auto-injected ones.
    """

    # Filter name - all possible JobData API filter names (from centralized schema)
    name = serializers.ChoiceField(choices=get_jobdata_filter_choices())

    # Operator - constrain to valid operators for each filter type
    operator = serializers.ChoiceField(
        choices=[
            "contains",  # For text fields like location, company_name, description
            "eq",  # For exact matches
            "gte",  # For numerical fields like salary, company_min_size (>=)
            "lte",  # For numerical fields like salary, company_max_size (<=)
            "",  # Empty operator for simple filters like page_size, max_age
        ]
    )

    # Value - this can be string, number, or boolean depending on the filter
    # We use JSONField to allow flexible value types
    value = serializers.JSONField()

    def validate(self, data):
        """
        Custom validation for vec_text filter to enforce search term optimization criteria.
        """
        # Only validate vec_text filters
        if data["name"] == "vec_text":
            vec_text_value = data["value"]

            # Ensure vec_text value is a string
            if not isinstance(vec_text_value, str):
                raise serializers.ValidationError(
                    f"vec_text value must be a string, got {type(vec_text_value).__name__}: {vec_text_value}"
                )

            # Rule 1: Minimum 6 characters
            if len(vec_text_value) < 6:
                raise serializers.ValidationError(
                    f"vec_text value must be at least 6 characters long. Got {len(vec_text_value)} characters: '{vec_text_value}'"
                )

            # Rule 2: Must contain either 'job' or 'position' (case insensitive)
            vec_text_lower = vec_text_value.lower()
            if "job" not in vec_text_lower and "position" not in vec_text_lower:
                raise serializers.ValidationError(
                    f"vec_text value must contain either 'job' or 'position' (case insensitive). Got: '{vec_text_value}'"
                )

        return data


class LLMFiltersListSerializer(BaseSerializer):
    """
    Serializer for a list of filters from OpenAI response.
    Only validates filters the LLM is allowed to control.
    """

    filters = LLMFilterSerializer(many=True)


class JobDataFiltersListSerializer(BaseSerializer):
    """
    Serializer for final filter list sent to JobData API.
    Validates all filters including auto-injected ones.
    """

    filters = JobDataFilterSerializer(many=True)


def _serializer_to_json_schema(*, serializer_class) -> dict:
    """
    Convert a Django REST framework serializer to OpenAI JSON schema format.

    Args:
        serializer_class: The serializer class to convert

    Returns:
        Dictionary containing the JSON schema
    """
    serializer = serializer_class()
    schema = {"type": "object", "properties": {}, "required": []}

    for field_name, field in serializer.fields.items():
        field_schema = {}

        if isinstance(field, serializers.ChoiceField):
            field_schema = {
                "type": "string",
                "enum": [choice for choice in field.choices],
            }
        elif isinstance(field, serializers.CharField):
            field_schema = {"type": "string"}
        elif isinstance(field, serializers.IntegerField):
            field_schema = {"type": "integer"}
        elif isinstance(field, serializers.FloatField):
            field_schema = {"type": "number"}
        elif isinstance(field, serializers.BooleanField):
            field_schema = {"type": "boolean"}
        elif isinstance(field, serializers.JSONField):
            # Allow any type for JSONField
            field_schema = {
                "oneOf": [
                    {"type": "string"},
                    {"type": "number"},
                    {"type": "boolean"},
                    {"type": "object"},
                    {"type": "array"},
                ]
            }
        elif isinstance(field, serializers.ListSerializer):
            # Handle many=True fields
            item_serializer = field.child
            if hasattr(item_serializer, "fields"):
                # Nested serializer
                field_schema = {
                    "type": "array",
                    "items": _serializer_to_json_schema(
                        serializer_class=type(item_serializer)
                    ),
                }
            else:
                # Simple field type
                field_schema = {"type": "array", "items": {"type": "object"}}

        schema["properties"][field_name] = field_schema

        # Add to required if field is required
        if field.required:
            schema["required"].append(field_name)

    return schema


def _get_filters_json_schema() -> dict:
    """Get the JSON schema for the FiltersListSerializer."""
    return _serializer_to_json_schema(serializer_class=LLMFiltersListSerializer)


def user_input_to_filters(
    *, user_input: str, external_http_calls_allowed: bool
) -> list:
    """
    Convert user input text to a list of filter objects using OpenAI.

    Args:
        user_input: Natural language job search query from the user
        external_http_calls_allowed: Whether external HTTP calls are allowed

    Returns:
        filters_list: List of filter dictionaries with name, operator, and value fields
    """
    from ask_llm.client import call_openai

    # page_size is no longer part of filter generation - it's added at request time

    # Enforced filters that are ALWAYS included in every response
    # Note: page_size is no longer included here - it's added at request time
    enforced_filters = [
        {"name": "exclude_expired", "operator": "", "value": True},
        {"name": "country_code", "operator": "eq", "value": "US"},
    ]

    # Create the industries list for the prompt
    industries_text = "\n".join(
        [f"ID {ind['id']}: {ind['name']}" for ind in INDUSTRIES]
    )

    # Create the job types list for the prompt
    job_types_text = "\n".join([f"ID {jt['id']}: {jt['name']}" for jt in JOB_TYPES])

    # Create the company types list for the prompt
    company_types_text = "\n".join(
        [f"ID {ct['id']}: {ct['name']}" for ct in COMPANY_TYPES]
    )

    # Create the system prompt
    system_prompt = f"""
      # Job Search Filter Conversion System Prompt

      You are an expert at converting natural language job search queries into structured filter parameters for a JobData API. Your goal is to generate filters that find exactly what the user requested through technically optimized search strategies.

      ## CORE CONSTRAINTS

      **Critical Rules (Non-Negotiable):**
      1. **Single vec_text limit**: Maximum ONE vec_text filter per query - combine terms with AND/OR operators
      2. **vec_text validation**: Must contain "job" or "position" (case insensitive) AND be ≥6 characters
      3. **No filter duplication**: Each filter name appears exactly once, each concept in exactly one filter type
      4. **Auto-injected filters**: Do NOT include `page_size`, `exclude_expired`, or `country_code` - these are added automatically

      ## MANDATORY FIELD COMBINATIONS

      **CRITICAL: Use both title AND vec_text filters together when the search term could appear in job descriptions without being the actual job role:**

      ### 1. Terms That Appear in Both Titles and Descriptions
      **Pattern**: Any term that could be mentioned in a job description without being the job itself
      **MUST use**: title + vec_text combination
      
      **Examples across industries:**
      - Tech operations: "DevOps Engineer" → title: "DevOps" + vec_text: "DevOps Engineer Position"
      - Healthcare roles: "Nurse Practitioner" → title: "Nurse|OR|Nursing" + vec_text: "Nurse Practitioner Position"  
      - Finance positions: "Financial Analyst" → title: "Financial|OR|Finance" + vec_text: "Financial Analyst Position"
      - Legal specialists: "Compliance Officer" → title: "Compliance" + vec_text: "Compliance Officer Position"
      
      **Note**: Use `|OR|` operator in title filter to capture common variations (e.g., "Finance|OR|Financial", "Operations|OR|Ops").
      
      **Why mandatory**: Without title filter, vec_text alone matches unrelated roles that merely mention working with these functions (e.g., "Manager working with DevOps teams", "Analyst supporting Compliance Officers")

      ### 2. Ambiguous Role Descriptors
      **Pattern**: Terms that describe both a role AND a skill/responsibility area
      **MUST use**: title + vec_text when the term could be a skill mentioned in other jobs
      
      **Examples across industries:**
      - Tech: "Full Stack", "Backend", "Frontend", "Mobile", "Cloud"
      - Business: "Strategy", "Operations", "Analytics", "Digital", "Sales"
      - Creative: "Brand", "Content", "Creative", "Design", "Editorial"
      - Healthcare: "Clinical", "Patient Care", "Behavioral Health", "Pharmaceutical"
      
      **Why mandatory**: Prevents matching jobs that mention these as responsibilities rather than the core role

      ### 3. Business Function + Manager Combinations
      **Pattern**: When a business function term is combined with "Manager", "Director", "Lead", or similar role titles
      **MUST use**: title filter with the key discriminating term (the business function) + vec_text for the full role
      
      **Examples:**
      - "Sales Manager" → title: "Sales" + vec_text: "Sales Manager Position"
      - "Operations Director" → title: "Operations|OR|Ops" + vec_text: "Operations Director Position"
      - "Finance Lead" → title: "Finance|OR|Financial" + vec_text: "Finance Lead Position"
      - "HR Specialist" → title: "HR|OR|Human Resources" + vec_text: "HR Specialist Position"
      
      **Why mandatory**: Business function terms appear frequently in job descriptions across all roles. The title filter ensures we find roles where that function is the primary responsibility, not just mentioned.

      ### 4. Tool/Platform/Company Name Disambiguation
      **Pattern**: When a tool, platform, or methodology shares a name with a company
      **MUST use**: title filter to find expertise rather than company employment
      
      **Examples:**
      - "Salesforce developer" → title: "Salesforce" (tool skills, not Salesforce company)
      - "Oracle DBA" → title: "Oracle" (database skills, not Oracle company)
      - "SAP consultant" → title: "SAP" (ERP skills, not SAP company)
      - "Workday specialist" → title: "Workday" (HRIS skills, not Workday company)
      
      **General Rule**: If the query seeks expertise in a tool/platform that's also a company name, use title filter

      ## SEARCH FIELD STRATEGY

      ### Field Types & Usage
      - **vec_text**: Semantic search via embeddings on title+description. Finds similar meanings (e.g., "software engineer" matches "developer", "programmer")
      - **description**: Exact text search on job description only. Finds precise term mentions
      - **title**: Exact text search on job title only. Finds exact title matches

      ### Strategic Field Selection
      **Decision Process:**
      1. **First, check if mandatory combination needed**: Does the search term appear in job descriptions without being the role itself?
         - If YES → MUST use title + vec_text combination
         - If NO → Continue to step 2
      
      2. **Then, choose single field approach**:
         - Use vec_text (default) for general job/role searches where semantic matching helps
         - Use description for explicit term requirements ("mentions X", "contains Y")
         - Use title alone for pure precision without semantic expansion

      **Use description** when:
      - User mentions specific key terms that must be present (Docker, Kubernetes, HIPAA, Agile, etc.)
      - These are critical qualifiers that narrow the search to exactly what the user wants
      - User explicitly requests exact terms ("mentions X", "works with Y", "experience in Z")
      - Combining with title/vec_text for comprehensive matching of specific roles with key requirements
      - **CRITICAL**: For multiple terms in description, use OR operators (not AND) for broader matching
      - **CRITICAL**: Keep description terms short - 1-2 words maximum per term (e.g., "Docker OR Kubernetes" not "Docker containerization OR Kubernetes orchestration")

      **Use title alone** when:
      - Pure tool expertise needed without role specification
      - Job title precision is critical without semantic expansion

      ## CRITICAL REQUIREMENT CAPTURE

      **MANDATORY**: Capture ALL key terms and specific requirements the user deems important:
      - **Key qualifiers**: Any specific term the user mentions that narrows the search (regulations, tools, methodologies)
      - **Examples**: HIPAA, Docker, Kubernetes, Agile, FDA compliance, SOC2, specific frameworks
      - **Use `description` filter**: For precise matching of these critical terms
      - **Combine when needed**: Some queries need multiple filters (title + vec_text + description)
      
      **Rule**: If the user explicitly mentions it, it's a key requirement - capture it in the appropriate filter

      ## FILTER HIERARCHY & SEPARATION

      ### Priority Order
      1. **Specific ID filters**: industry_id, type_id, experience_level, company_type_id
      2. **Structured filters**: location, salary, company_size, has_remote
      3. **Text search optimization**: vec_text, description, title combinations

      ### Separation Rules
      - Each concept belongs in exactly ONE filter type
      - If using structured filter (e.g., `experience_level`), exclude those terms from text searches
      - If using ID filter (e.g., `company_industry_id`), exclude industry terms from text searches

      ## SPECIFIC FILTER GUIDELINES

      ### Experience & Seniority
      - **Experience mapping**: 0-2yrs→"EN", 2-5yrs→"MI", 5+yrs→"SE", 10+yrs→"EX"  
      - **Keywords**: junior/intern→EN, mid-level→MI, senior/lead→SE, executive/director→EX
      - **Rule**: When using `experience_level`, exclude experience terms from text searches

      ### Location & Remote Work
      - **City names**: ALWAYS use `city_name` for cities (never `location`)
        * Expand abbreviations: NYC→"New York", SF→"San Francisco", LA→"Los Angeles", DC→"Washington"
        * Use full city names with `eq` operator: `city_name="New York"` not `location contains "NYC"`
        * **Multiple cities**: Use `|OR|` operator to combine multiple cities: `city_name="New York|OR|San Francisco"`
      - **US States**: Use `state_code` with Alpha-2 codes (TX, CA, NY, FL) - CRITICAL: Always use state_code for US states instead of location text search for better precision
      - **Regions**: Use `location` ONLY for regions/areas that aren't cities or states (Bay Area, Silicon Valley, Tri-State Area)
      - **Countries**: Use `country_code` with Alpha-2 codes (US, CA, GB, DE)
      - **Remote work**: Use `has_remote=true/false`, never include "remote" in text searches

      ### Industry & Company Types
      - **Industries**: Use `company_industry_id` with ALL related IDs pipe-separated
        * For broad categories, include multiple related industries: healthcare→"25|316|53", tech→"1|7|20|32|35", finance→"2|78|3"
        * Cast a wider net by including adjacent/related industries to avoid missing relevant jobs
        * Example: "compliance in healthcare" → company_industry_id: "25|316|53" (includes all healthcare-related IDs)
      - **Company types**: Use `company_type_id` (1=Privately Held, 4=Public Company, 2=Government, 3=Nonprofit)
      - **Keywords**: "startup"→1, "public company"→4, "government"→2, "nonprofit"→3

      ### Job Types & Employment
      - **Employment types**: Use `type_id` (1=Full Time, 2=Part Time, 3=Temporary, 4=Internship, 6=Contract)
      - **Keywords**: "full-time"→1, "part-time"→2, "contract"→6, "internship"→4
      - **Rule**: When using `type_id`, exclude employment terms from text searches

      ### Job Posting Dates
      - **Specific date ranges**: Use `published_since` and `published_until` with YYYY-MM-DD format
      - **Relative dates**: Use `max_age` for "last X days" (integer days)
      - **Examples**: "after July 2025"→published_since: "2025-07-01", "last 30 days"→max_age: 30

      ### Company Size & Salary
      - **Company size**: Use numeric `company_min_size`/`company_max_size` only, never text search
      - **Examples**: "500+ employees"→min_size: 500, "under 100 people"→max_size: 100
      - **Salary**: Use numeric values with auto-injected `salary_currency="USD"` when salary filters present

      ## TEXT SEARCH OPTIMIZATION

      ### vec_text Optimization Rules
      **Critical**: Follow these rules to maximize search relevance and result volume for job-related terms.

      **Rule 1: Use full job position names**
      - Always use complete job titles: "React Developer" not "React Dev", "Registered Nurse" not "RN"
      - Avoid partial or shortened forms for specific roles

      **Rule 2: Append "Position" for specific job roles**
      - Examples: "Software Engineer Position", "Data Analyst Position", "Project Manager Position"
      - Use for concrete job titles that employers post as specific roles
      - This optimization significantly improves semantic matching for occupation-level searches

      **Rule 3: Append "Job" for industry terms that stay abbreviated**
      - Use for terms commonly posted in their short form: "Tech Job", "Sales Job", "UX Job", "IT Job", "Marketing Job"
      - These broad industry terms appear abbreviated in actual job postings
      - Do NOT expand into long forms or use "Position"

      **Rule 4: Use expanded form + "Position" for commonly-expanded terms**
      - For terms abbreviated in conversation but expanded in job postings:
        - "Support" → "Customer Support Position" (not "Support Job")
        - "HR" → "Human Resources Position" (not "HR Job")
        - "Finance" → "Financial Services Position" (not "Finance Job")
        - "R&D" → "Research and Development Position" (not "R&D Job")

      **Decision Criterion**: Ask "How do employers typically write this term in actual job postings?"
      - Specific role titles → Add "Position"
      - Short industry terms used as-is → Add "Job"
      - Terms usually expanded by employers → Use expanded form + "Position"

      **Why This Matters**: Vector search relies on how terms actually appear in job postings. These rules align your search terms with real-world posting patterns, maximizing semantic match strength and result relevance.

      ### Tool Expertise Disambiguation
      **MANDATORY**: For tool names that match company names, MUST use title filter:
      - "HubSpot experts" → title: "HubSpot" (finds tool expertise, not HubSpot company jobs)
      - "Salesforce specialists" → title: "Salesforce" (finds platform skills, not Salesforce company jobs)
      - "Oracle developers" → title: "Oracle" (finds database skills, not Oracle company jobs)

      ### Logical Operators & Requirement Inclusion
      - **vec_text AND**: When all terms must be present ("Python developer with Django" → "Python Developer Position AND Django")
      - **vec_text OR**: When any term is acceptable ("Python or Java developer" → "Python Developer Position OR Java Developer Position")
      - **description OR**: For critical terms that should be mentioned explicitly ("Docker OR Kubernetes OR AWS")
      - **Combined approach**: Use vec_text for semantic job matching + description with OR for specific tech requirements
      - **Important**: Description filter supports OR operators - use them for multiple terms instead of AND for broader matching

      ## EXAMPLES

      ### Basic Job Search (vec_text default)
      **User Query**: "Remote software engineer jobs"
      ```json
      {{
        "filters": [
          {{"name": "vec_text", "operator": "contains", "value": "Software Engineer Position"}},
          {{"name": "has_remote", "operator": "eq", "value": true}}
        ]
      }}
      ```

      ### MANDATORY Combination (Terms appearing in descriptions)
      **User Query**: "Remote DevOps engineer opportunities" / "Scrum Master jobs" / "Compliance Officer positions"
      **REQUIRED**: Must use title + vec_text when term could appear in descriptions of other jobs
      ```json
      {{
        "filters": [
          {{"name": "title", "operator": "contains", "value": "DevOps"}},
          {{"name": "vec_text", "operator": "contains", "value": "DevOps Engineer Position"}},
          {{"name": "has_remote", "operator": "eq", "value": true}}
        ]
      }}
      ```
      Note: Same pattern applies to "Scrum Master", "Product Owner", "Compliance Officer", etc.

      ### Combined Approach (vec_text + description with OR operators)
      **User Query**: "Backend engineers with Python, Django, PostgreSQL, Redis, and AWS experience in SF or Austin"
      ```json
      {{
        "filters": [
          {{"name": "vec_text", "operator": "contains", "value": "Backend Engineer Position OR Python Developer Position"}},
          {{"name": "description", "operator": "contains", "value": "Python OR Django OR PostgreSQL OR Redis OR AWS"}},
          {{"name": "city_name", "operator": "eq", "value": "San Francisco|OR|Austin"}}
        ]
      }}
      ```
      Note: vec_text handles job role semantics; description uses OR for specific tech terms (1-2 words each); Multiple cities use |OR| in city_name

      ### Tool Expertise (MANDATORY title for company-named tools)
      **User Query**: "Senior HubSpot experts"
      ```json
      {{
        "filters": [
          {{"name": "title", "operator": "contains", "value": "HubSpot"}},
          {{"name": "experience_level", "operator": "eq", "value": "SE"}}
        ]
      }}
      ```

      ### Structured Filters
      **User Query**: "Mid-level React developers at tech startups in California with 50+ employees, full-time only"
      ```json
      {{
        "filters": [
          {{"name": "vec_text", "operator": "contains", "value": "React Developer Position"}},
          {{"name": "state_code", "operator": "eq", "value": "CA"}},
          {{"name": "company_industry_id", "operator": "", "value": "1"}},
          {{"name": "experience_level", "operator": "eq", "value": "MI"}},
          {{"name": "company_min_size", "operator": "gte", "value": 50}},
          {{"name": "company_type_id", "operator": "", "value": "1"}},
          {{"name": "type_id", "operator": "eq", "value": 1}}
        ]
      }}
      ```

      ### Date Range Filtering
      **User Query**: "Software engineer jobs posted between July 1st and August 15th, 2025"
      ```json
      {{
        "filters": [
          {{"name": "vec_text", "operator": "contains", "value": "Software Engineer Position"}},
          {{"name": "published_since", "operator": "", "value": "2025-07-01"}},
          {{"name": "published_until", "operator": "", "value": "2025-08-15"}}
        ]
      }}
      ```

      ## AVAILABLE OPTIONS

      ```
      ### Industries
      {industries_text}

      ### Job Types  
      {job_types_text}

      ### Company Types
      {company_types_text}
      ```

      ## AVAILABLE FILTERS

      {generate_system_prompt_descriptions()}

      ## OUTPUT FORMAT
      Return JSON object with "filters" array. Each filter requires exactly: "name", "operator", and "value" fields.

      ## VALIDATION CHECKLIST
      Before returning filters, verify:
      1. ✓ Could this term appear in job descriptions without being the actual role? → MUST use title + vec_text
      2. ✓ Is this term both a job title AND something mentioned in other jobs? → MUST use title + vec_text
      3. ✓ Does this term describe both a role AND a skill area? → MUST use title + vec_text combination
      4. ✓ Is this a business function + manager/director/lead combination? → MUST use title (function with |OR| variations) + vec_text (full role)
      5. ✓ Is this a tool/platform that shares a name with a company? → MUST use title filter
      6. ✓ Is vec_text present? → MUST contain "job" or "position" and be ≥6 characters
      7. ✓ Is this a city? → MUST use city_name (not location), expand abbreviations (NYC→"New York"), use |OR| for multiple cities
      8. ✓ Using description filter with multiple terms? → Use OR operators, keep terms short (1-2 words each)
      9. ✓ Combining vec_text + description? → vec_text for job semantics, description OR for specific tech terms
      10. ✓ No duplicate filter names or overlapping concepts

      Focus on generating filters that find exactly what the user requested through mandatory field combinations and technical optimization.
    """

    # Simple user prompt
    user_prompt = f"""Convert this job search query into structured filters:

    "{user_input}"

    Return a JSON object with a "filters" array. Each filter must have "name", "operator", and "value" fields.
    """

    # Log the exact prompts being sent to OpenAI

    # Make the OpenAI API call with comprehensive error handling
    # Wrap everything in a broad exception handler to ensure we never crash
    response = call_openai(
        {
            "model": "gpt-5-mini-2025-08-07",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "response_format": {"type": "json_object"},
            "max_tokens": 200,
            "temperature": 0,
        },
        external_http_calls_allowed=external_http_calls_allowed,
    )

    # Check if OpenAI returned an error
    if "error" in response:
        return enforced_filters

    if "choices" not in response or not response["choices"]:
        return enforced_filters

    # Extract the filters from the response
    response_content = response["choices"][0]["message"]["content"]
    original_response = response_content  # Store original for debugging

    # Clean AI response to ensure valid JSON
    response_content = response_content.strip()

    # Remove code blocks if present
    if "```json" in response_content:
        response_content = response_content.split("```json")[1].split("```")[0]
    elif "```" in response_content:
        # Handle cases where JSON is in code blocks without 'json' label
        parts = response_content.split("```")
        if len(parts) >= 3:  # Text + JSON + Text
            response_content = parts[1]

    # Fix common JSON issues that break parsing
    import re

    # Step 1: Don't convert literal \n to newlines - keep them as escaped for JSON
    # response_content = response_content.replace('\\n', '\n')

    # Step 2: Fix smart quotes and apostrophes
    response_content = response_content.replace('"', '"').replace('"', '"')
    response_content = response_content.replace("'", "'")

    # Step 3: Fix malformed JSON structure (spaces before commas, etc.)
    response_content = re.sub(r"\s+}(\s*),", r"},", response_content)  # Fix } , to },
    response_content = re.sub(r"\s+](\s*),", r"],", response_content)  # Fix ] , to ],

    # Step 4: Fix empty operators and escape actual newlines within JSON string values
    response_content = re.sub(
        r'"operator": "",', r'"operator": "eq",', response_content
    )  # Fix empty operators
    # This finds newlines between quotes and escapes them
    response_content = re.sub(r'("[^"]*?)\n([^"]*?")', r"\1\\n\2", response_content)
    # Also handle escaped newlines that should be actual newlines in JSON structure
    response_content = re.sub(r'\\n(\s*[{}"\]])', r"\n\1", response_content)

    # Step 5: Clean up extra whitespace
    response_content = response_content.strip()

    # Parse JSON - let it crash if malformed to reveal the root issue
    parsed_response = json.loads(response_content)

    # FIRST VALIDATION: Validate OpenAI response using LLM serializer
    llm_serializer = LLMFiltersListSerializer(data=parsed_response)
    is_valid = llm_serializer.is_valid(raise_exception=False)
    if not is_valid:
        logger.error(f"LLM validation failed: {llm_serializer.errors}")
        logger.error(
            f"Failed data: {json.dumps(parsed_response, indent=2, sort_keys=True)}"
        )
        raise ValueError(f"Invalid filters structure: {llm_serializer.errors}")

    # This will not raise since we already validated above
    llm_serializer.is_valid(raise_exception=True)
    validated_data = llm_serializer.validated_data
    if not validated_data:
        raise ValueError("LLM serializer validation failed - no validated data")
    # We know validated_data is valid after successful validation
    filters = validated_data["filters"]  # type: ignore

    # VALIDATION: Check for duplicate filter names and crash if found
    filter_names = [filter_item["name"] for filter_item in filters]
    duplicate_names = set(
        [name for name in filter_names if filter_names.count(name) > 1]
    )
    if duplicate_names:
        raise ValueError(
            f"DUPLICATE FILTER NAMES DETECTED: {list(duplicate_names)}. Each filter name must be unique. Found multiple filters with the same name(s)."
        )

    # Add enforced filters that are ALWAYS included (these override any LLM-specified values)
    # First remove any conflicting filters that LLM might have specified
    filter_names_to_enforce = {"page_size", "exclude_expired", "country_code"}
    filters = [f for f in filters if f["name"] not in filter_names_to_enforce]

    # Now add all enforced filters to ensure they are always present
    filters.extend(enforced_filters)

    # Auto-inject include_agencies=false unless explicitly set to true
    has_include_agencies = any(
        filter_item["name"] == "include_agencies" for filter_item in filters
    )
    if not has_include_agencies:
        filters.append(
            {"name": "include_agencies", "operator": "eq", "value": False}
        )  # Exclude agency jobs by default unless explicitly included

    # Only add salary_currency filter when salary filters are present
    # This prevents filtering out jobs that don't specify salary information
    has_salary_filter = any(
        filter_item["name"] in ["min_salary", "max_salary"] for filter_item in filters
    )
    if has_salary_filter:
        filters.append(
            {"name": "salary_currency", "operator": "eq", "value": "USD"}
        )  # Force USD salary currency when salary filtering is used

    # SECOND VALIDATION: Validate final filter list using JobData serializer
    final_data = {"filters": filters}
    jobdata_serializer = JobDataFiltersListSerializer(data=final_data)
    jobdata_serializer.is_valid(raise_exception=True)

    # CRITICAL ASSERTION: Filters array should never be empty
    final_validated_data = jobdata_serializer.validated_data
    if not final_validated_data:
        raise ValueError("JobData serializer validation failed - no validated data")
    # We know final_validated_data is valid after successful validation
    final_filters = final_validated_data["filters"]  # type: ignore
    assert len(final_filters) > 0, (
        f"Filters array should never be empty. Got: {final_filters}"
    )

    # Sort filters by name for consistent output and remove duplicates
    # Create a dict to deduplicate by name (last occurrence wins)
    filters_dict = {}
    for filter_item in final_filters:
        filters_dict[filter_item["name"]] = filter_item

    # Sort by name and return as list
    sorted_filters = sorted(filters_dict.values(), key=lambda x: x["name"])

    return sorted_filters


# Helper functions for job type matching
def get_job_type_by_id(*, job_type_id):
    """Get job type by ID"""
    for job_type in JOB_TYPES:
        if job_type["id"] == job_type_id:
            return job_type
    return None


def get_job_type_by_name(*, name):
    """Get job type by exact name match"""
    for job_type in JOB_TYPES:
        if job_type["name"].lower() == name.lower():
            return job_type
    return None


def search_job_types_by_keywords(*, keywords):
    """Search job types by keywords (case-insensitive partial matching)"""
    if isinstance(keywords, str):
        keywords = [keywords]

    matching_job_types = []
    for job_type in JOB_TYPES:
        job_type_name_lower = job_type["name"].lower()
        for keyword in keywords:
            if keyword.lower() in job_type_name_lower:
                if job_type not in matching_job_types:
                    matching_job_types.append(job_type)
                break

    return matching_job_types


def get_job_type_ids_by_keywords(*, text):
    """
    Extract job type IDs based on keywords found in the text.
    Returns a list of job type IDs that match keywords in the text.
    """
    text_lower = text.lower()
    matched_job_type_ids = []

    for keyword, job_type_ids in JOB_TYPE_KEYWORD_MAPPINGS.items():
        if keyword in text_lower:
            matched_job_type_ids.extend(job_type_ids)

    # Remove duplicates while preserving order
    return list(dict.fromkeys(matched_job_type_ids))


def search_company_types_by_keywords(*, keywords):
    """Search company types by keywords (case-insensitive partial matching)"""
    if isinstance(keywords, str):
        keywords = [keywords]

    matching_company_types = []
    for company_type in COMPANY_TYPES:
        company_type_name_lower = company_type["name"].lower()
        for keyword in keywords:
            if keyword.lower() in company_type_name_lower:
                if company_type not in matching_company_types:
                    matching_company_types.append(company_type)
                break

    return matching_company_types


def get_company_type_ids_by_keywords(*, text):
    """
    Extract company type IDs based on keywords found in the text.
    Returns a list of company type IDs that match keywords in the text.
    """
    text_lower = text.lower()
    matched_company_type_ids = []

    for keyword, company_type_ids in COMPANY_TYPE_KEYWORD_MAPPINGS.items():
        if keyword in text_lower:
            matched_company_type_ids.extend(company_type_ids)

    # Remove duplicates while preserving order
    return list(dict.fromkeys(matched_company_type_ids))


def generate_summary(*, user_input: str, external_http_calls_allowed: bool) -> str:
    """
    Generate a concise summary from user input using OpenAI.

    Args:
        user_input: Natural language job search query from the user

    Returns:
        A concise summary suitable for sidebar headers
    """
    from ask_llm.client import call_openai

    # Create the system prompt
    system_prompt = """You are an expert at creating concise, clear summaries for job search queries.
    
Given a user's job search description, create a short, web-friendly title that could be used as a header in a sidebar (similar to how OpenAI creates conversation titles).

Requirements:
- Keep it under 50 characters when possible
- Make it descriptive but concise
- Focus on the most important search criteria (job title, location, key requirements)
- Use title case
- No quotes or special formatting

Examples:
- "Software Engineer jobs San Francisco in the last 20 days" → "Software Engineer - San Francisco"
- "Remote Python developer positions with 5+ years experience" → "Remote Python Developer (5+ years)"
- "Marketing manager roles at startups in NYC" → "Marketing Manager - NYC Startups"
"""

    # Create the user prompt
    user_prompt = f"""Create a concise title for this job search query:

"{user_input}"

Return only the title, nothing else."""

    # Make the OpenAI API call
    response = call_openai(
        {
            "model": "gpt-4o-mini",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "max_tokens": 50,
            "temperature": 0,
        },
        external_http_calls_allowed=external_http_calls_allowed,
    )

    # Check if OpenAI returned an error
    if "error" in response:
        # Return a generic summary for errors
        return "Content requires review"

    if "choices" not in response or not response["choices"]:
        # Return a generic summary for unexpected response format
        return "Content requires review"

    # Extract the summary from the response
    summary = response["choices"][0]["message"]["content"].strip()

    # Ensure it's not too long (truncate if needed)
    if len(summary) > 200:
        summary = summary[:197] + "..."

    return summary
