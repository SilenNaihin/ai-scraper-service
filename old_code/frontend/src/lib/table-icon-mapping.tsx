import { ReactElement } from 'react';
import { BiLink } from 'react-icons/bi';
import { BsCalendar2Date } from 'react-icons/bs';
import { FaBuilding, FaMapMarkerAlt } from 'react-icons/fa';
import {
  LuBadgeCheck,
  LuBriefcaseBusiness,
  LuClock,
  LuDollarSign,
  LuGlobe,
  LuLaptop,
  LuBrain,
  LuUsers,
  LuCalendar,
  LuSearch,
  LuFileText,
  LuSettings,
  LuFilter,
  LuTags,
  LuLanguages,
  LuBuilding2,
  LuUserCheck,
  LuTrendingUp,
} from 'react-icons/lu';
import { MdWorkOutline } from 'react-icons/md';
import { IoSparkles } from 'react-icons/io5';

/**
 * Pattern-based icon mapping rules
 * These patterns are matched against field names and labels to determine icons
 */
const ICON_PATTERNS = [
  // Job and work-related
  {
    patterns: ['job', 'work', 'position', 'role'],
    icon: <MdWorkOutline className="w-4 h-4" />,
  },
  { patterns: ['title'], icon: <MdWorkOutline className="w-4 h-4" /> },

  // Company-related
  {
    patterns: ['company'],
    excludes: ['size', 'founded'],
    icon: <FaBuilding className="w-4 h-4" />,
  },
  { patterns: ['company', 'size'], icon: <LuUsers className="w-4 h-4" /> },
  { patterns: ['company', 'found'], icon: <LuCalendar className="w-4 h-4" /> },
  { patterns: ['industry'], icon: <LuBriefcaseBusiness className="w-4 h-4" /> },

  // Location and geography
  {
    patterns: ['location', 'city', 'address'],
    icon: <FaMapMarkerAlt className="w-4 h-4" />,
  },
  { patterns: ['country', 'nation'], icon: <LuGlobe className="w-4 h-4" /> },

  // Work arrangements
  { patterns: ['remote'], icon: <LuLaptop className="w-4 h-4" /> },
  {
    patterns: ['experience', 'level', 'seniority'],
    icon: <LuBadgeCheck className="w-4 h-4" />,
  },

  // Compensation
  {
    patterns: ['salary', 'pay', 'compensation', 'wage', 'currency'],
    icon: <LuDollarSign className="w-4 h-4" />,
  },

  // Time and dates
  {
    patterns: ['date', 'time', 'age', 'posted', 'created', 'updated'],
    icon: <BsCalendar2Date className="w-4 h-4" />,
  },

  // Search and content
  {
    patterns: ['search', 'vector', 'semantic'],
    icon: <LuSearch className="w-4 h-4" />,
  },
  {
    patterns: ['description', 'content', 'text', 'summary'],
    icon: <LuFileText className="w-4 h-4" />,
  },

  // Language
  { patterns: ['language', 'lang'], icon: <LuLanguages className="w-4 h-4" /> },

  // Agency and recruitment
  {
    patterns: ['agency', 'agencies', 'recruiter'],
    icon: <LuBuilding2 className="w-4 h-4" />,
  },

  // Links and URLs
  {
    patterns: ['url', 'link', 'website', 'href'],
    icon: <BiLink className="w-4 h-4" />,
  },

  // Scores and metrics
  {
    patterns: ['score', 'rank', 'rating', 'metric'],
    icon: <LuBrain className="w-4 h-4" />,
  },

  // AI and enrichments
  {
    patterns: ['enrichment', 'ai', 'ml', 'artificial'],
    icon: <IoSparkles className="w-4 h-4 text-accent" />,
  },
];

/**
 * Type-based fallback icons
 */
const TYPE_ICONS: Record<string, ReactElement> = {
  boolean: <LuUserCheck className="w-4 h-4" />,
  number: <LuTrendingUp className="w-4 h-4" />,
  choice: <LuTags className="w-4 h-4" />,
  date: <BsCalendar2Date className="w-4 h-4" />,
  text: <LuFileText className="w-4 h-4" />,
};

/**
 * Generic icon mapping based on field names, types, and semantic content
 * This creates a pattern-matching system that automatically assigns appropriate icons
 */
export const getFieldIcon = (
  fieldName: string,
  fieldType?: string,
  fieldLabel?: string
): ReactElement => {
  const name = fieldName.toLowerCase();
  const label = (fieldLabel || '').toLowerCase();
  const combined = `${name} ${label}`.toLowerCase();

  // Try pattern matching
  for (const rule of ICON_PATTERNS) {
    const hasPattern = rule.patterns.some((pattern) =>
      combined.includes(pattern)
    );
    const hasExclude = rule.excludes
      ? rule.excludes.some((exclude) => combined.includes(exclude))
      : false;

    if (hasPattern && !hasExclude) {
      return rule.icon;
    }
  }

  // Fallback to type-based icons
  if (fieldType && TYPE_ICONS[fieldType]) {
    return TYPE_ICONS[fieldType];
  }

  // Default fallback
  return <LuFilter className="w-4 h-4" />;
};

/**
 * Gets a human-readable display name from a field name
 * Uses schema label if available, otherwise converts snake_case to Title Case
 */
export const getFieldDisplayName = (
  fieldName: string,
  fieldLabel?: string
): string => {
  // Use provided label if available and different from field name
  if (fieldLabel && fieldLabel !== fieldName) {
    return fieldLabel;
  }

  // Convert snake_case to Title Case
  return fieldName
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};
