#!/usr/bin/env python3
"""
Process e2e test files and generate AI descriptions for better understanding.

This script:
1. Scans all e2e test collections
2. Extracts meaningful test data
3. Uses OpenAI to generate descriptions and coverage analysis
4. Saves processed data to public/ for frontend consumption
"""

import json
import os
from pathlib import Path
from typing import Dict, List, Any
import sys

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None

# Add the project root to the Python path so we can import Django modules
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

# Load environment variables
env_file = project_root / ".env.local.main"
if env_file.exists() and load_dotenv:
    load_dotenv(env_file)

# Setup Django environment
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django

django.setup()

from endflow.outgoing_requests import openai


def extract_test_data(collection_path: Path) -> Dict[str, Any] | None:
    """Extract meaningful data from an e2e test collection."""
    test_files = sorted(collection_path.glob("*.json"))

    # Skip request_logs directory
    test_files = [f for f in test_files if f.parent.name != "request_logs"]

    if not test_files:
        return None

    # Read the first test file to get user input and basic info
    try:
        with open(test_files[0], "r") as f:
            first_test = json.load(f)
    except (json.JSONDecodeError, FileNotFoundError):
        return None

    # Extract user input (the main thing being tested)
    user_input = first_test.get("json_input", {}).get("user_input", "")
    if not user_input:
        return None

    # Read all test files to understand the flow and extract filters
    test_flow = []
    filters_tested = []
    enrichments_tested = []
    actual_filters_json = []  # Store the full filter objects

    for test_file in test_files:
        try:
            with open(test_file, "r") as f:
                test_data = json.load(f)

            flow_step = {
                "file": test_file.name,
                "method": test_data.get("method", ""),
                "url": test_data.get("url", ""),
                "status_code": test_data.get("status_code", ""),
                "has_assertions": "assertions" in test_data,
                "assertion_count": len(test_data.get("assertions", [])),
            }

            # Extract key output information for context
            json_output = test_data.get("json_output", {})
            if json_output:
                # Extract actual filters being tested
                if "filters" in json_output:
                    filters_data = json_output["filters"]
                    # Check if filters is actually a list of filter objects (not a masked string)
                    if isinstance(filters_data, list):
                        flow_step["filters_applied"] = len(filters_data)
                        # Store the complete filters JSON (only once per collection)
                        if not actual_filters_json and filters_data:
                            actual_filters_json = filters_data

                        for filter_item in filters_data:
                            # Ensure filter_item is a dictionary before calling .get()
                            if isinstance(filter_item, dict):
                                filter_name = filter_item.get("name", "")
                                if filter_name and filter_name not in filters_tested:
                                    filters_tested.append(filter_name)
                    elif isinstance(filters_data, str) and filters_data == "{{MASKED}}":
                        # Handle masked data - skip processing but set numeric value
                        flow_step["filters_applied"] = 0
                    else:
                        # Log unexpected filter data format for debugging
                        print(
                            f"    Warning: Unexpected filters format in {test_file.name}: {type(filters_data)}"
                        )

                # Extract AI enrichments
                if "ai_enrichments" in json_output:
                    enrichments_data = json_output["ai_enrichments"]
                    # Check if enrichments is actually a list (not a masked string)
                    if isinstance(enrichments_data, list):
                        for enrichment in enrichments_data:
                            # Ensure enrichment is a dictionary before calling .get()
                            if isinstance(enrichment, dict):
                                enrichment_name = enrichment.get(
                                    "column_name", ""
                                ) or enrichment.get("name", "")
                                if (
                                    enrichment_name
                                    and enrichment_name not in enrichments_tested
                                ):
                                    enrichments_tested.append(enrichment_name)
                    elif (
                        isinstance(enrichments_data, str)
                        and enrichments_data == "{{MASKED}}"
                    ):
                        # Handle masked data - skip processing
                        pass
                    else:
                        # Log unexpected enrichment data format for debugging
                        print(
                            f"    Warning: Unexpected ai_enrichments format in {test_file.name}: {type(enrichments_data)}"
                        )

                if "processing_status" in json_output:
                    flow_step["processing_status"] = json_output["processing_status"]
                if "data" in json_output:
                    data_field = json_output["data"]
                    # Check if data is actually a list or dict, not a masked string
                    if isinstance(data_field, (list, dict)):
                        if isinstance(data_field, list):
                            flow_step["results_count"] = len(data_field)
                            # Store the actual data for display in frontend
                            flow_step["data"] = data_field
                        elif isinstance(data_field, dict):
                            # Handle case where data is a dict with 'results' field
                            if "results" in data_field and isinstance(
                                data_field["results"], list
                            ):
                                flow_step["results_count"] = len(data_field["results"])
                                flow_step["data"] = data_field["results"]
                            else:
                                flow_step["results_count"] = 1
                                flow_step["data"] = [data_field]
                    elif isinstance(data_field, str) and data_field == "{{MASKED}}":
                        # Handle masked data - skip processing but set numeric value
                        flow_step["results_count"] = 0
                    else:
                        # Log unexpected data format for debugging
                        print(
                            f"    Warning: Unexpected data format in {test_file.name}: {type(data_field)}"
                        )

            test_flow.append(flow_step)

        except (json.JSONDecodeError, FileNotFoundError):
            continue

    return {
        "workflow_run_name": collection_path.name,
        "user_input": user_input,
        "test_flow": test_flow,
        "total_steps": len(test_flow),
        "has_assertions": any(step["has_assertions"] for step in test_flow),
        "filters_tested": filters_tested,
        "enrichments_tested": enrichments_tested,
        "filters_json": actual_filters_json,  # Include the full filter objects
    }


