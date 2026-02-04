export interface Contact {
  id: string;
  title: string;
  lead_id: string;
  last_name: string;
  created_at: string;
  first_name: string;
  linkedin_url: string;
  contact_type: null | string;
  email: string | null;
  email_type: null | string;
  phone_number: string | null;
  has_enriched_email: boolean;
  has_enriched_phone: boolean;
  association_record_id: number;

  headline: string | null;
  confidence_score_percentage: number | null;
  profile_pic_url: string | null;
  subregion_id: number | null;

  // V2
  // full_name: string;
  // normalized_full_name: string;
  // normalized_first_name: string;
  // normalized_last_name: string;
  // city_state: string;
  // country: string;
  // linkedin_headline: string;
  // profile_picture_url: string;
  // hiring_manager_confidence: number;
}

export interface Company {
  id: number;
  name: string;
  lead_id: string;
  website: string;
  created_at: string;
  company_size: string;
  linkedin_url: string;
  company_type: string | null;
  subregion_id: number | null;
  full_location: string | null;

  confidence_score_percentage: number | null;
  reasoning: string | null;

  tagline: string | null;
  employee_count_exact: string | null;
  industry: string | null;

  // V2
  // description: string | null;
  // tagline: string | null;
  // industry: string;
  // headquarters_city: string;
  // headquarters_state: string;
  // headquarters_country: string;
  // employee_count: number;
  // employee_count_range: string;
  logo_url: string | null;
}

// Details specific to "social" leads

export type SubregionRow = {
  id: number;
  name: string;
  country: string;
  state: string;
  city: string;
};

export interface SocialDetails {
  id: string;
  post_url: string;
  job_title: string;
  post_content: string;
  post_platform: string;
  seniority_level: string;
  job_subregion_id: number;
  subregion: SubregionRow | null;

  // V2
  // datetime_posted: string;
  // poster_name: string;
  // poster_first_name: string;
  // poster_last_name: string;
  // poster_headline: string;
  // poster_location: string;
  // poster_country: string;
  // poster_profile_picture_url: string;
  // job_category: string;
}

// Details specific to "staffing" leads

export interface StaffingDetails {
  id: string;
  title: string;
  post_url: string;
  us_state: string | null;
  posted_at: string;
  description: string;
  subregion_id: number;
  full_location: string;
  seniority_level: string;
  confidence_score: number;

  // TODO: Update all lead types!!!! I made most fields optional. We definitely need
  // to handle all the optional cases.
  job_type: string | null;
  essential_skill: string | null;
  primary_category: string | null;

  // V2
  // job_type: string;
  // normalized_job_title: string;
  // city: string;
  // state: string;
  // country: string;
  // is_remote: boolean;
  // job_category_classic: string;
  // primary_category: string;
  // essential_skills: string[];
  // company_type: string;
  // posting_company: string;
  // posting_company_normalized: string;
  // posting_company_linkedin_url: string;
  // posting_company_website: string;
  // end_client_confidence_score: number;
  // end_client_reasoning: string;
}

// Details specific to "mpc_automation" leads

export interface MPCAutomationDetails {
  id: string;
  title: string;
  post_url: string;
  us_state: string | null;
  posted_at: string;
  description: string;
  subregion_id: number;
  full_location: string;
  seniority_level: string;
  confidence_score: number;
  job_type: string | null;
  essential_skill: string | null;
  primary_category: string | null;
  is_remote: boolean;
  candidate_name: string; // The candidate this role is matched for
  fit_reasoning: string; // Why this job is a good fit
  confidence_score_percentage: number;
}

export interface BaseLead {
  id: string;
  created_at: string;
  companies: Company[];
  contacts: Contact[];
  claiming_user: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    email: string;
  } | null;
}

// Discriminated union for leads

export interface SocialLead extends BaseLead {
  lead_type: 'social';
  details: SocialDetails;
}

export interface StaffingLead extends BaseLead {
  lead_type: 'staffing';
  details: StaffingDetails;
}

export interface JobsLead extends BaseLead {
  lead_type: 'jobs';
  details: StaffingDetails;
}

export interface MPCAutomationLead extends BaseLead {
  lead_type: 'mpc_automation';
  details: MPCAutomationDetails;
}

export type Lead = SocialLead | StaffingLead | JobsLead | MPCAutomationLead;
