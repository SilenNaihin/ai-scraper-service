from job_url_parts import GoogleJobsUrl
from dataclasses import dataclass


@dataclass
class QueryDetails:
    # base_query is something like "web developer" or "Oracle Cloud developer"
    base_query: str

    # location_name should either be "remote", or "City State"
    location_name: str

    radius_constraint: str
    date_posted_constraint: str
    commitment_constraints: list[str]
    industry: str | None


def _get_assert_key(key: str, value_map: dict[str, str]) -> str:
    value = value_map.get(key)
    assert value is not None
    return value


# We don't filter by radius. However, I need to specify one because Google jobs defaults to
# 2-miles, which is way too close.
RADIUS_MAP = {
    # I'll keep the values as strings for now, just to ensure we exactly match
    # the expected parameter values.
    "2-miles": "within 2 miles of",
    "5-miles": "within 5 miles of",
    "15-miles": "within 15 miles of",
    "30-miles": "within 30 miles of",
    "60-miles": "within 60 miles of",
    "200-miles": "within 200 miles of",
    # Not the same as remote. This means the job could potentially be in-person
    # anywhere in the country.
    "anywhere": "in",
}

DATE_POSTED_CONSTRAINTS = {
    "1-day": "in the last day",
    "3-days": "in the last 3 days",
    "1-week": "in the last week",
    "1-month": "in the last month",
}

EMPLOYMENT_CONSTRAINTS = {
    "full-time": "Full time",
    "contract": "Contract",
    "part-time": "Part time",
    "internship": "Internship",
}


def get_location_details(
    base_query: str, location_name: str, radius_constraint: str
) -> str:
    if location_name.lower().strip() == "remote":
        return f"remote {base_query} jobs"

    prefix: str = _get_assert_key(radius_constraint, RADIUS_MAP)
    return f"{base_query} jobs {prefix} {location_name}"


def build_main_query_text(query_details: QueryDetails) -> str:
    initial_query = get_location_details(
        query_details.base_query,
        query_details.location_name,
        query_details.radius_constraint,
    )

    result: list[str] = [initial_query]
    
    if query_details.industry:
        result.append(f"for the {query_details.industry} industry")

    when_posted: str = _get_assert_key(
        query_details.date_posted_constraint, DATE_POSTED_CONSTRAINTS
    )
    result.append(f"posted {when_posted}")

    for commitment in query_details.commitment_constraints:
        result.append(_get_assert_key(commitment, EMPLOYMENT_CONSTRAINTS))

    return " ".join(result)
