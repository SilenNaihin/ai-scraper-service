import React, { ReactNode } from 'react';
import tw from 'tailwind-styled-components';
// import ContactCell from './cells/ContactCell';
// import EmailCell from './cells/EmailCell';
import BooleanCell from './cells/BooleanCell';
import DateCell from './cells/DateCell';
import JsonArrayCell from './cells/JsonArrayCell';
import JsonCell from './cells/JsonCell';
import LinkedArrayCell from './cells/LinkedArrayCell';
import LinkedCell from './cells/LinkedCell';
import PercentageCell from './cells/PercentageCell';
// import PhoneCell from './cells/PhoneCell';
import StringArrayCell from './cells/StringArray';
import StringCell from './cells/StringCell';

export type ColumnDataMap = {
  string: string;
  number: number;
  email: string;
  date: Date | string;
  boolean: boolean;
  stringArray: string[];
  numArray: number[];
  status: {
    type: string;
    simple?: boolean;
  };
  link: {
    name: string;
    hovered: boolean;
    link?: string;
  };
  linkArray: {
    linkNamePairs: { link: string; name: string }[];
  };
  graph: {
    timePricePairs: {
      time: string;
      price: number;
    }[];
  };
  custom: React.ReactNode;
  component: {
    component: React.ReactNode;
    key: string;
  };
  object: Record<string, any>;
  objectArray: Record<string, any>[];
  percentage: {
    numerator?: number;
    denominator?: number;
    value?: string | number;
  };
  // contact: {
  //   contacts: Contact[];
  //   leadId: string;
  //   onFindPeople?: () => void;
  //   loadingContactIds?: string[];
  //   onEnrichEmail?: (contact: Contact) => void;
  //   onEnrichPhone?: (contact: Contact) => void;
  //   enrichingState?: any;
  //   isAuthenticated?: boolean;
  //   isOnboarding?: boolean;
  //   showNotifications?: boolean;
  //   searchedContacts?: boolean;
  // };
  // contactEmail: {
  //   contact: Contact;
  //   onEnrichEmail: (contact: Contact) => void;
  //   enrichingState: any;
  //   isAuthenticated?: boolean;
  //   isOnboarding?: boolean;
  //   showNotifications?: boolean;
  //   isFirstContact?: boolean;
  // };
  // contactPhone: {
  //   contact: Contact;
  //   onEnrichPhone: (contact: Contact) => void;
  //   enrichingState: any;
  //   isAuthenticated?: boolean;
  //   isOnboarding?: boolean;
  //   showNotifications?: boolean;
  //   isFirstContact?: boolean;
  // };
  company: {
    name: string;
    website?: string;
    logoUrl?: string;
  };
};

export type ColumnType =
  | 'string'
  | 'number'
  | 'date'
  | 'email'
  | 'boolean'
  | 'component'
  | 'link'
  | 'status'
  | 'object'
  | 'numArray'
  | 'linkArray'
  | 'stringArray'
  | 'objectArray'
  | 'percentage'
  // | 'contact'
  // | 'contactEmail'
  // | 'contactPhone'
  | 'company';

