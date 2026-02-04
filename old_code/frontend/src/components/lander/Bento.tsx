'use client';

import {
  LuClock,
  LuZap,
  LuFilter,
  LuUserPlus,
  LuSearch,
  LuMail,
  LuPhone,
  LuExternalLink,
  LuSearchCode,
  LuActivity,
} from 'react-icons/lu';
import { BentoCard, BentoGrid } from '../magicui/bento-grid';
import { AnimatedBeamMultipleOutputDemo } from '@/components/lander/BeamWebhooks';
import { Marquee } from '../magicui/marquee';
import { cn } from '@/lib/utils';
import { BOOK_URL } from '@/utils/constants';
import { TbFilterBolt, TbFilterCog, TbMailSearch } from 'react-icons/tb';
import { IoIosContact } from 'react-icons/io';
import { IoSparkles } from 'react-icons/io5';
import { Globe } from '../magicui/globe';

const contacts = [
  {
    name: 'Sarah Chen',
    company: 'TechFlow Inc',
    email: 's.chen@techflow.com',
    phone: '+1 (555) 123-4567',
    linkedin: 'linkedin.com/in/sarahchen',
    title: 'VP of Engineering',
    role: 'Hiring Manager',
  },
  {
    name: 'Marcus Rodriguez',
    company: 'DataVision Corp',
    email: 'm.rodriguez@datavision.com',
    phone: '+1 (555) 234-5678',
    linkedin: 'linkedin.com/in/marcusrod',
    title: 'Head of Talent',
    role: 'Talent Acquisition',
  },
  {
    name: 'Emily Johnson',
    company: 'CloudScale Ltd',
    email: 'e.johnson@cloudscale.io',
    phone: '+1 (555) 345-6789',
    linkedin: 'linkedin.com/in/emilyjohnson',
    title: 'Engineering Director',
    role: 'Hiring Manager',
  },
  {
    name: 'David Kim',
    company: 'StartupX',
    email: 'd.kim@startupx.com',
    phone: '+1 (555) 456-7890',
    linkedin: 'linkedin.com/in/davidkim',
    title: 'Talent Partner',
    role: 'Talent Acquisition',
  },
  {
    name: 'Lisa Wang',
    company: 'Innovation Labs',
    email: 'l.wang@innovationlabs.com',
    phone: '+1 (555) 567-8901',
    linkedin: 'linkedin.com/in/lisawang',
    title: 'Design Lead',
    role: 'Hiring Manager',
  },
];

const filterTags = [
  { label: 'Employees', active: false },
  { label: 'Seniority', active: true },
  { label: 'Industry', active: false },
  { label: 'Remote', active: false },
  { label: 'Contract Type', active: false },
  { label: 'Technology', active: true },
  { label: 'Keywords', active: false },
  { label: 'News', active: true },
  { label: 'Hiring Velocity', active: false },
  { label: 'Job Changes', active: false },
];

