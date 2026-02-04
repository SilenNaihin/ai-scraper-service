import { DisplayColumn } from '@/components/table/types';
import { COMPANY_SIZE_DISPLAY, SENIORITY_LEVEL_DISPLAY } from './constants';
import { Contact, Lead } from './lead-types';
import { BiLink } from 'react-icons/bi';
import { BsCalendar2Date } from 'react-icons/bs';
import { FaBuilding, FaIndustry, FaUsers } from 'react-icons/fa';
import { HiOutlineStatusOnline } from 'react-icons/hi';
import {
  LuBadgeCheck,
  LuBriefcaseBusiness,
  LuClock,
  LuLaptop,
  LuUsers,
} from 'react-icons/lu';
import { MdLocationOn, MdWorkOutline } from 'react-icons/md';
import ClampedDescriptionCell from '@/components/table/cells/ClampedDescriptionCell';
import { CompanyCell } from '@/components/table/cells/CompanyCell';
// import { ContactCell } from '@/components/table/cells/ContactCell';
import { IoSparkles } from 'react-icons/io5';
import { LuPlus } from 'react-icons/lu';

// Define interface for job subcategory
interface JobSubcategory {
  name: string;
}

// Define type for extended lead with job_subcategory
type JobLead = Lead & {
  job_subcategory?: JobSubcategory;
};

export type EnrichingState = {
  [key: string]: 'email' | 'phone' | 'both' | null;
};

// Define type for valid seniority levels
type SeniorityLevel = keyof typeof SENIORITY_LEVEL_DISPLAY;

// Job type display mapping
const JOB_TYPE_DISPLAY: Record<string, string> = {
  CONTRACT: 'Contract',
  FULL_TIME: 'Full-time',
  INTERNSHIP: 'Internship',
  PART_TIME: 'Part-time',
  TEMPORARY: 'Temporary',
};

// Define type for valid job types
type JobType = keyof typeof JOB_TYPE_DISPLAY;