def generate_test_quality_score(
    test_data: Dict[str, Any], external_http_calls_allowed: bool = True
) -> Dict[str, Any]:
    """Generate AI quality score for how well actual data output matches user input intent."""

    # If external calls not allowed, return minimal data
    if not external_http_calls_allowed:
        return {
            "character_count": len(test_data["user_input"]),
            "quality_score": None,
            "error": "External HTTP calls not allowed",
        }

    # Find actual data output from the test flow (usually in the 4th step)
    data_sample = []
    data_step_info = "No data found"

    for step in test_data["test_flow"]:
        if step.get("data") and len(step["data"]) > 0:
            data_sample = step["data"][:5]  # Take first 5 records for analysis
            data_step_info = (
                f"Found {len(step['data'])} total results in {step['file']}"
            )
            break

    if not data_sample:
        return {
            "character_count": len(test_data["user_input"]),
            "quality_score": None,
            "reasoning": "No data output found to evaluate",
            "error": "No data results in test flow",
        }

    # Create a detailed summary of the actual data for AI analysis
    data_summary = []
    for i, record in enumerate(data_sample):
        if isinstance(record, dict):
            # Extract key fields for evaluation
            summary = {}
            if "company" in record:
                if isinstance(record["company"], dict):
                    summary["company"] = record["company"].get("name", "N/A")
                else:
                    summary["company"] = str(record["company"])

            summary["location"] = record.get("location", "N/A")
            summary["title"] = record.get("title", "N/A")
            summary["experience_level"] = record.get("experience_level", "N/A")
            summary["has_remote"] = record.get("has_remote", False)

            # Add job description - this contains the most context!
            description = record.get("description", "")
            if description:
                # Clean up HTML tags for better readability but keep content
                import re

                # Remove HTML tags but keep the text content
                clean_description = re.sub(r"<[^>]+>", " ", description)
                # Clean up extra whitespace
                clean_description = re.sub(r"\s+", " ", clean_description).strip()
                # Truncate if very long to stay within token limits
                if len(clean_description) > 1000:
                    clean_description = clean_description[:1000] + "..."
                summary["description"] = clean_description
            else:
                summary["description"] = "No description available"

            # Add salary information if available
            if "salary_min" in record or "salary_max" in record:
                salary_info = []
                if record.get("salary_min"):
                    salary_info.append(f"min: {record['salary_min']}")
                if record.get("salary_max"):
                    salary_info.append(f"max: {record['salary_max']}")
                if record.get("salary_currency"):
                    salary_info.append(record["salary_currency"])
                summary["salary"] = ", ".join(salary_info) if salary_info else "N/A"

            # Add any other relevant fields
            if "industry" in record:
                summary["industry"] = record.get("industry", "N/A")
            if "company_size" in record:
                summary["company_size"] = record.get("company_size", "N/A")
            if "published" in record:
                summary["published"] = record.get("published", "N/A")

            data_summary.append(summary)

    # Analyze filters and enrichments used to detect classification errors
    filters_used = [
        filter_name.get("name", filter_name)
        if isinstance(filter_name, dict)
        else str(filter_name)
        for filter_name in test_data.get("filters_tested", [])
    ]
    enrichments_used = test_data.get("enrichments_tested", [])
    user_input_lower = test_data["user_input"].lower()

    # Detect potential filter/enrichment misclassifications
    classification_issues = []

    # Check for experience-related terms that should use experience_level filter
    experience_terms = [
        "junior",
        "senior",
        "entry level",
        "mid level",
        "experienced",
        "years experience",
        "2+ years",
        "5+ years",
        "lead",
        "principal",
    ]
    has_experience_terms = any(term in user_input_lower for term in experience_terms)
    has_experience_filter = "experience_level" in filters_used
    if has_experience_terms and not has_experience_filter:
        classification_issues.append(
            "Experience terms detected but experience_level filter not used"
        )

    # Check for company size terms that should use size filters
    size_terms = [
        "employees",
        "company size",
        "small company",
        "large company",
        "startup",
        "under 50",
        "over 100",
        "500+ employees",
        "team size",
    ]
    has_size_terms = any(term in user_input_lower for term in size_terms)
    has_size_filters = any(
        filter_name in ["company_min_size", "company_max_size", "company_type_id"]
        for filter_name in filters_used
    )
    if has_size_terms and not has_size_filters:
        classification_issues.append(
            "Company size terms should use company size filters"
        )

    # Check for remote work terms
    remote_terms = ["remote", "work from home", "wfh", "hybrid"]
    has_remote_terms = any(term in user_input_lower for term in remote_terms)
    has_remote_filter = "has_remote" in filters_used
    if has_remote_terms and not has_remote_filter:
        classification_issues.append("Remote work terms should use has_remote filter")

    # Check for salary/compensation terms that should use salary filters
    salary_terms = [
        "$",
        "salary",
        "compensation",
        "pay",
        "per hour",
        "per year",
        "annual",
        "hourly",
    ]
    has_salary_terms = any(term in user_input_lower for term in salary_terms)
    has_salary_filters = any(
        filter_name in ["min_salary", "max_salary"] for filter_name in filters_used
    )
    if has_salary_terms and not has_salary_filters:
        classification_issues.append(
            "Salary terms should use min_salary/max_salary filters"
        )

    classification_issues_text = (
        ". ".join(classification_issues)
        if classification_issues
        else "No classification issues detected"
    )

    prompt = (
        f"""
    Rate the quality of job search results (1-5) considering both result relevance AND filter classification accuracy.

    User Query: "{test_data["user_input"]}"
    Filters Used: {", ".join(filters_used) if filters_used else "None"}
    Classification Issues: {classification_issues_text}

    Actual Results:
    """
        + "\n".join(
            [
                f"Job {i + 1}: {job.get('title', 'N/A')} at {job.get('company', 'N/A')}, {job.get('location', 'N/A')}, Remote: {job.get('has_remote', False)}"
                for i, job in enumerate(data_summary)
            ]
        )
        + f"""

    Data Context: {data_step_info}

    Scoring Guidelines:
    - 5: Perfect match AND correct filter classification
    - 4: Good results with minor gaps OR slight classification issues  
    - 3: Moderate relevance OR noticeable classification problems
    - 2: Poor results OR major filter misclassification
    - 1: Irrelevant results OR severe classification errors

    Classification Rules:
    - Experience terms (junior, senior, etc.) → should use experience_level filter
    - Company size (employees, etc.) → should use company size filters
    - Remote work → should use has_remote filter
    - Salary terms → should use salary filters

    Provide JSON: {{"quality_score": <1-5>, "reasoning": "<brief 1-2 sentence explanation>"}}
    """
    )

    # Prepare the request
    request_data = {
        "model": "gpt-4o",
        "messages": [
            {
                "role": "system",
                "content": "You are an expert at evaluating job search test quality. Provide clear, structured analysis in JSON format.",
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0,
        "max_tokens": 800,
    }

    try:
        # Check if we should use Azure OpenAI or regular OpenAI
        azure_endpoint = os.getenv("AZURE_OPENAI_ENDPOINT")
        azure_key = os.getenv("AZURE_OPENAI_API_KEY")
        openai_key = os.getenv("OPENAI_API_KEY")

        if azure_endpoint and azure_key:
            # Use Azure OpenAI
            url = azure_endpoint
            headers = {"api-key": azure_key, "Content-Type": "application/json"}
            print(f"Using Azure OpenAI endpoint: {azure_endpoint}")
        elif openai_key:
            # Use standard OpenAI
            url = "https://api.openai.com/v1/chat/completions"
            headers = {
                "Authorization": f"Bearer {openai_key}",
                "Content-Type": "application/json",
            }
            print(f"Using standard OpenAI API")
        else:
            raise Exception(
                "No OpenAI API key found. Set either OPENAI_API_KEY or both AZURE_OPENAI_API_KEY and AZURE_OPENAI_ENDPOINT"
            )

        # Use the existing OpenAI module
        response = openai.post(
            url,
            external_http_calls_allowed=external_http_calls_allowed,
            json=request_data,
            headers=headers,
        )

        # Debug: Print response structure to understand the issue
        print(f"OpenAI Response Status: {response.status_code}")

        try:
            response_data = response.json()
        except Exception as json_error:
            print(f"Failed to parse OpenAI response as JSON: {json_error}")
            # Try to get response content for debugging, handle different response types
            try:
                content = getattr(
                    response, "content", getattr(response, "text", str(response))
                )[:500]
                print(f"Raw response content: {content}...")
            except Exception:
                print("Could not access response content for debugging")
            raise Exception(f"OpenAI response is not valid JSON: {json_error}")

        if response.status_code != 200:
            print(f"OpenAI Response: {response_data}")
            raise Exception(
                f"OpenAI API error: {response.status_code} - {response_data}"
            )

        # Check if response has expected structure
        if not isinstance(response_data, dict):
            print(
                f"OpenAI response is not a dictionary: {type(response_data)} - {response_data}"
            )
            raise Exception(
                f"OpenAI response is not a dictionary, got: {type(response_data)}"
            )

        if "choices" not in response_data:
            print(f"Unexpected OpenAI response structure: {response_data}")
            response_keys = (
                list(response_data.keys())
                if isinstance(response_data, dict)
                else "N/A (not a dict)"
            )
            raise Exception(
                f"OpenAI response missing 'choices' field. Response keys: {response_keys}"
            )

        if not response_data["choices"]:
            raise Exception("OpenAI response has empty choices array")

        ai_content = response_data["choices"][0]["message"]["content"]

        # Try to parse as JSON, handle markdown code blocks
        try:
            # Clean up markdown code blocks if present
            cleaned_content = ai_content.strip()
            if cleaned_content.startswith("```json"):
                cleaned_content = cleaned_content[7:]  # Remove ```json
            if cleaned_content.startswith("```"):
                cleaned_content = cleaned_content[3:]  # Remove ```
            if cleaned_content.endswith("```"):
                cleaned_content = cleaned_content[:-3]  # Remove ending ```

            cleaned_content = cleaned_content.strip()
            result = json.loads(cleaned_content)
            # Add character count
            result["character_count"] = len(test_data["user_input"])
            return result

        except json.JSONDecodeError as e:
            print(f"Failed to parse AI response as JSON: {e}")
            print(f"AI content: {ai_content[:200]}...")

            # Return minimal data if AI fails
            return {
                "character_count": len(test_data["user_input"]),
                "quality_score": None,
                "reasoning": "Failed to parse AI response",
                "error": f"JSON parse error: {str(e)}",
            }

    except Exception as e:
        print(
            f"Error generating AI quality score for {test_data['workflow_run_name']}: {str(e)}"
        )

        # Return minimal data on error
        return {
            "character_count": len(test_data["user_input"]),
            "quality_score": None,
            "reasoning": "Error during AI analysis",
            "error": f"OpenAI error: {str(e)}",
        }


def generate_test_recommendations(
    all_filters_tested: set,
    processed_tests: Dict[str, Any],
    external_http_calls_allowed: bool = True,
) -> List[Dict[str, Any]]:
    """Generate AI-powered test recommendations based on coverage gaps."""

    if not external_http_calls_allowed:
        return []

    # Known filter types from schema
    known_filters = [
        "city_name",
        "location",
        "company",
        "company_industry_id",
        "company_type_id",
        "experience_level",
        "has_remote",
        "type_id",
        "max_age",
        "min_salary",
        "max_salary",
        "salary_currency",
        "language",
        "vec_text",
        "description",
        "title",
        "company_min_size",
        "company_max_size",
        "company_founded_after",
        "company_founded_before",
        "company_founded_in",
        "include_agencies",
        "company_is_agency",
        "country_code",
        "vector_search",
        "page_size",
        "exclude_expired",
    ]

    untested_filters = [f for f in known_filters if f not in all_filters_tested]

    # Get sample of existing tests for context
    existing_test_samples = []
    for test_name, test_data in list(processed_tests.items())[:5]:
        existing_test_samples.append(
            f"'{test_data['user_input']}' -> filters: {test_data.get('filters_tested', [])}"
        )

    prompt = f"""
    Generate test recommendations for an Endflow job search system based on missing filter coverage.

    TESTED FILTERS: {sorted(list(all_filters_tested))}
    UNTESTED FILTERS: {untested_filters}
    
    EXISTING TEST EXAMPLES:
    {chr(10).join(existing_test_samples)}

    Generate 5 specific test suggestions that would improve coverage. Focus on:
    1. Untested filters that are commonly used
    2. Important filter combinations we're missing
    3. Edge cases that could break the system

    Provide JSON array with:
    - "description": Clear test description (what to search for)
    - "priority": "high", "medium", or "low"
    - "filters_needed": Array of filter names this test would exercise
    - "reasoning": Why this test is important

    Make test descriptions realistic user queries, not technical descriptions.
    """

    request_data = {
        "model": "gpt-4o",
        "messages": [
            {
                "role": "system",
                "content": "You are an expert at designing comprehensive test suites for job search systems.",
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.4,
        "max_tokens": 1000,
    }

    try:
        # Check API configuration
        azure_endpoint = os.getenv("AZURE_OPENAI_ENDPOINT")
        azure_key = os.getenv("AZURE_OPENAI_API_KEY")
        openai_key = os.getenv("OPENAI_API_KEY")

        if azure_endpoint and azure_key:
            url = azure_endpoint
            headers = {"api-key": azure_key, "Content-Type": "application/json"}
        elif openai_key:
            url = "https://api.openai.com/v1/chat/completions"
            headers = {
                "Authorization": f"Bearer {openai_key}",
                "Content-Type": "application/json",
            }
        else:
            print("No OpenAI API key found for recommendations")
            return []

        response = openai.post(
            url,
            external_http_calls_allowed=external_http_calls_allowed,
            json=request_data,
            headers=headers,
        )

        if response.status_code != 200:
            print(f"OpenAI API error for recommendations: {response.status_code}")
            return []

        response_data = response.json()
        ai_content = response_data["choices"][0]["message"]["content"]

        # Clean and parse JSON
        cleaned_content = ai_content.strip()
        if cleaned_content.startswith("```json"):
            cleaned_content = cleaned_content[7:]
        if cleaned_content.startswith("```"):
            cleaned_content = cleaned_content[3:]
        if cleaned_content.endswith("```"):
            cleaned_content = cleaned_content[:-3]

        return json.loads(cleaned_content.strip())

    except Exception as e:
        print(f"Error generating AI recommendations: {str(e)}")
        return []


def process_all_tests(external_http_calls_allowed: bool = True) -> Dict[str, Any]:
    """Process all e2e test collections and generate quality scores."""

    e2e_dir = project_root / "e2e"
    if not e2e_dir.exists():
        raise FileNotFoundError(f"e2e directory not found: {e2e_dir}")

    processed_tests = {}
    # Look for test collections in text_to_filters directory
    text_to_filters_dir = e2e_dir / "text_to_filters"
    if text_to_filters_dir.exists():
        test_collections = [
            d for d in text_to_filters_dir.iterdir() if d.is_dir() and d.name != "cache"
        ]
    else:
        test_collections = []

    print(f"Found {len(test_collections)} test collections to process...")

    for collection_dir in test_collections:
        print(f"Processing {collection_dir.name}...")

        try:
            # Extract test data
            test_data = extract_test_data(collection_dir)
            if not test_data:
                print(f"  Skipping {collection_dir.name} - no valid test data found")
                continue

            # Generate AI quality score
            quality_analysis = generate_test_quality_score(
                test_data, external_http_calls_allowed
            )

            # Combine all information
            processed_tests[collection_dir.name] = {
                **test_data,
                **quality_analysis,
                "processed_at": __import__("datetime").datetime.now().isoformat(),
            }

            print(f"  ✓ Processed {collection_dir.name}")

        except Exception as e:
            print(f"  ❌ Error processing {collection_dir.name}: {str(e)}")
            print(f"  Error type: {type(e)}")
            import traceback

            print(f"  Traceback: {traceback.format_exc()}")
            # Continue processing other collections
            continue

    # Aggregate filter coverage and data quality
    all_filters_tested = set()
    data_quality_insights = {
        "total_results_across_tests": 0,
        "tests_with_zero_results": 0,
        "avg_results_per_test": 0,
        "unique_companies": set(),
        "unique_locations": set(),
        "tests_by_result_count": {"low": 0, "medium": 0, "high": 0},
    }

    for test_name, test in processed_tests.items():
        all_filters_tested.update(test.get("filters_tested", []))

        # Analyze data quality from test results
        for step in test.get("test_flow", []):
            if step.get("results_count") is not None:
                result_count = step["results_count"]
                data_quality_insights["total_results_across_tests"] += result_count

                if result_count == 0:
                    data_quality_insights["tests_with_zero_results"] += 1
                elif result_count <= 5:
                    data_quality_insights["tests_by_result_count"]["low"] += 1
                elif result_count <= 20:
                    data_quality_insights["tests_by_result_count"]["medium"] += 1
                else:
                    data_quality_insights["tests_by_result_count"]["high"] += 1

                # Extract company and location diversity from actual data
                if step.get("data") and isinstance(step["data"], list):
                    for record in step["data"]:
                        if isinstance(record, dict):
                            company_field = record.get("company")
                            if isinstance(company_field, dict) and company_field.get(
                                "name"
                            ):
                                data_quality_insights["unique_companies"].add(
                                    company_field["name"]
                                )
                            elif isinstance(company_field, str):
                                data_quality_insights["unique_companies"].add(
                                    company_field
                                )

                            location_field = record.get("location")
                            if isinstance(location_field, str):
                                data_quality_insights["unique_locations"].add(
                                    location_field
                                )

    # Calculate averages and convert sets to counts
    test_count = len(
        [
            t
            for t in processed_tests.values()
            if any(s.get("results_count") is not None for s in t.get("test_flow", []))
        ]
    )
    if test_count > 0:
        data_quality_insights["avg_results_per_test"] = round(
            data_quality_insights["total_results_across_tests"] / test_count, 1
        )

    data_quality_insights["unique_companies"] = len(
        data_quality_insights["unique_companies"]
    )
    data_quality_insights["unique_locations"] = len(
        data_quality_insights["unique_locations"]
    )

    # Known filter types from schema
    known_filters = [
        "city_name",
        "location",
        "company",
        "company_industry_id",
        "company_type_id",
        "experience_level",
        "has_remote",
        "type_id",
        "max_age",
        "min_salary",
        "max_salary",
        "salary_currency",
        "language",
        "vec_text",
        "description",
        "title",
        "company_min_size",
        "company_max_size",
        "company_founded_after",
        "company_founded_before",
        "company_founded_in",
        "include_agencies",
        "company_is_agency",
        "country_code",
        "vector_search",
        "page_size",
        "exclude_expired",
    ]

    untested_filters = [f for f in known_filters if f not in all_filters_tested]

    # Generate AI-powered test recommendations
    test_recommendations = generate_test_recommendations(
        all_filters_tested, processed_tests, external_http_calls_allowed
    )

    return {
        "tests": processed_tests,
        "summary": {
            "total_collections": len(processed_tests),
            "processed_at": __import__("datetime").datetime.now().isoformat(),
            "filters_tested": sorted(list(all_filters_tested)),
            "untested_filters": untested_filters,
            "coverage_insights": {
                "filter_coverage_percentage": round(
                    len(all_filters_tested) / len(known_filters) * 100, 1
                ),
            },
            "data_quality": data_quality_insights,
            "test_recommendations": test_recommendations,
        },
    }


def save_processed_data(processed_data: Dict[str, Any]) -> None:
    """Save processed test data to public directory."""

    # Create output directory
    output_dir = project_root / "public" / "e2e_analysis"
    output_dir.mkdir(parents=True, exist_ok=True)

    # Save main processed data
    output_file = output_dir / "processed_tests.json"
    with open(output_file, "w") as f:
        json.dump(processed_data, f, indent=2)

    print(f"Saved processed data to {output_file}")

    # Save individual test files for easier frontend consumption
    tests_dir = output_dir / "tests"
    tests_dir.mkdir(exist_ok=True)

    for test_name, test_data in processed_data["tests"].items():
        test_file = tests_dir / f"{test_name}.json"
        with open(test_file, "w") as f:
            json.dump(test_data, f, indent=2)

    print(f"Saved {len(processed_data['tests'])} individual test files to {tests_dir}")


def main():
    """Main entry point."""
    import sys

    # Check for skip flag
    skip_processing = "--skip-processing" in sys.argv or "--skip" in sys.argv

    if skip_processing:
        print("🔍 Loading existing test analysis...")
        try:
            # Load existing processed data
            output_file = (
                project_root / "public" / "e2e_analysis" / "processed_tests.json"
            )
            if not output_file.exists():
                print(
                    "❌ No existing processed data found. Run without --skip-processing first."
                )
                return 1

            with open(output_file, "r") as f:
                processed_data = json.load(f)

            print(
                f"📁 Loaded existing data with {len(processed_data.get('tests', {}))} test collections"
            )

        except Exception as e:
            print(f"❌ Error loading existing data: {str(e)}")
            return 1
    else:
        print("🔍 Processing e2e tests...")

        # Determine if external HTTP calls are allowed (check for test/dev environment)
        external_http_calls_allowed = True  # Default to True for this script

        try:
            # Process all tests
            processed_data = process_all_tests(external_http_calls_allowed)

            # Save to public directory
            save_processed_data(processed_data)

        except Exception as e:
            print(f"❌ Error processing tests: {str(e)}")
            return 1

    # Show summary for both cases (processed or loaded)
    try:
        print(
            f"\n✅ Successfully loaded {processed_data['summary']['total_collections']} test collections"
        )
        print(
            f"🎯 Filter coverage: {processed_data['summary']['coverage_insights']['filter_coverage_percentage']}% ({len(processed_data['summary']['filters_tested'])} of {len(processed_data['summary']['filters_tested']) + len(processed_data['summary']['untested_filters'])} filters tested)"
        )

        # Show quality score summary if available
        quality_scores = [
            test.get("quality_score")
            for test in processed_data["tests"].values()
            if test.get("quality_score") is not None
        ]
        if quality_scores:
            avg_quality = round(sum(quality_scores) / len(quality_scores), 1)
            print(
                f"⭐ Quality scores: {len(quality_scores)} tests scored, average {avg_quality}/5"
            )

        if processed_data["summary"]["untested_filters"]:
            print(
                f"\n⚠️ Untested filters: {', '.join(processed_data['summary']['untested_filters'][:5])}{'...' if len(processed_data['summary']['untested_filters']) > 5 else ''}"
            )

        if not skip_processing:
            print("\n🔍 Data saved to public/e2e_analysis/ for frontend consumption")
        else:
            print(
                "\n🔍 Data already available at public/e2e_analysis/ for frontend consumption"
            )

    except Exception as e:
        print(f"❌ Error in summary generation: {str(e)}")
        return 1

    return 0


if __name__ == "__main__":
    exit(main())
