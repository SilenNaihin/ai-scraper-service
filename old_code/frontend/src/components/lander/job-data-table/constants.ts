'use client'

export const COMPANY_SIZE_RANGES: string[] = [
  'SOLO',
  'STARTUP',
  'SMALL',
  'MIDSIZE',
  'LARGE',
  'ENTERPRISE_SMALL',
  'ENTERPRISE_MEDIUM',
  'ENTERPRISE_LARGE',
  'ENTERPRISE_XL',
]

// TODO: Remove "employees" text from this. We'll decide how to display it in
// each individual component. That makes it easier to display this OR exact size,
// but not both.
export const COMPANY_SIZE_DISPLAY: Record<string, string> = {
  SOLO: '0-1 employees',
  STARTUP: '2-10 employees',
  SMALL: '11-50 employees',
  MIDSIZE: '51-200 employees',
  LARGE: '201-500 employees',
  ENTERPRISE_SMALL: '501-1,000 employees',
  ENTERPRISE_MEDIUM: '1,001-5,000 employees',
  ENTERPRISE_LARGE: '5,001-10,000 employees',
  ENTERPRISE_XL: '10,001+ employees',
}

export const SENIORITY_LEVELS: string[] = [
  'INTERN',
  'ENTRY_LEVEL',
  'ASSOCIATE',
  'SENIOR',
  'MANAGEMENT',
  'VP_DIRECTOR',
  'C_LEVEL',
]

export const SENIORITY_LEVEL_DISPLAY: Record<string, string> = {
  INTERN: 'Intern',
  ENTRY_LEVEL: 'Entry Level',
  ASSOCIATE: 'Associate',
  SENIOR: 'Senior',
  MANAGEMENT: 'Management',
  VP_DIRECTOR: 'VP / Director',
  C_LEVEL: 'C-Level',
}

interface CountryOption {
  value: string
  label: string
}

interface StateOption {
  value: string
  label: string
}

export const COUNTRIES: CountryOption[] = [
  { value: 'US', label: 'United States' },
  { value: 'GB', label: 'United Kingdom' },
  { value: 'CA', label: 'Canada' },
  // { value: 'AR', label: 'Argentina' },
  // { value: 'AU', label: 'Australia' },
  // { value: 'AT', label: 'Austria' },
  // { value: 'BE', label: 'Belgium' },
  // { value: 'BR', label: 'Brazil' },
  // { value: 'CL', label: 'Chile' },
  // { value: 'CO', label: 'Colombia' },
  // { value: 'DK', label: 'Denmark' },
  // { value: 'FI', label: 'Finland' },
  // { value: 'FR', label: 'France' },
  // { value: 'DE', label: 'Germany' },
  // { value: 'HK', label: 'Hong Kong' },
  // { value: 'IN', label: 'India' },
  // { value: 'ID', label: 'Indonesia' },
  // { value: 'IE', label: 'Ireland' },
  // { value: 'IL', label: 'Israel' },
  // { value: 'IT', label: 'Italy' },
  // { value: 'JP', label: 'Japan' },
  // { value: 'LU', label: 'Luxembourg' },
  // { value: 'MY', label: 'Malaysia' },
  // { value: 'MX', label: 'Mexico' },
  // { value: 'NL', label: 'Netherlands' },
  // { value: 'NZ', label: 'New Zealand' },
  // { value: 'NO', label: 'Norway' },
  // { value: 'PH', label: 'Philippines' },
  // { value: 'PL', label: 'Poland' },
  // { value: 'SA', label: 'Saudi Arabia' },
  // { value: 'SG', label: 'Singapore' },
  // { value: 'KR', label: 'South Korea' },
  // { value: 'ES', label: 'Spain' },
  // { value: 'SE', label: 'Sweden' },
  // { value: 'CH', label: 'Switzerland' },
  // { value: 'TW', label: 'Taiwan' },
  // { value: 'TH', label: 'Thailand' },
  // { value: 'AE', label: 'United Arab Emirates' },
  // { value: 'VN', label: 'Vietnam' },
]

export const US_STATES: StateOption[] = [
  { value: 'AL', label: 'Alabama' },
  { value: 'AK', label: 'Alaska' },
  { value: 'AZ', label: 'Arizona' },
  { value: 'AR', label: 'Arkansas' },
  { value: 'CA', label: 'California' },
  { value: 'CO', label: 'Colorado' },
  { value: 'CT', label: 'Connecticut' },
  { value: 'DE', label: 'Delaware' },
  { value: 'FL', label: 'Florida' },
  { value: 'GA', label: 'Georgia' },
  { value: 'HI', label: 'Hawaii' },
  { value: 'ID', label: 'Idaho' },
  { value: 'IL', label: 'Illinois' },
  { value: 'IN', label: 'Indiana' },
  { value: 'IA', label: 'Iowa' },
  { value: 'KS', label: 'Kansas' },
  { value: 'KY', label: 'Kentucky' },
  { value: 'LA', label: 'Louisiana' },
  { value: 'ME', label: 'Maine' },
  { value: 'MD', label: 'Maryland' },
  { value: 'MA', label: 'Massachusetts' },
  { value: 'MI', label: 'Michigan' },
  { value: 'MN', label: 'Minnesota' },
  { value: 'MS', label: 'Mississippi' },
  { value: 'MO', label: 'Missouri' },
  { value: 'MT', label: 'Montana' },
  { value: 'NE', label: 'Nebraska' },
  { value: 'NV', label: 'Nevada' },
  { value: 'NH', label: 'New Hampshire' },
  { value: 'NJ', label: 'New Jersey' },
  { value: 'NM', label: 'New Mexico' },
  { value: 'NY', label: 'New York' },
  { value: 'NC', label: 'North Carolina' },
  { value: 'ND', label: 'North Dakota' },
  { value: 'OH', label: 'Ohio' },
  { value: 'OK', label: 'Oklahoma' },
  { value: 'OR', label: 'Oregon' },
  { value: 'PA', label: 'Pennsylvania' },
  { value: 'RI', label: 'Rhode Island' },
  { value: 'SC', label: 'South Carolina' },
  { value: 'SD', label: 'South Dakota' },
  { value: 'TN', label: 'Tennessee' },
  { value: 'TX', label: 'Texas' },
  { value: 'UT', label: 'Utah' },
  { value: 'VT', label: 'Vermont' },
  { value: 'VA', label: 'Virginia' },
  { value: 'WA', label: 'Washington' },
  { value: 'WV', label: 'West Virginia' },
  { value: 'WI', label: 'Wisconsin' },
  { value: 'WY', label: 'Wyoming' },
]

export function getConfidenceColor(score: number): string {
  if (score >= 0.8) return 'text-green-500'
  if (score >= 0.5) return 'text-yellow-500'
  return 'text-red-500'
}

export function formatDate(date: string) {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export const BOOK_URL = 'https://cal.com/silen/endflow-demo'
