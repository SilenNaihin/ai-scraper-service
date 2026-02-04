from urllib.parse import urlparse, parse_qs, urlencode, urlunparse
import sys
from dataclasses import dataclass
import itertools
import json

def query_map_to_str(query_map: dict[str, list[str]], should_urlencode: bool) -> str:
  data = {
    key: ",".join(value)
    for key, value in query_map.items()
  }

  if should_urlencode:
    return urlencode(data)

  # data = {
  #   # key: ",".join(value)
  #   key: "%2C".join(value)
  #   for key, value in query_map.items()
  # }

  return "&".join(map(lambda entry: "=".join(entry), data.items()))

# TODO: https://devdocs.io/python~3.12/library/urllib.parse#url-parsing-security
@dataclass
class GoogleJobsUrl:
  protocol: str
  host: str
  path: str
  query: dict[str, list[str]]
  fragment: dict[str, list[str]]

  def to_encoded(self) -> str:
    if not self.path.startswith("/"):
      self.path = f"/{self.path}"

    result = f"{self.protocol}://{self.host}{self.path}"

    if len(self.query) > 0:
      query = query_map_to_str(self.query, should_urlencode=True)
      result += f"?{query}"

    if len(self.fragment) > 0:
      fragment = query_map_to_str(self.fragment, should_urlencode=True)
      result += f"#{fragment}"
    return result
      

def make_query_map(query_string: str) -> dict[str, list[str]]:
  if len(query_string.strip()) == 0:
    return {}
  queryMap = parse_qs(query_string, strict_parsing=True)
  return {
    # FlatMap items separated by commas
    key: list(itertools.chain(*map(lambda s : s.split(","), value)))
    for key, value in queryMap.items()
  }

# Example basic query:
# q=google+jobs&ibp=htl%3Bjobs&rciv=jb&chips=date_posted%3A3days&schips=job_family_1%2Ccity%2Cdate_posted%3B3days%3APast3days%2Crequirements%2Cemployment_type%2Cindustry.id%2Corganization_mid#htichips=date_posted:3days&htischips=job_family_1,city,date_posted;3days:Past3days,requirements,employment_type,industry.id,organization_mid&htivrt=jobs&htidocid=9j31qCcj3fSeOrINAAAAAA%3D%3D&fpstate=tldetail
# q=jobs&ibp=htl%3Bjobs&rciv=jb&chips=date_posted%3A3days&schips=job_family_1%2Ccity%2Cdate_posted%3B3days%3APast3days%2Crequirements%2Cemployment_type%2Cindustry.id%2Corganization_mid#htichips=date_posted:today&htischips=date_posted;today&htivrt=jobs&fpstate=tldetail&htidocid=uGgtalSbvCPKczfoAAAAAA%3D%3D
# q=software+engineer&ibp=htl%3Bjobs&rciv=jb#fpstate=tldetail&htivrt=jobs&htidocid=bCnVqATR52YoYhdFAAAAAA%3D%3D
# q=jobs&ibp=htl%3Bjobs&rciv=jb&chips=date_posted%3A3days&schips=job_family_1%2Ccity%2Cdate_posted%3B3days%3APast3days%2Crequirements%2Cemployment_type%2Cindustry.id%2Corganization_mid#htichips=date_posted:today&htischips=date_posted;today&htivrt=jobs&fpstate=tldetail
def from_url_parts(url: str) -> GoogleJobsUrl:
  parts = urlparse(url)

  return GoogleJobsUrl(
    parts.scheme,
    parts.hostname or "UNKNOWN",
    parts.path,
    make_query_map(parts.query),
    make_query_map(parts.fragment)
  )

def print_query_map(query_map: dict[str, list[str]]):
  # for key, value_list in query_map.items():
  #   print(key, end=": ")
  #   print(value_list)
  print(json.dumps(query_map, indent=4))

def print_header(title: str):
  print(f"{title}\n----------------------------------------")

if __name__ == "__main__":
  for arg in sys.argv[1:]:
    print(arg)
    parts = from_url_parts(arg)
    print(parts.to_encoded())
    print_header("QUERY")
    print_query_map(parts.query)
    print_header("\nFRAGMENT")
    print_query_map(parts.fragment)