export const returnColumn = (
  type: ColumnType,
  data: ColumnDataMap[ColumnType],
  table?: boolean
): React.ReactElement => {
  // Helper function to conditionally wrap with <Td> if `table` is true
  const maybeWrapWithTd = (
    content: React.ReactNode,
    hover?: boolean,
    isComponent?: boolean
  ) => {
    if (!table) return <>{content}</>;
    return isComponent ? (
      <TdComponent style={{ height: 'inherit' }} $hover={hover}>
        {content}
      </TdComponent>
    ) : (
      <Td $hover={hover}>{content}</Td>
    );
  };

  switch (type) {
    case 'string':
      return maybeWrapWithTd(
        <StringCell content={String(data || '')} />,
        false,
        true
      );
    case 'number':
      return maybeWrapWithTd(
        typeof data === 'number' ? data.toString() : String(data || '')
      );
    case 'date':
      return maybeWrapWithTd(
        <DateCell date={data as Date | string} />,
        false,
        true
      );
    case 'stringArray':
      const stringArrayData = Array.isArray(data) ? data : [];
      return maybeWrapWithTd(
        <StringArrayCell items={stringArrayData} />,
        false
      );
    case 'email':
      return maybeWrapWithTd(String(data || ''));
    case 'boolean':
      return maybeWrapWithTd(
        <BooleanCell value={Boolean(data)} />,
        false,
        true
      );
    case 'status':
      return maybeWrapWithTd(String(data || ''));
    case 'link':
      const linkedData = data as ColumnDataMap['link'];
      if (!linkedData || typeof linkedData !== 'object') {
        return maybeWrapWithTd('');
      }
      return maybeWrapWithTd(
        <LinkedCell
          hovered={linkedData.hovered || false}
          link={linkedData.link}
          name={linkedData.name || ''}
        />,
        true, // passing `hover` as true for hoverable Td,
        true
      );
    case 'linkArray':
      const arrayData = data as ColumnDataMap['linkArray'];
      if (
        !arrayData ||
        typeof arrayData !== 'object' ||
        !arrayData.linkNamePairs
      ) {
        return maybeWrapWithTd('');
      }
      return maybeWrapWithTd(
        <LinkedArrayCell linkNamePairs={arrayData.linkNamePairs} />,
        true // passing `hover` as true for hoverable Td
      );
    case 'component':
      const componentData = data as ColumnDataMap['component'];
      if (!componentData || typeof componentData !== 'object') {
        return maybeWrapWithTd('');
      }
      return maybeWrapWithTd(componentData.component, false, true);
    case 'object':
      const objectData = data as ColumnDataMap['object'];
      if (!objectData || typeof objectData !== 'object') {
        return maybeWrapWithTd('');
      }
      return maybeWrapWithTd(<JsonCell object={objectData} />, false);
    case 'objectArray':
      const objectArrayData = data as ColumnDataMap['objectArray'];
      if (!Array.isArray(objectArrayData)) {
        return maybeWrapWithTd('');
      }
      return maybeWrapWithTd(
        <JsonArrayCell objectArray={objectArrayData} />,
        false,
        true
      );
    case 'percentage':
      const percentageData = data as ColumnDataMap['percentage'];
      if (!percentageData || typeof percentageData !== 'object') {
        return maybeWrapWithTd('');
      }
      return maybeWrapWithTd(
        <PercentageCell
          numerator={percentageData.numerator}
          denominator={percentageData.denominator}
          value={percentageData.value}
        />,
        false,
        true
      );
    // case 'contact':
    //   const contactData = data as ColumnDataMap['contact'];
    //   return maybeWrapWithTd(
    //     <ContactCell
    //       contacts={contactData.contacts}
    //       leadId={contactData.leadId}
    //       onFindPeople={contactData.onFindPeople}
    //       loadingContactIds={contactData.loadingContactIds}
    //       onEnrichEmail={contactData.onEnrichEmail}
    //       onEnrichPhone={contactData.onEnrichPhone}
    //       enrichingState={contactData.enrichingState}
    //       isAuthenticated={contactData.isAuthenticated}
    //       isOnboarding={contactData.isOnboarding}
    //       showNotifications={contactData.showNotifications}
    //       searchedContacts={contactData.searchedContacts}
    //     />,
    //     false,
    //     true
    //   );
    // case 'contactEmail':
    //   const emailData = data as ColumnDataMap['contactEmail'];
    //   return maybeWrapWithTd(
    //     <EmailCell
    //       contact={emailData.contact}
    //       onEnrichEmail={emailData.onEnrichEmail}
    //       enrichingState={emailData.enrichingState}
    //       isAuthenticated={emailData.isAuthenticated}
    //       isOnboarding={emailData.isOnboarding}
    //       showNotifications={emailData.showNotifications}
    //       isFirstContact={emailData.isFirstContact}
    //     />,
    //     false,
    //     true
    //   );
    // case 'contactPhone':
    //   const phoneData = data as ColumnDataMap['contactPhone'];
    //   return maybeWrapWithTd(
    //     <PhoneCell
    //       contact={phoneData.contact}
    //       onEnrichPhone={phoneData.onEnrichPhone}
    //       enrichingState={phoneData.enrichingState}
    //       isAuthenticated={phoneData.isAuthenticated}
    //       isOnboarding={phoneData.isOnboarding}
    //       showNotifications={phoneData.showNotifications}
    //       isFirstContact={phoneData.isFirstContact}
    //     />,
    //     false,
    //     true
    //   );
    default:
      return maybeWrapWithTd('Unsupported type');
  }
};

