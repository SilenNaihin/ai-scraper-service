// import { ContactInfoRow } from '@/components/leads/ContactWithEnrichment';
// import { Contact } from '@/lib/lead-types';
// import { PhoneIcon } from '@heroicons/react/24/outline';
// import React from 'react';

// interface PhoneCellProps {
//   contact: Contact;
//   onEnrichPhone: (contact: Contact) => void;
//   enrichingState: {
//     [key: string]: 'email' | 'phone' | 'both' | null;
//   };
//   isAuthenticated?: boolean;
//   isOnboarding?: boolean;
//   showNotifications?: boolean;
//   isFirstContact?: boolean;
// }

// const PhoneCell: React.FC<PhoneCellProps> = ({
//   contact,
//   onEnrichPhone,
//   enrichingState,
//   isAuthenticated = true,
//   isOnboarding = false,
//   showNotifications = false,
//   isFirstContact = false,
// }) => {
//   const isEnrichingPhone =
//     enrichingState[contact.id] === 'phone' ||
//     enrichingState[contact.id] === 'both';

//   return (
//     <div className="w-full h-full px-2 flex items-center justify-center">
//       <ContactInfoRow
//         icon={PhoneIcon}
//         value={contact.phone_number}
//         isEnriched={!!contact.has_enriched_phone}
//         onEnrich={() => onEnrichPhone(contact)}
//         enrichLabel="Phone"
//         isLoading={isEnrichingPhone}
//         itemType="phone"
//         isFirstContact={isFirstContact}
//         showNotification={showNotifications}
//         isOnboarding={isOnboarding}
//         isAuthenticated={isAuthenticated}
//       />
//     </div>
//   );
// };

// export default PhoneCell;