export const getJobsTableColumns = (
  leads: Lead[],
  columns: string[],
  onFindPeople: (lead: Lead) => void,
  loadingContactIds: string[] = [],
  onEnrichEmail?: (contact: Contact) => void,
  onEnrichPhone?: (contact: Contact) => void,
  enrichingState?: EnrichingState,
  isAuthenticated?: boolean,
  isOnboarding?: boolean,
  showNotifications?: boolean
): DisplayColumn[] => {
  if (!leads.length || columns.length === 0) return [];

  const jobsTableColumns: DisplayColumn[] = [];

  if (columns.includes('Job Title')) {
    jobsTableColumns.push({
      header: {
        name: 'Job Title',
        icon: <MdWorkOutline />,
      },
      columnType: 'string',
      columnData: leads.map((lead) => {
        const details = lead.details as { title?: string; job_title?: string };
        return details.title || details.job_title || '';
      }),
    });
  }

  if (columns.includes('Post URL')) {
    jobsTableColumns.push({
      header: {
        name: 'Post URL',
        icon: <BiLink />,
      },
      columnType: 'link',
      columnData: leads.map((lead) => ({
        name: 'View Post',
        link: (lead.details as { post_url?: string }).post_url || '',
        hovered: false,
        key: lead.id,
      })),
    });
  }

  if (columns.includes('Posted Date')) {
    jobsTableColumns.push({
      header: {
        name: 'Posted Date',
        icon: <BsCalendar2Date />,
      },
      columnType: 'date',
      columnData: leads.map((lead) => lead.created_at),
    });
  }

  if (columns.includes('Company')) {
    jobsTableColumns.push({
      header: {
        name: 'Company',
        icon: <FaBuilding />,
      },
      columnType: 'component',
      columnData: leads.map((lead) => {
        const searchString = lead.companies[0]?.name ?? 'N/A';
        return {
          component: (
            <CompanyCell
              name={lead.companies[0]?.name ?? 'N/A'}
              website={lead.companies[0]?.website || ''}
              logoUrl={lead.companies[0]?.logo_url || ''}
            />
          ),
          key: lead.id,
          searchString,
        };
      }),
    });
  }

  if (columns.includes('Employees')) {
    jobsTableColumns.push({
      header: {
        name: 'Employees',
        icon: <LuUsers />,
      },
      columnType: 'string',
      columnData: leads.map(
        (lead) => COMPANY_SIZE_DISPLAY[lead.companies[0]?.company_size] || 'N/A'
      ),
    });
  }

  if (columns.includes('Industry')) {
    jobsTableColumns.push({
      header: {
        name: 'Industry',
        icon: <LuBriefcaseBusiness />,
      },
      columnType: 'string',
      columnData: leads.map((lead) => lead.companies[0]?.industry || 'N/A'),
    });
  }

  if (columns.includes('Primary Contact')) {
    jobsTableColumns.push({
      header: {
        name: 'Primary Contact',
        icon: <IoSparkles className="text-blue-600" />,
      },
      columnType: 'component',
      columnData: leads.map((lead) => {
        return {
          component: (
            <div className="flex h-full w-full cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-blue-200">
              <LuPlus className="h-5 w-5" />
            </div>
          ),
          key: lead.id,
        };
      }),
    });
  }

  if (columns.includes('ICP Fit %')) {
    jobsTableColumns.push({
      header: {
        name: 'ICP Fit %',
        icon: <IoSparkles className="text-blue-600" />,
      },
      columnType: 'component',
      columnData: leads.map((lead) => {
        return {
          component: (
            <div className="flex h-full w-full cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-blue-200">
              <LuPlus className="h-5 w-5" />
            </div>
          ),
          key: lead.id,
        };
      }),
    });
  }

  if (columns.includes('Category')) {
    jobsTableColumns.push({
      header: {
        name: 'Category',
        icon: <FaIndustry />,
      },
      columnType: 'string',
      columnData: leads.map(
        (lead) => (lead as JobLead).job_subcategory?.name || 'N/A'
      ),
    });
  }

  if (columns.includes('Job Type')) {
    jobsTableColumns.push({
      header: {
        name: 'Job Type',
        icon: <LuClock />,
      },
      columnType: 'string',
      columnData: leads.map((lead) => {
        const jobType = (lead.details as { job_type?: JobType }).job_type;
        return jobType && jobType in JOB_TYPE_DISPLAY
          ? JOB_TYPE_DISPLAY[jobType]
          : 'N/A';
      }),
    });
  }

  // if (columns.includes('Contacts')) {
  //   jobsTableColumns.push({
  //     header: {
  //       name: 'Contacts',
  //       icon: <FaUsers />,
  //     },
  //     columnType: 'component',
  //     columnData: leads.map((lead) => ({
  //       component: (
  //         <div className="relative flex h-full w-full flex-col items-center justify-center gap-1">
  //           <ContactCell
  //             contacts={lead.contacts}
  //             onFindPeople={
  //               lead.contacts.length === 0
  //                 ? () => onFindPeople(lead)
  //                 : undefined
  //             }
  //             leadId={lead.id}
  //             loadingContactIds={loadingContactIds}
  //             onEnrichEmail={onEnrichEmail}
  //             onEnrichPhone={onEnrichPhone}
  //             enrichingState={enrichingState}
  //             isAuthenticated={isAuthenticated}
  //             isOnboarding={isOnboarding}
  //             showNotifications={showNotifications}
  //             searchedContacts={
  //               lead.lead_type === 'jobs' && lead.contacts.length > 0
  //             }
  //           />
  //         </div>
  //       ),
  //       key: lead.id,
  //       searchString: lead.contacts
  //         .map(
  //           (contact) =>
  //             `${contact.first_name || ''} ${contact.last_name || ''}`
  //         )
  //         .join(' '),
  //     })),
  //   });
  // }

  if (columns.includes('Description')) {
    jobsTableColumns.push({
      header: {
        name: 'Description',
        icon: <HiOutlineStatusOnline />,
      },
      columnType: 'component',
      columnData: leads.map((lead) => {
        const description =
          (lead.details as { description?: string }).description || '';
        return {
          component: <ClampedDescriptionCell description={description} />,
          key: lead.id,
          searchString: description,
        };
      }),
    });
  }

  if (columns.includes('Location')) {
    jobsTableColumns.push({
      header: {
        name: 'Location',
        icon: <MdLocationOn />,
      },
      columnType: 'string',
      columnData: leads.map(
        (lead) =>
          (lead.details as { full_location?: string }).full_location || ''
      ),
    });
  }

  if (columns.includes('Seniority')) {
    jobsTableColumns.push({
      header: {
        name: 'Seniority',
        icon: <LuBadgeCheck />,
      },
      columnType: 'string',
      columnData: leads.map((lead) => {
        const seniority = (lead.details as { seniority_level?: string })
          .seniority_level;
        // Only use SENIORITY_LEVEL_DISPLAY if seniority is a valid key
        return seniority && seniority in SENIORITY_LEVEL_DISPLAY
          ? SENIORITY_LEVEL_DISPLAY[seniority as SeniorityLevel]
          : 'Unknown';
      }),
    });
  }

  if (columns.includes('Remote')) {
    jobsTableColumns.push({
      header: {
        name: 'Remote',
        icon: <LuLaptop />,
      },
      columnType: 'string',
      columnData: leads.map((lead) => {
        const isRemote = (lead.details as { is_remote?: boolean }).is_remote;
        return isRemote === true ? 'Yes' : 'No';
      }),
    });
  }

  return jobsTableColumns;
};