interface TdProps {
  $hover?: boolean;
}

const Td = tw.td<TdProps>`
  px-4 py-1 border-b border-gray-200 border-r last-of-type:border-r-0
  ${(p) => (p.$hover ? 'hover:bg-gray-100 cursor-pointer' : '')}
`;

const TdComponent = tw.td<TdProps>`
  p-0 relative border-b border-gray-200 border-r last-of-type:border-r-0 
  ${(p) => (p.$hover ? 'hover:bg-gray-100 cursor-pointer' : '')}
`;

interface BaseColumn {
  header: {
    name: string;
    icon: ReactNode;
  };
  columnType: ColumnType;
  isHidden?: boolean; // Whether this column is hidden by default
  isFilterActive?: boolean; // Whether this column is shown due to active filter
  filterable?: boolean; // Whether this column can be filtered (for showing filter icon)
}

// Column-specific interfaces
interface StringColumn extends BaseColumn {
  columnType: 'string';
  columnData: string[];
}

interface NumberColumn extends BaseColumn {
  columnType: 'number';
  columnData: number[];
}

interface DateColumn extends BaseColumn {
  columnType: 'date';
  columnData: string[];
}

interface ComponentColumn extends BaseColumn {
  columnType: 'component';
  columnData: {
    component: ReactNode;
    key: string;
    searchString?: string; // Add this optional field
  }[];
}

interface LinkColumn extends BaseColumn {
  columnType: 'link';
  columnData: { name: string; link: string; hovered: boolean; key: string }[];
}

interface LinkArrayColumn extends BaseColumn {
  columnType: 'linkArray';
  columnData: {
    linkNamePairs: { name: string; link: string; key: string }[];
    key: string;
  }[];
}

interface EmailColumn extends BaseColumn {
  columnType: 'email';
  columnData: string[];
}

interface BooleanColumn extends BaseColumn {
  columnType: 'boolean';
  columnData: boolean[];
}

interface StatusColumn extends BaseColumn {
  columnType: 'status';
  columnData: string[];
}

interface StringArrayColumn extends BaseColumn {
  columnType: 'stringArray';
  columnData: string[][];
}

interface ObjectColumn extends BaseColumn {
  columnType: 'object';
  columnData: Record<string, any>[];
}

interface ObjectArrayColumn extends BaseColumn {
  columnType: 'objectArray';
  columnData: Record<string, any>[][];
}

interface PercentageColumn extends BaseColumn {
  columnType: 'percentage';
  columnData: {
    numerator?: number;
    denominator?: number;
    value?: string | number;
  }[];
}

// interface ContactColumn extends BaseColumn {
//   columnType: 'contact';
//   columnData: {
//     contacts: Contact[];
//     leadId: string;
//     onFindPeople?: () => void;
//     loadingContactIds?: string[];
//     onEnrichEmail?: (contact: Contact) => void;
//     onEnrichPhone?: (contact: Contact) => void;
//     enrichingState?: any;
//     isAuthenticated?: boolean;
//     isOnboarding?: boolean;
//     showNotifications?: boolean;
//     searchedContacts?: boolean;
//   }[];
// }

