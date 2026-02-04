# General Notes

- Use a proxy with rotating sections. I seem to hit way more Captchas when using sticky sessions, even when the session length is only 1 minute.

## Not needed

- Search options
  - Company type/category **Specified beforehand - we just do everything except staffing and consulting** (They appear to be using the [naics 2007 classifications](https://www.census.gov/naics/).) *(THIS FILTER IS NO LONGER PRESENT AFTER THE MOST RECENT GOOGLE JOBS CHANGE).*
  - Requirements (No degree, no experience, under 3 years of experience, etc.)
  - Title (job family - "Senior", "Designer", "Senior manager", etc.). Only the first word ever seems to be capitalized.

- Google's job highlights - this is just their summary of the description. We don't need it.
- Parse salary? Very few jobs have salary posted in the "summary info line", so I'd probably have to parse the job description for these. For now, I don't think salary matters too much. Probably depends on how we process the job description.
