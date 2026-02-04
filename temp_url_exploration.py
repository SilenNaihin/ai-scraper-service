#!/usr/bin/env python3

import urllib.parse as urlparse
from urllib.parse import parse_qs, urlencode, urlunparse

def analyze_url(url, title=""):
    if title:
        print(f"\n=== {title} ===")
    
    # Parse the URL
    parsed = urlparse.urlparse(url)
    
    print(f"Query: {parsed.query}")
    print(f"Fragment: {parsed.fragment}")
    
    if parsed.query:
        print(f"\nQUERY PARAMETERS (strict_parsing=True):")
        try:
            query_params_strict = parse_qs(parsed.query, strict_parsing=True)
            for key, values in query_params_strict.items():
                print(f"   {key}: {values}")
        except ValueError as e:
            print(f"   ERROR: {e}")
            
            print(f"\nQUERY PARAMETERS (strict_parsing=False):")
            try:
                query_params_lenient = parse_qs(parsed.query, strict_parsing=False)
                for key, values in query_params_lenient.items():
                    print(f"   {key}: {values}")
            except ValueError as e:
                print(f"   ERROR even with lenient: {e}")
    
    if parsed.fragment:
        print(f"\nFRAGMENT PARAMETERS:")
        try:
            fragment_params = parse_qs(parsed.fragment, strict_parsing=True)
            for key, values in fragment_params.items():
                print(f"   {key}: {values}")
        except ValueError as e:
            print(f"   ERROR parsing fragment: {e}")

def fix_malformed_url(url, query_value):
    """Try to fix the malformed URL by adding the missing query value using proper URL parsing"""
    parsed = urlparse.urlparse(url)
    raw_query = parsed.query
    
    # Check if raw query string has malformed 'q' parameter (no equals sign)
    has_malformed_q = (raw_query.endswith('&q') or '&q&' in raw_query)
    
    # Parse query parameters with lenient parsing to handle malformed URLs
    try:
        query_params = parse_qs(raw_query, strict_parsing=False)
    except ValueError:
        # If even lenient parsing fails, return original URL
        return url
    
    # Case 1: 'q' parameter exists but has no value or empty value
    if 'q' in query_params:
        q_values = query_params['q']
        if not q_values or (len(q_values) == 1 and q_values[0] == ''):
            query_params['q'] = [query_value.replace('+', ' ').replace('%2C', ',')]
            # Rebuild and return fixed URL
            new_query = urlencode(query_params, doseq=True)
            new_parsed = parsed._replace(query=new_query)
            return urlunparse(new_parsed)
    
    # Case 2: Raw query has malformed 'q' that was dropped by lenient parsing
    elif has_malformed_q:
        query_params['q'] = [query_value.replace('+', ' ').replace('%2C', ',')]
        # Rebuild and return fixed URL
        new_query = urlencode(query_params, doseq=True)
        new_parsed = parsed._replace(query=new_query)
        return urlunparse(new_parsed)
    
    return url

if __name__ == "__main__":
    # Read the URL from the file
    try:
        with open('url-to-explore.txt', 'r') as f:
            url = f.read().strip()
        
        # Analyze original malformed URL
        analyze_url(url, "ORIGINAL MALFORMED URL")
        
        # Try to fix it by adding the query value
        query_value = "java+developer+jobs+in+Austin%2C+TX+posted+in+the+last+day"
        fixed_url = fix_malformed_url(url, query_value)
        
        if fixed_url != url:
            analyze_url(fixed_url, "FIXED URL (added missing 'q' parameter)")
            print(f"\nFIX APPLIED: Malformed 'q' parameter was given the value: {query_value}")
            
            # Write the fixed URL to a file for manual testing
            with open('url-fixed.txt', 'w') as f:
                f.write(fixed_url)
            print(f"Fixed URL written to: url-fixed.txt")
        else:
            # Check what the function detected
            parsed = urlparse.urlparse(url)
            raw_query = parsed.query
            has_malformed_q = (raw_query.endswith('&q') or '&q&' in raw_query)
            
            if has_malformed_q:
                print(f"\nDETECTED: Raw query ends with malformed '&q': {raw_query[-10:]}")
            else:
                print("\nNo fix needed - no malformed 'q' parameter detected")
        
        # Also test the simple search URL for comparison
        simple_url = "https://www.google.com/search?q=java+developer+jobs+in+Austin%2C+TX+posted+in+the+last+day&udm=8&jbr=s%2Ce%2Cp%2C0"
        analyze_url(simple_url, "SIMPLE SEARCH URL (for comparison)")
        
    except FileNotFoundError:
        print("Error: url-to-explore.txt file not found!")
    except Exception as e:
        print(f"Error: {e}")