const features = [
  {
    Icon: IoIosContact,
    name: 'Enrich Leads',
    description: 'Phone numbers, emails, LinkedIns included.',
    href: BOOK_URL,
    cta: 'Learn more',
    className: 'col-span-3 lg:col-span-1',
    background: (
      <Marquee
        pauseOnHover
        className="absolute bottom-10 right-0 h-full w-full [--duration:20s] [mask-image:linear-gradient(to_top,transparent_10%,#000_80%)]"
        // vertical
      >
        {contacts.map((contact, idx) => (
          <div
            key={idx}
            className={cn(
              'relative my-auto w-64 cursor-pointer overflow-hidden rounded-xl border p-4',
              'border-gray-200/80 bg-white/90 hover:bg-white/95',
              'dark:border-gray-700/60 dark:bg-gray-900/90 dark:hover:bg-gray-800/95',
              'transform-gpu blur-[1px] transition-all duration-300 ease-out hover:blur-none',
              'shadow-sm hover:shadow-md'
            )}
          >
            <div className="flex items-start gap-3">
              <div
                style={{ borderRadius: '8px' }}
                className="flex h-10 w-10 items-center justify-center bg-gray-100 text-sm font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300"
              >
                {contact.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                  {contact.name}
                </div>
                <div className="truncate text-xs text-gray-600 dark:text-gray-400">
                  {contact.title} at {contact.company}
                </div>
                <div className="mb-2 mt-1">
                  <span
                    className={cn(
                      'inline-block rounded-md px-2 py-1 text-xs font-medium',
                      contact.role === 'Hiring Manager'
                        ? 'bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-400'
                        : 'bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400'
                    )}
                  >
                    {contact.role}
                  </span>
                </div>
                <div className="mt-2 space-y-1">
                  <div className="flex items-center gap-1.5 truncate text-xs text-gray-600 dark:text-gray-400">
                    <LuMail className="h-3 w-3 flex-shrink-0" />
                    {contact.email}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400">
                    <LuPhone className="h-3 w-3 flex-shrink-0" />
                    {contact.phone}
                  </div>
                  <div className="flex items-center gap-1.5 truncate text-xs text-blue-600 dark:text-blue-400">
                    <LuExternalLink className="h-3 w-3 flex-shrink-0" />
                    {contact.linkedin}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </Marquee>
    ),
  },
  {
    Icon: LuActivity,
    name: 'AI Signals',
    description:
      'Proprietary filters including hiring velocity, recent news, and more.',
    href: BOOK_URL,
    cta: 'Learn more',
    className: 'col-span-3 lg:col-span-2',
    background: (
      <div className="absolute inset-x-4 top-4 flex h-[300px] flex-col items-center justify-center p-6 transition-all duration-300 ease-out [mask-image:linear-gradient(to_top,transparent_1%,#000_100%)] group-hover:scale-105">
        <div className="mb-6 grid max-w-lg grid-cols-5 gap-2">
          {filterTags.map((filter, idx) => (
            <div
              key={idx}
              className={cn(
                'flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border px-4 py-2 text-xs font-medium transition-all duration-200 hover:shadow-sm',
                filter.active
                  ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-sm dark:border-blue-800/50 dark:bg-blue-950/30 dark:text-blue-300'
                  : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50 dark:text-gray-300 dark:hover:bg-gray-800'
              )}
            >
              {filter.label}
            </div>
          ))}
        </div>
        <div className="w-full max-w-md">
          <div className="relative">
            <div className="absolute left-3 top-1/2 -translate-y-1/2">
              <LuSearch className="h-4 w-4 text-gray-700" />
            </div>
            <input
              type="text"
              placeholder="senior ML engineer in finance. recently raised & working with a competitor"
              className="w-full rounded-xl border border-gray-300 bg-white py-3 pl-10 pr-4 text-sm shadow-sm transition-all duration-200 placeholder:text-gray-800 focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-400 dark:focus:border-blue-600 dark:focus:ring-blue-900/20"
              disabled
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <div className="h-4 w-0.5 animate-pulse bg-blue-500"></div>
            </div>
          </div>
        </div>
      </div>
    ),
  },
  {
    Icon: LuZap,
    name: 'Integrate',
    description:
      'Source leads while you sleep, and route them where you need them.',
    href: BOOK_URL,
    cta: 'Learn more',
    className: 'col-span-3 lg:col-span-2',
    background: (
      <AnimatedBeamMultipleOutputDemo className="absolute right-2 top-4 h-[300px] border-none transition-all duration-300 ease-out [mask-image:linear-gradient(to_top,transparent_1%,#000_100%)] group-hover:scale-105" />
    ),
  },
  {
    Icon: LuClock,
    name: '24/7 Lead Feed',
    description: 'While you sleep, we collect you leads.',
    href: BOOK_URL,
    cta: 'Learn more',
    className: 'col-span-3 lg:col-span-1',
    background: (
      <div className="absolute inset-0 flex items-center justify-center transition-all duration-300 ease-out [mask-image:linear-gradient(to_top,transparent_20%,#000_100%)] group-hover:scale-105">
        <div className="bg-background relative flex size-full max-w-lg items-center justify-center overflow-hidden rounded-lg border px-40 pb-40 pt-8 md:pb-60">
          {/* <span className="pointer-events-none whitespace-pre-wrap bg-gradient-to-b from-black to-gray-300/80 bg-clip-text text-center text-8xl font-semibold leading-none text-transparent dark:from-white dark:to-slate-900/10">
        Job Postings
      </span> */}
          <Globe className="top-0" />
          <div className="pointer-events-none absolute inset-0 h-full bg-[radial-gradient(circle_at_50%_200%,rgba(0,0,0,0.2),rgba(255,255,255,0))]" />
        </div>
      </div>
    ),
  },
];

export default function Bento() {
  return (
    <>
      <BentoGrid className="relative mx-auto max-w-7xl pt-24">
        {features.map((feature, idx) => (
          <BentoCard key={idx} {...feature} />
        ))}
      </BentoGrid>
    </>
  );
}
