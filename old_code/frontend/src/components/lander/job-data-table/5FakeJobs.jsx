import { generateId, getWeekAgoDate, generateContacts } from './data';

// SVG Logo Data URLs
const ATLANTIC_STRATEGIC_LOGO =
  'data:image/svg+xml;base64,' +
  btoa(`
<svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="20" cy="20" r="18" fill="#1e40af" stroke="#3b82f6" stroke-width="2"/>
  <path d="M12 16l8 8 8-8" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="20" cy="12" r="2" fill="white"/>
</svg>
`);

const MERIDIAN_MANUFACTURING_LOGO =
  'data:image/svg+xml;base64,' +
  btoa(`
<svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="2" y="2" width="36" height="36" rx="8" fill="#dc2626"/>
  <path d="M12 20h16M20 12v16" stroke="white" stroke-width="3" stroke-linecap="round"/>
  <circle cx="14" cy="14" r="2" fill="white"/>
  <circle cx="26" cy="26" r="2" fill="white"/>
</svg>
`);

const BLACKSTONE_CAPITAL_LOGO =
  'data:image/svg+xml;base64,' +
  btoa(`
<svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="2" y="2" width="36" height="36" rx="2" fill="#0f172a"/>
  <path d="M10 15l10 5 10-5M10 25l10 5 10-5" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="18" y="8" width="4" height="4" fill="#fbbf24"/>
</svg>
`);

const NEXUS_DIGITAL_LOGO =
  'data:image/svg+xml;base64,' +
  btoa(`
<svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="20" cy="20" r="18" fill="#7c3aed"/>
  <path d="M13 13l14 14M27 13l-14 14" stroke="white" stroke-width="2" stroke-linecap="round"/>
  <circle cx="20" cy="20" r="3" fill="white"/>
</svg>
`);

const HERITAGE_HOME_LOGO =
  'data:image/svg+xml;base64,' +
  btoa(`
<svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="2" y="2" width="36" height="36" rx="6" fill="#059669"/>
  <path d="M20 8l8 8v12H12V16l8-8z" stroke="white" stroke-width="2" fill="none" stroke-linejoin="round"/>
  <rect x="17" y="20" width="6" height="8" fill="white"/>
</svg>
`);

