/** 
 * These are only type declarations for responses from the Apollo API.
 * If you're looking for intermediate processing types, see `processing-and-analysis-types.ts`.
 */

import { z } from "zod";

export const PersonSenioritySchema = z.enum([
  'owner',
  'founder',
  'c_suite',
  'partner',
  'vp',
  'head',
  'director',
  'manager',
  'senior',
  'entry',
  'intern'
]);

export type ApolloSeniority = z.infer<typeof PersonSenioritySchema>;

// Apollo API Response Types
export interface ApolloOrganization {
  id: string;
  name: string;
  website_url: string | null;
  blog_url: string | null;
  angellist_url: string | null;
  linkedin_url: string | null;
  twitter_url: string | null;
  facebook_url: string | null;
  // primary_phone: Record<string, any>;
  languages: string[];
  alexa_ranking: number | null;
  phone: string | null;
  linkedin_uid: string | null;
  founded_year: number | null;
  publicly_traded_symbol: string | null;
  publicly_traded_exchange: string | null;
  logo_url: string | null;
  crunchbase_url: string | null;
  primary_domain: string | null;
}

export interface ApolloEmploymentHistoryEntry {
  _id: string;
  created_at: string | null;
  current: boolean;
  degree: string | null;
  description: string | null;
  emails: string | null;
  end_date: string | null;
  grade_level: string | null;
  kind: string | null;
  major: string | null;
  organization_id: string | null;
  organization_name: string;
  raw_address: string | null;
  start_date: string | null;
  title: string;
  updated_at: string | null;
  id: string;
  key: string;
}

export interface ApolloContactRuleConfigStatus {
  _id: string;
  created_at: string | null;
  rule_action_config_id: string;
  rule_config_id: string;
  status_cd: string;
  updated_at: string | null;
  id: string;
  key: string;
}

export interface ApolloContactCampaignStatus {
  id: string;
  emailer_campaign_id: string;
  send_email_from_user_id: string;
  inactive_reason: string | null;
  status: string;
  added_at: string;
  added_by_user_id: string;
  finished_at: string | null;
  paused_at: string | null;
  auto_unpause_at: string | null;
  send_email_from_email_address: string;
  send_email_from_email_account_id: string;
  manually_set_unpause: string | null;
  failure_reason: string | null;
  current_step_id: string | null;
  in_response_to_emailer_message_id: string | null;
  cc_emails: string | null;
  bcc_emails: string | null;
  to_emails: string | null;
}

export interface ApolloAccountPlaybookStatus {
  _id: string;
  added_by_id: string;
  added_on: string;
  completed_step_ids: string[];
  created_at: string;
  current_step_id: string;
  finished_reason_cd: string | null;
  paused_reason_cd: string | null;
  playbook_id: string;
  position: number;
  status_cd: string;
  updated_at: string;
  id: string;
  key: string;
}

export interface ApolloAccountRuleConfigStatus {
  _id: string;
  created_at: string | null;
  rule_action_config_id: string;
  rule_config_id: string;
  status_cd: string;
  updated_at: string | null;
  id: string;
  key: string;
}

export interface ApolloAccount {
  id: string;
  name: string;
  website_url: string | null;
  blog_url: string | null;
  angellist_url: string | null;
  linkedin_url: string | null;
  twitter_url: string | null;
  facebook_url: string | null;
  primary_phone: Record<string, any>;
  languages: string[];
  alexa_ranking: number | null;
  phone: string | null;
  linkedin_uid: string | null;
  founded_year: number | null;
  publicly_traded_symbol: string | null;
  publicly_traded_exchange: string | null;
  logo_url: string | null;
  crunchbase_url: string | null;
  primary_domain: string | null;
  domain: string;
  team_id: string;
  organization_id: string;
  account_stage_id: string | null;
  source: string;
  original_source: string;
  creator_id: string | null;
  owner_id: string | null;
  created_at: string;
  phone_status: string;
  hubspot_id: string | null;
  salesforce_id: string | null;
  crm_owner_id: string | null;
  parent_account_id: string | null;
  sanitized_phone: string | null;
  account_playbook_statuses: ApolloAccountPlaybookStatus[];
  account_rule_config_statuses: ApolloAccountRuleConfigStatus[];
  existence_level: string;
  label_ids: string[];
  typed_custom_fields: Record<string, any>;
  custom_field_errors: Record<string, any>;
  modality: string;
  source_display_name: string;
  salesforce_record_url: string | null;
  crm_record_url: string | null;
}

export interface ApolloContactEmail {
  email: string;
  email_md5: string;
  email_sha256: string;
  email_status: string;
  email_source: string;
  extrapolated_email_confidence: number | null;
  position: number;
  email_from_customer: boolean | null;
  free_domain: boolean;
}

export interface ApolloDialerFlags {
  country_name: string;
  country_enabled: boolean;
  high_risk_calling_enabled: boolean;
  potential_high_risk_number: boolean;
}

export interface ApolloPhoneNumber {
  raw_number: string;
  sanitized_number: string;
  type: string;
  position: number;
  status: string;
  dnc_status: string | null;
  dnc_other_info: string | null;
  dialer_flags: ApolloDialerFlags;
}

export interface ApolloPerson {
  id: string;
  contact_id: string;

  /* basic profile */
  first_name: string;
  last_name: string;
  name: string;
  headline: string;
  title: string;

  /* public links */
  linkedin_url: string | null;
  twitter_url: string | null;
  github_url: string | null;
  facebook_url: string | null;

  /* media */
  photo_url: string | null;

  /* email / comms */
  email_status: string;
  email: string | null;
  email_domain_catchall: boolean;   // ← restored per request

  /* location */
  organization_id: string;
  state: string | null;
  city: string | null;
  country: string | null;

  /* flags & metadata */
  revealed_for_current_team: boolean;
  is_likely_to_engage: boolean;
  show_intent: boolean;
  seniority: ApolloSeniority;

  /* taxonomies */
  departments: string[];
  subdepartments: string[];
  functions: string[];

  /* ─────────── nested records kept intact ─────────── */

  organization: ApolloOrganization;
  employment_history: ApolloEmploymentHistoryEntry[];
}


export interface ApolloPagination {
  page: number;
  per_page: number;
  total_entries: number;
  total_pages: number;
}

export interface ApolloSearchResponse {
  people: ApolloPerson[];
  pagination: ApolloPagination;
  breadcrumbs?: ApolloBreadcrumb[];
  partial_results_only?: boolean;
  has_join?: boolean;
  disable_eu_prospecting?: boolean;
  partial_results_limit?: number;
  contacts?: ApolloPerson[];
  model_ids?: string[];
  num_fetch_result?: string | null;
  derived_params?: string | null;
}

export interface ApolloBreadcrumb {
  label: string;
  signal_field_name: string;
  value: string | string[];
  display_name: string;
}
