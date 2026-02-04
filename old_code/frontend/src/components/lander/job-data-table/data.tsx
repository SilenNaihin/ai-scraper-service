// Generate a random ID
export const generateId = (): string => {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

// Generate a week ago date
export const getWeekAgoDate = (): string => {
  const date = new Date()
  date.setDate(date.getDate() - 7)
  return date.toISOString()
}

// Map employee count to company size constant
export const getCompanySizeFromCount = (count: number): string => {
  if (count <= 1) return 'SOLO'
  if (count <= 10) return 'STARTUP'
  if (count <= 50) return 'SMALL'
  if (count <= 200) return 'MIDSIZE'
  if (count <= 500) return 'LARGE'
  if (count <= 1000) return 'ENTERPRISE_SMALL'
  if (count <= 5000) return 'ENTERPRISE_MEDIUM'
  if (count <= 10000) return 'ENTERPRISE_LARGE'
  return 'ENTERPRISE_XL'
}

// Generate sample contacts
export const generateContacts = (count: number = 3, leadIndex: number = -1, leadType: string = 'staffing') => {
  // For social leads, always return just one contact
  if (leadType === 'social') {
    return [
      {
        id: generateId(),
        title: 'Talent Acquisition Manager',
        lead_id: generateId(),
        headline: 'Emily Parker | Talent Acquisition Manager',
        full_name: 'Emily Parker',
        last_name: 'Parker',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'Emily',
        linkedin_url: 'https://linkedin.com/in/emily-parker',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: false,
        has_enriched_phone: false,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 90,
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: null,
        subregion_id: 1,
      },
    ]
  }

  // For MPC Automation leads, return specific contacts
  if (leadType === 'mpc_automation') {
    return [
      {
        id: generateId(),
        title: 'Engineering Manager',
        lead_id: generateId(),
        headline: 'Alex Thompson | Engineering Manager',
        full_name: 'Alex Thompson',
        last_name: 'Thompson',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'Alex',
        linkedin_url: 'https://linkedin.com/in/alex-thompson',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: false,
        has_enriched_phone: false,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 88,
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: null,
        subregion_id: 1,
      },
      {
        id: generateId(),
        title: 'CTO',
        lead_id: generateId(),
        headline: 'Jessica Kim | CTO',
        full_name: 'Jessica Kim',
        last_name: 'Kim',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'Jessica',
        linkedin_url: 'https://linkedin.com/in/jessica-kim',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: false,
        has_enriched_phone: false,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 85,
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: null,
        subregion_id: 1,
      },
    ]
  }

  // If this is one of our specific leads, return the requested contacts
  if (leadIndex === 0) {
    return [
      {
        id: generateId(),
        title: 'VP of Engineering',
        lead_id: generateId(),
        headline: 'Michael Johnson | VP of Engineering',
        full_name: 'Michael Johnson',
        last_name: 'Johnson',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'Michael',
        linkedin_url: 'https://linkedin.com/in/michael-johnson',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: true,
        has_enriched_phone: false,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 95,
        association_record_id: Math.floor(Math.random() * 10000),
        email: 'enriched@example.com',
        phone_number: null,
        subregion_id: 1,
      },
      {
        id: generateId(),
        title: 'CTO',
        lead_id: generateId(),
        headline: 'Sarah Williams | CTO',
        full_name: 'Sarah Williams',
        last_name: 'Williams',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'Sarah',
        linkedin_url: 'https://linkedin.com/in/sarah-williams',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: false,
        has_enriched_phone: true,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 92,
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: '+1 (555) 555-5555',
        subregion_id: 1,
      },
    ]
  } else if (leadIndex === 1) {
    return [
      {
        id: generateId(),
        title: 'Director of Operations',
        lead_id: generateId(),
        headline: 'David Miller | Director of Operations',
        full_name: 'David Miller',
        last_name: 'Miller',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'David',
        linkedin_url: 'https://linkedin.com/in/david-miller',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: false,
        has_enriched_phone: false,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 98,
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: null,
        subregion_id: 1,
      },
      {
        id: generateId(),
        title: 'VP of Operations',
        lead_id: generateId(),
        headline: 'Maria Chen | VP of Operations',
        full_name: 'Maria Chen',
        last_name: 'Chen',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'Maria',
        linkedin_url: 'https://linkedin.com/in/maria-chen',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: false,
        has_enriched_phone: false,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 90,
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: null,
        subregion_id: 1,
      },
      {
        id: generateId(),
        title: 'Supply Chain Director',
        lead_id: generateId(),
        headline: 'James Wilson | Supply Chain Director',
        full_name: 'James Wilson',
        last_name: 'Wilson',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'James',
        linkedin_url: 'https://linkedin.com/in/james-wilson',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: false,
        has_enriched_phone: false,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 85,
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: null,
        subregion_id: 1,
      },
      {
        id: generateId(),
        title: 'Logistics Manager',
        lead_id: generateId(),
        headline: 'Priya Patel | Logistics Manager',
        full_name: 'Priya Patel',
        last_name: 'Patel',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'Priya',
        linkedin_url: 'https://linkedin.com/in/priya-patel',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: false,
        has_enriched_phone: false,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 75,
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: null,
        subregion_id: 1,
      },
      {
        id: generateId(),
        title: 'HR Director',
        lead_id: generateId(),
        headline: 'Thomas Lee | HR Director',
        full_name: 'Thomas Lee',
        last_name: 'Lee',
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: 'Thomas',
        linkedin_url: 'https://linkedin.com/in/thomas-lee',
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: false,
        has_enriched_phone: false,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: 70,
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: null,
        subregion_id: 1,
      },
    ]
  }

  const firstNames = ['John', 'Sarah', 'Michael', 'Emma', 'David', 'Jennifer', 'Robert', 'Lisa', 'William', 'Jessica']
  const lastNames = [
    'Smith',
    'Johnson',
    'Williams',
    'Brown',
    'Jones',
    'Miller',
    'Davis',
    'Garcia',
    'Rodriguez',
    'Wilson',
  ]
  const titles = [
    'VP of Sales',
    'Director of Recruiting',
    'Talent Acquisition Manager',
    'HR Director',
    'Chief People Officer',
    'Recruiting Lead',
    'Staffing Manager',
  ]

  return Array(count)
    .fill(null)
    .map(() => {
      const firstName = firstNames[Math.floor(Math.random() * firstNames.length)]
      const lastName = lastNames[Math.floor(Math.random() * lastNames.length)]

      return {
        id: generateId(),
        title: titles[Math.floor(Math.random() * titles.length)],
        lead_id: generateId(),
        headline: `${firstName} ${lastName} | ${titles[Math.floor(Math.random() * titles.length)]}`,
        full_name: `${firstName} ${lastName}`,
        last_name: lastName,
        created_at: getWeekAgoDate(),
        email_type: null,
        first_name: firstName,
        linkedin_url: `https://linkedin.com/in/${firstName.toLowerCase()}-${lastName.toLowerCase()}`,
        contact_type: 'HIRING_MANAGER',
        profile_pic_url: null,
        has_enriched_email: Math.random() > 0.5,
        has_enriched_phone: Math.random() > 0.7,
        associated_company_id: Math.floor(Math.random() * 10000),
        confidence_score_percentage: Math.floor(Math.random() * 100),
        association_record_id: Math.floor(Math.random() * 10000),
        email: null,
        phone_number: null,
        subregion_id: 1,
      }
    })
}