export const getFakeJobsLeads = () => {
  const weekAgo = getWeekAgoDate();

  return [
    // 1. US - Virginia Beach, VA - Mid-size consulting (200-500) - 0 contacts
    {
      id: generateId(),
      created_at: weekAgo,
      lead_type: 'jobs',
      companies: [
        {
          id: 4001,
          name: 'Atlantic Strategic Advisors',
          lead_id: '4001',
          website: '',
          created_at: weekAgo,
          company_size: 'MIDSIZE',
          linkedin_url: '',
          company_type: 'HIRING_CLIENT',
          subregion_id: 1,
          full_location: 'Virginia Beach, VA, USA',
          confidence_score_percentage: 86,
          reasoning: null,
          tagline: 'Strategic consulting for government and commercial clients',
          employee_count_exact: '287',
          industry: 'Management Consulting',
          logo_url: ATLANTIC_STRATEGIC_LOGO,
        },
      ],
      contacts: [], // 0 contacts
      job_subcategory: {
        id: 1,
        name: 'Business Consulting',
        category_id: 1,
      },
      claiming_user: null,
      details: {
        id: '4001',
        title: 'Senior Business Analyst',
        job_type: 'CONTRACT',
        post_url: '',
        us_state: 'VA',
        posted_at: weekAgo,
        description:
          "Atlantic Strategic Advisors seeks a Senior Business Analyst to support our government consulting practice. You'll work directly with federal agencies to analyze business processes, identify improvement opportunities, and implement strategic solutions. The role requires strong analytical skills, experience with process mapping, and the ability to communicate complex findings to senior stakeholders. Security clearance preferred but not required. We offer excellent benefits, professional development opportunities, and a collaborative work environment.",
        subregion_id: 1,
        full_location: 'Virginia Beach, VA, USA',
        essential_skill: 'Process Analysis, Stakeholder Management',
        seniority_level: 'SENIOR',
        primary_category: 'Business Analysis',
        confidence_score: 0.86,
        confidence_score_percentage: 86,
      },
    },

    // 2. Canada - Toronto - Manufacturing (50-100) - 3 contacts (first enriched email, second enriched phone)
    {
      id: generateId(),
      created_at: weekAgo,
      lead_type: 'jobs',
      companies: [
        {
          id: 4002,
          name: 'Meridian Manufacturing',
          lead_id: '4002',
          website: '',
          created_at: weekAgo,
          company_size: 'SMALL',
          linkedin_url: '',
          company_type: 'HIRING_CLIENT',
          subregion_id: 2,
          full_location: 'Toronto, ON, Canada',
          confidence_score_percentage: 94,
          reasoning: null,
          tagline: 'Precision automotive components for North American markets',
          employee_count_exact: '73',
          industry: 'Automotive Manufacturing',
          logo_url: MERIDIAN_MANUFACTURING_LOGO,
        },
      ],
      contacts: [
        {
          id: 'contact-4002-1',
          title: 'Operations Director',
          lead_id: '4002',
          last_name: 'Thompson',
          created_at: weekAgo,
          first_name: 'Michael',
          linkedin_url: '',
          contact_type: null,
          email: 'enriched@example.com', // Enriched email
          email_type: null,
          phone_number: null,
          has_enriched_email: true, // Email is enriched
          has_enriched_phone: false,
          association_record_id: 1,
          headline: 'Operations Director at Meridian Manufacturing',
          confidence_score_percentage: 95,
          profile_pic_url: null,
          subregion_id: 2,
        },
        {
          id: 'contact-4002-2',
          title: 'HR Manager',
          lead_id: '4002',
          last_name: 'Kumar',
          created_at: weekAgo,
          first_name: 'Priya',
          linkedin_url: '',
          contact_type: null,
          email: null,
          email_type: null,
          phone_number: '15555555555', // Enriched phone
          has_enriched_email: false,
          has_enriched_phone: true, // Phone is enriched
          association_record_id: 2,
          headline: 'HR Manager at Meridian Manufacturing',
          confidence_score_percentage: 87,
          profile_pic_url: null,
          subregion_id: 2,
        },
        {
          id: 'contact-4002-3',
          title: 'Plant Manager',
          lead_id: '4002',
          last_name: 'Williams',
          created_at: weekAgo,
          first_name: 'Robert',
          linkedin_url: '',
          contact_type: null,
          email: null,
          email_type: null,
          phone_number: null,
          has_enriched_email: false,
          has_enriched_phone: false,
          association_record_id: 3,
          headline: 'Plant Manager at Meridian Manufacturing',
          confidence_score_percentage: 78,
          profile_pic_url: null,
          subregion_id: 2,
        },
      ],
      job_subcategory: {
        id: 2,
        name: 'Manufacturing Operations',
        category_id: 2,
      },
      claiming_user: {
        id: 'user-456',
        first_name: 'Sarah',
        last_name: 'Chen',
        email: 'sarah@example.com',
      },
      details: {
        id: '4002',
        title: 'Production Manager',
        job_type: 'FULL_TIME',
        post_url: '',
        us_state: null,
        posted_at: weekAgo,
        description:
          "Meridian Manufacturing is seeking an experienced Production Manager to oversee our automotive parts production facility in Toronto. You'll manage a team of 25+ production workers, ensure quality standards, and optimize manufacturing processes. The ideal candidate has 5+ years of manufacturing leadership experience, lean manufacturing knowledge, and strong problem-solving skills. We offer competitive salary, comprehensive benefits including health and dental, RRSP matching, and opportunities for professional growth in a stable, family-owned business.",
        subregion_id: 2,
        full_location: 'Toronto, ON, Canada',
        essential_skill: 'Lean Manufacturing, Team Leadership',
        seniority_level: 'MANAGEMENT',
        primary_category: 'Manufacturing',
        confidence_score: 0.94,
        confidence_score_percentage: 94,
      },
    },

    // 3. UK - London - Financial services (1000-5000) - 0 contacts
    {
      id: generateId(),
      created_at: weekAgo,
      lead_type: 'jobs',
      companies: [
        {
          id: 4003,
          name: 'Blackstone Capital Partners',
          lead_id: '4003',
          website: '',
          created_at: weekAgo,
          company_size: 'ENTERPRISE_MEDIUM',
          linkedin_url: '',
          company_type: 'HIRING_CLIENT',
          subregion_id: 3,
          full_location: 'London, England, UK',
          confidence_score_percentage: 91,
          reasoning: null,
          tagline: 'Leading European investment and wealth management',
          employee_count_exact: '2,340',
          industry: 'Financial Services',
          logo_url: BLACKSTONE_CAPITAL_LOGO,
        },
      ],
      contacts: [], // 0 contacts
      job_subcategory: {
        id: 3,
        name: 'Investment Banking',
        category_id: 3,
      },
      claiming_user: null,
      details: {
        id: '4003',
        title: 'Associate, Corporate Finance',
        job_type: 'FULL_TIME',
        post_url: '',
        us_state: null,
        posted_at: weekAgo,
        description:
          "Blackstone Capital Partners is expanding our Corporate Finance team in London. We're seeking an Associate to support M&A transactions, assist with client relationships, and develop financial models. The successful candidate will have 3+ years of investment banking experience, strong analytical skills, and attention to detail. You'll work on high-profile transactions across various sectors including technology, healthcare, and industrials. We offer a competitive compensation package, excellent career progression opportunities, and access to our global network of resources.",
        subregion_id: 3,
        full_location: 'London, England, UK',
        essential_skill: 'M&A, Financial Modeling, Client Management',
        seniority_level: 'ASSOCIATE', // Changed from VP_DIRECTOR to ASSOCIATE
        primary_category: 'Investment Banking',
        confidence_score: 0.91,
        confidence_score_percentage: 91,
        is_remote: true, // Made this one remote
      },
    },

    // 4. US - San Francisco - Tech startup (1-10) - 0 contacts (moved from first position)
    {
      id: generateId(),
      created_at: weekAgo,
      lead_type: 'jobs',
      companies: [
        {
          id: 4004,
          name: 'Nexus Digital',
          lead_id: '4004',
          website: '',
          created_at: weekAgo,
          company_size: 'STARTUP',
          linkedin_url: '',
          company_type: 'HIRING_CLIENT',
          subregion_id: 4,
          full_location: 'San Francisco, CA, USA',
          confidence_score_percentage: 92,
          reasoning: null,
          tagline: 'Building the future of digital commerce',
          employee_count_exact: '8',
          industry: 'Software Development',
          logo_url: NEXUS_DIGITAL_LOGO,
        },
      ],
      contacts: [], // 0 contacts
      job_subcategory: {
        id: 4,
        name: 'Software Engineering',
        category_id: 4,
      },
      claiming_user: null,
      details: {
        id: '4004',
        title: 'Full Stack Engineer',
        job_type: 'PART_TIME',
        post_url: '',
        us_state: 'CA',
        posted_at: weekAgo,
        description:
          "Join our small but mighty engineering team to build scalable e-commerce solutions. We're looking for a versatile full-stack engineer who can work across our React frontend and Node.js backend. You'll have significant ownership over product features and the opportunity to shape our technical direction. Experience with TypeScript, PostgreSQL, and AWS is preferred. We offer competitive equity, flexible hours, and the chance to make a real impact in a growing startup.",
        subregion_id: 4,
        full_location: 'San Francisco, CA, USA',
        essential_skill: 'React, Node.js, TypeScript',
        seniority_level: 'SENIOR',
        primary_category: 'Software Engineering',
        confidence_score: 0.92,
        confidence_score_percentage: 92,
      },
    },

    // 5. US - Enterprise retail (10000+) - 2 contacts
    {
      id: generateId(),
      created_at: weekAgo,
      lead_type: 'jobs',
      companies: [
        {
          id: 4005,
          name: 'Heritage Home & Garden',
          lead_id: '4005',
          website: '',
          created_at: weekAgo,
          company_size: 'ENTERPRISE_LARGE',
          linkedin_url: '',
          company_type: 'HIRING_CLIENT',
          subregion_id: 5,
          full_location: 'Phoenix, AZ, USA',
          confidence_score_percentage: 88,
          reasoning: null,
          tagline: "America's favorite home improvement destination",
          employee_count_exact: '47,200',
          industry: 'Retail',
          logo_url: HERITAGE_HOME_LOGO,
        },
      ],
      contacts: [
        {
          id: 'contact-4005-1',
          title: 'Regional Director',
          lead_id: '4005',
          last_name: 'Rodriguez',
          created_at: weekAgo,
          first_name: 'Maria',
          linkedin_url: '',
          contact_type: null,
          email: null,
          email_type: null,
          phone_number: null,
          has_enriched_email: false,
          has_enriched_phone: false,
          association_record_id: 1,
          headline: 'Regional Director at Heritage Home & Garden',
          confidence_score_percentage: 92,
          profile_pic_url: null,
          subregion_id: 5,
        },
        {
          id: 'contact-4005-2',
          title: 'Customer Experience Manager',
          lead_id: '4005',
          last_name: 'Johnson',
          created_at: weekAgo,
          first_name: 'David',
          linkedin_url: '',
          contact_type: null,
          email: null,
          email_type: null,
          phone_number: null,
          has_enriched_email: false,
          has_enriched_phone: false,
          association_record_id: 2,
          headline: 'Customer Experience Manager at Heritage Home & Garden',
          confidence_score_percentage: 84,
          profile_pic_url: null,
          subregion_id: 5,
        },
      ],
      job_subcategory: {
        id: 5,
        name: 'Customer Experience',
        category_id: 5,
      },
      claiming_user: null,
      details: {
        id: '4005',
        title: 'Regional Customer Experience Manager',
        job_type: 'FULL_TIME',
        post_url: '',
        us_state: 'AZ',
        posted_at: weekAgo,
        description:
          "Heritage Home & Garden is seeking a Regional Customer Experience Manager to oversee customer service operations across our Southwest region. You'll manage multiple store locations, develop customer service training programs, and drive initiatives to improve customer satisfaction scores. The ideal candidate has retail management experience, strong leadership skills, and a passion for creating exceptional customer experiences. This role offers significant growth potential within our expanding organization, competitive salary, comprehensive benefits, and employee discounts.",
        subregion_id: 5,
        full_location: 'Phoenix, AZ, USA',
        essential_skill: 'Team Leadership, Customer Service, Retail Operations',
        seniority_level: 'MANAGEMENT',
        primary_category: 'Customer Experience',
        confidence_score: 0.88,
        confidence_score_percentage: 88,
      },
    },
  ];
};
