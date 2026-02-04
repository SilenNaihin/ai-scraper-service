// import { ContactInfoRow } from '@/components/leads/ContactWithEnrichment';
// import { Contact } from '@/lib/lead-types';
// import { EnvelopeIcon } from '@heroicons/react/24/outline';
// import React from 'react';

// interface EmailCellProps {
//   contact: Contact;
//   onEnrichEmail: (contact: Contact) => void;
//   enrichingState: {
//     [key: string]: 'email' | 'phone' | 'both' | null;
//   };
//   isAuthenticated?: boolean;
//   isOnboarding?: boolean;
//   showNotifications?: boolean;
//   isFirstContact?: boolean;
// }

// const EmailCell: React.FC<EmailCellProps> = ({
//   contact,
//   onEnrichEmail,
//   enrichingState,
//   isAuthenticated = true,
//   isOnboarding = false,
//   showNotifications = false,
//   isFirstContact = false,
// }) => {
//   const isEnrichingEmail =
//     enrichingState[contact.id] === 'email' ||
//     enrichingState[contact.id] === 'both';

//   return (
//     <div className="w-full h-full px-2 flex items-center justify-center">
//       <ContactInfoRow
//         icon={EnvelopeIcon}
//         value={contact.email}
//         isEnriched={!!contact.has_enriched_email}
//         onEnrich={() => onEnrichEmail(contact)}
//         enrichLabel="Email"
//         isLoading={isEnrichingEmail}
//         itemType="email"
//         isFirstContact={isFirstContact}
//         showNotification={showNotifications}
//         isOnboarding={isOnboarding}
//         isAuthenticated={isAuthenticated}
//       />
//     </div>
//   );
// };

// export default EmailCell;