// interface ContactEmailColumn extends BaseColumn {
//   columnType: 'contactEmail';
//   columnData: {
//     contact: Contact;
//     onEnrichEmail: (contact: Contact) => void;
//     enrichingState: any;
//     isAuthenticated?: boolean;
//     isOnboarding?: boolean;
//     showNotifications?: boolean;
//     isFirstContact?: boolean;
//   }[];
// }

// interface ContactPhoneColumn extends BaseColumn {
//   columnType: 'contactPhone';
//   columnData: {
//     contact: Contact;
//     onEnrichPhone: (contact: Contact) => void;
//     enrichingState: any;
//     isAuthenticated?: boolean;
//     isOnboarding?: boolean;
//     showNotifications?: boolean;
//     isFirstContact?: boolean;
//   }[];
// }

export type DisplayColumn =
  | StringColumn
  | NumberColumn
  | EmailColumn
  | BooleanColumn
  | DateColumn
  | ComponentColumn
  | LinkColumn
  | StatusColumn
  | LinkArrayColumn
  | StringArrayColumn
  | ObjectColumn
  | ObjectArrayColumn
  | PercentageColumn;
// | ContactColumn
// | ContactEmailColumn
// | ContactPhoneColumn;

export interface SelectOption {
  value: string | number | boolean;
  label: string;
  color?: string;
}

// Add FilterableField type
export interface FilterableField {
  field: string;
  type:
    | 'string'
    | 'number'
    | 'select'
    | 'multiSelect'
    | 'date'
    | 'email'
    | 'boolean'
    | 'status'
    | 'link'
    | 'linkArray'
    | 'multiString'
    | 'lastExport';
  displayName: string;
  icon?: ReactNode;
  operations?: string[]; // Optional override for default operations
  getValue?: (data: any) => string; // Optional function to get the value from the data
  options?: SelectOption[]; // For select and multiSelect types
  getOptions?: (data: any[]) => SelectOption[]; // Function to dynamically generate options from data
  fixedValue?: string; // For lastExport type, the fixed date value to compare against
}

interface SearchableField {
  field: string;
  getValue: (data: any) => string;
}

export type TableSchema<T extends string> = {
  columns: string[];
  header?: {
    col: string;
    icon: ReactNode;
    type?: ColumnType;
  };
  customRenderer?: {
    type: string;
    component: React.ComponentType<any>;
    label: string;
    icon?: React.ComponentType;
    searchableFields?: (string | SearchableField)[];
    sortableFields?: {
      field: string;
      type: 'string' | 'number' | 'date';
      displayName: string;
      icon?: ReactNode;
    }[];
    filterableFields?: FilterableField[];
    dateFields?: string[];
    getData?: (data: any) => any;
    cols?:
      | number
      | {
          default?: number;
          sm?: number;
          md?: number;
          lg?: number;
          xl?: number;
          '2xl'?: number;
        };
    gap?: number;
  };
  type?: 'table' | 'roundedFixed'; // Add this for table styling
} & Record<string, any>;

// New nested field configuration types
export interface NestedFieldConfig {
  fieldPath: string; // e.g., "companies[0].name"
  displayName: string; // e.g., "Company Name"
  type: ColumnType;
  icon: string | null;
  originalField?: string; // Parent field this was split from
  values?: any[]; // Sample values for this field
}

export interface ColumnConfig {
  fieldPath: string; // The actual path to access data
  displayName: string; // What to show in the UI
  type: ColumnType;
  icon: string | null;
  order: number; // For column ordering
  isNested?: boolean; // Whether this was created from splitting
  parentField?: string; // Original field if nested
}

export interface TableConfig {
  columns: ColumnConfig[];
  selectedFields: string[]; // Field paths that are selected
  hiddenFields?: string[]; // Fields that exist but are hidden
}
