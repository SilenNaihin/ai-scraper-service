// Types for Job API response

export interface Company {
  id: number;
  source_id: number;
  name: string;
  logo: string;
  website_url: string;
  linkedin_url: string | null;
  twitter_handle: string | null;
  github_url: string | null;
  is_agency: boolean;
}

export interface JobType {
  id: number;
  name: string;
}

export interface Country {
  id: number;
  code: string;
  name: string;
  region: Region;
}

export interface Region {
  id: number;
  name: string;
}

export interface State {
  geonameid: number;
  code: string;
  asciiname: string;
  name: string;
  country: Country;
}

export interface City {
  geonameid: number;
  asciiname: string;
  name: string;
  country: Country;
  state: State;
  timezone: string;
  latitude: string;
  longitude: string;
  population: number;
}

export interface EnrichmentStatus {
  value: any;
  status: 'queued' | 'processing' | 'completed' | 'error';
  error_message?: string;
}

export interface Job {
  id: number;
  ext_id: string;
  company: Company;
  title: string;
  location: string;
  types: JobType[];
  cities: City[];
  states: State[];
  countries: Country[];
  regions: Region[];
  has_remote: boolean;
  published: string;
  expired: string | null;
  description: string;
  experience_level: string | null;
  application_url: string;
  language: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  cosine_dist: number;
  enrichments?: Record<string, EnrichmentStatus>;
}

export interface Filter {
  name: string;
  operator: string;
  value: string | number | boolean;
  type?: 'search' | 'AI' | 'criteria';
}

export interface Pagination {
  count: number;
  next: string | null;
  previous: string | null;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AIEnrichment {
  column_name: string;
  data: any[];
  output_type: string;
  prompt_template: string;
}

export interface JobApiResponse {
  id: string;
  message: string;
  summary?: string;
  user_input: string;
  filters: Filter[];
  page_size: number;
  data: {
    count: number;
    next: string | null;
    previous: string | null;
    results: Job[];
  };
  data_source: string;
  ai_enrichments?: AIEnrichment[];
}

export interface EnrichmentsResponse {
  output: {
    ai_enrichments: AIEnrichment[];
    data_feed_id: string;
  };
}

// Experience level mapping
export const EXPERIENCE_LEVEL_DISPLAY: Record<string, string> = {
  EN: 'Entry Level',
  MI: 'Mid Level',
  SE: 'Senior Level',
  EX: 'Executive',
  IN: 'Internship',
};

// Job type display mapping
export const JOB_TYPE_DISPLAY: Record<string, string> = {
  'Full Time': 'Full-time',
  'Part Time': 'Part-time',
  Contract: 'Contract',
  Temporary: 'Temporary',
  Internship: 'Internship',
};
