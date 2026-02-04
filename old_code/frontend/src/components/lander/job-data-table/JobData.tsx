'use client';

import React from 'react';
import { TableSchema } from '@/components/table/types';
import { getFakeJobsLeads } from './5FakeJobs';
import { getJobsTableColumns } from './jobs';
import EditTable from './EditTable';
import { JobsLead, Contact } from './lead-types';
import { BOOK_URL } from '@/utils/constants';
import { SiGoogle, SiGreenhouse, SiIndeed, SiLinkedin } from 'react-icons/si';
import { loxo } from '@/components/lander/BeamWebhooks';
import { WordRotate } from '@/components/magicui/word-rotate';

const tableSchema: TableSchema<'table'> = {
  columns: [
    'Job Title',
    'Seniority',
    'Employees',
    'Company',
    'Primary Contact',
    'ICP Fit %',
    'Location',
    // 'Contacts',
    'Post URL',
    'Industry',
    'Job Type',
    // 'Category',
    // 'Description',
    'Remote',
    'Posted Date',
  ],
  filterableFields: [],
};

export default function JobData() {
  // Get fake jobs data and cast as JobsLead array
  const jobsData = getFakeJobsLeads() as JobsLead[];

  // Mock functions for enrichment (for display purposes only)
  const handleEnrichEmail = (contact: Contact) => {
    console.log(
      'Mock enrich email for:',
      contact.first_name,
      contact.last_name
    );
    // Redirect to booking page
    window.open(BOOK_URL, '_blank');
  };

  const handleEnrichPhone = (contact: Contact) => {
    console.log(
      'Mock enrich phone for:',
      contact.first_name,
      contact.last_name
    );
    // Redirect to booking page
    window.open(BOOK_URL, '_blank');
  };

  // Create display columns using the jobs table function
  const displayColumns = getJobsTableColumns(
    jobsData,
    tableSchema.columns,
    () => {}, // onFindPeople - not needed for display
    [], // loadingContactIds - not needed for display
    handleEnrichEmail, // onEnrichEmail - mock function for display
    handleEnrichPhone, // onEnrichPhone - mock function for display
    {}, // enrichingState - not needed for display
    true, // isAuthenticated - set to true for display
    false, // isOnboarding - not needed for display
    false // showNotifications - not needed for display
  );

  return (
    <div className="from-white-50 bg-gradient-to-b to-white py-44">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header Section */}
        <div className="mb-8 text-center">
          <h2 className="text-3xl font-medium tracking-tight text-gray-900 sm:text-4xl">
            Stop building lists. Start building pipeline.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-gray-600">
            Use our 20m+ jobs and 100k+ daily scrapes to target high intent
            companies currently hiring for roles relevant to your business.
          </p>
        </div>

        {/* Table Section */}
        <EditTable
          displayColumns={displayColumns}
          schema={tableSchema}
          heightPx={450}
          rawData={jobsData}
        />

        {/* Bottom Info */}
        {/* <div className="mt-8 text-center">
          <p className="text-sm text-gray-500">Showing {jobsData.length} of millions.</p>
        </div> */}
      </div>
    </div>
  );
}
