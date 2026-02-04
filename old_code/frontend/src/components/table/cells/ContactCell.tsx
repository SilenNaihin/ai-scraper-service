// import ContactWithEnrichment from '@/components/leads/ContactWithEnrichment';
// import { EnrichingState } from '@/components/leads/contact-enrichment';
// import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
// import { Credits } from '@/components/ui/credits';
// import { Contact } from '@/lib/lead-types';
// import { getConfidenceColor } from '@/types/leads';
// import { useState } from 'react';
// import { FaLinkedin, FaUser } from 'react-icons/fa';
// import { LuUserRoundSearch } from 'react-icons/lu';

// interface ContactCellProps {
//   firstName?: string;
//   lastName?: string | null;
//   linkedinUrl?: string;
//   profilePicUrl?: string;
//   showLinkedin?: boolean;
//   contacts?: Contact[];
//   onFindPeople?: () => void;
//   loadingContactIds?: string[];
//   onEnrichEmail?: (contact: Contact) => void;
//   onEnrichPhone?: (contact: Contact) => void;
//   enrichingState?: EnrichingState;
//   isAuthenticated?: boolean;
//   isOnboarding?: boolean;
//   showNotifications?: boolean;
//   leadId?: string;
//   searchedContacts?: boolean;
// }

// export const ContactCell = ({
//   firstName,
//   lastName,
//   linkedinUrl,
//   profilePicUrl,
//   showLinkedin = false,
//   contacts = [],
//   onFindPeople,
//   loadingContactIds = [],
//   onEnrichEmail,
//   onEnrichPhone,
//   enrichingState = {},
//   isAuthenticated = true,
//   isOnboarding = false,
//   showNotifications = false,
//   leadId,
//   searchedContacts = false,
// }: ContactCellProps) => {
//   const [isHovered, setIsHovered] = useState(false);

//   const useContactsArray = Array.isArray(contacts);

//   const fullName = `${firstName || ''} ${lastName || ''}`.trim();
//   const truncatedName =
//     fullName.length > 30 ? `${fullName.slice(0, 30)}...` : fullName;

//   const renderSingleContact = () => (
//     <div
//       className="flex items-center justify-between gap-2 w-full max-w-full"
//       onMouseEnter={() => setIsHovered(true)}
//       onMouseLeave={() => setIsHovered(false)}
//       onClick={(e) => e.stopPropagation()}
//     >
//       <div className="flex items-center gap-2 min-w-0 flex-1">
//         <div className="h-8 w-8 min-w-[2rem] flex-shrink-0 border border-gray-200 rounded-full flex items-center justify-center overflow-hidden bg-gray-50">
//           {profilePicUrl ? (
//             <img
//               src={profilePicUrl}
//               alt={`${fullName}'s profile`}
//               className="w-full h-full object-cover"
//             />
//           ) : (
//             <FaUser className="text-gray-300 w-4 h-4" />
//           )}
//         </div>
//         {linkedinUrl ? (
//           <a
//             href={linkedinUrl}
//             target="_blank"
//             rel="noopener noreferrer"
//             className="flex items-center justify-between gap-2 min-w-0 flex-1 text-blue-600 hover:text-blue-800"
//             onClick={(e) => e.stopPropagation()}
//           >
//             <span className="truncate" title={fullName}>
//               {truncatedName}
//             </span>
//             {showLinkedin && (
//               <div
//                 onClick={(e) => {
//                   e.stopPropagation();
//                   if (linkedinUrl) {
//                     window.open(linkedinUrl, '_blank');
//                   }
//                 }}
//                 className={`flex-shrink-0 ${
//                   isHovered ? 'text-blue-600' : 'text-gray-400'
//                 }`}
//               >
//                 <FaLinkedin className="w-4 h-4" />
//               </div>
//             )}
//           </a>
//         ) : (
//           <span className="text-gray-700 truncate" title={fullName}>
//             {truncatedName}
//           </span>
//         )}
//       </div>
//     </div>
//   );

//   const renderFindContactsButton = () => {
//     const isLoading = leadId && loadingContactIds?.includes(leadId);

//     if (searchedContacts) {
//       return (
//         <div
//           // onClick={(e) => {
//           //   e.stopPropagation();
//           //   if (onFindPeople) {
//           //     onFindPeople();
//           //   }
//           // }}
//           className="flex flex-col items-center justify-center h-full px-4 py-6 " // hover:text-primary
//         >
//           <div className="flex items-center gap-2">
//             <LuUserRoundSearch className="w-4 h-4" />
//             <div className="text-sm font-medium">No contacts found</div>
//           </div>

//           {/* <div className="flex items-center gap-2 mt-2 text-xs">
//             <LuRefreshCw className="w-4 h-4" />
//             <span>Try again (0-20 credits)</span>
//           </div> */}
//         </div>
//       );
//     }

//     return (
//       <div
//         className={`flex flex-col items-center justify-center h-full px-4 py-6 rounded-lg hover:bg-gray-100 transition-all group relative ${
//           isLoading
//             ? 'pointer-events-none cursor-not-allowed'
//             : 'cursor-pointer'
//         }`}
//         onClick={(e) => {
//           e.stopPropagation();
//           if (onFindPeople) {
//             onFindPeople();
//           }
//         }}
//       >
//         <div className="flex items-center gap-2 text-gray-500 group-hover:text-gray-900">
//           <LuUserRoundSearch className="w-5 h-5" />
//           <div className="text-sm font-medium">Find Contacts</div>
//         </div>
//         <Credits
//           amount="0-5"
//           className="mt-2"
//           tooltip="This will use between 0-5 credits depending on # of contacts found"
//         />
//         {isLoading && (
//           <div className="absolute inset-0 bg-white bg-opacity-60 flex flex-col gap-2 items-center justify-center pointer-events-none">
//             <LoadingSpinner
//               size="sm"
//               justSpinner={true}
//               className="text-gray-600"
//             />
//             <div className="text-xs bg-gray-100 px-2 py-1 rounded-md">
//               This may take up to 1 minute.
//             </div>
//           </div>
//         )}
//       </div>
//     );
//   };

//   const renderContactsList = () => (
//     <div
//       className="flex flex-col gap-2 w-full max-h-[150px] overflow-y-auto"
//       onClick={(e) => e.stopPropagation()}
//     >
//       {contacts
//         .slice()
//         .sort((a, b) => {
//           const scoreA = a.confidence_score_percentage || 0;
//           const scoreB = b.confidence_score_percentage || 0;
//           return scoreB - scoreA;
//         })
//         .map((contact, index) => (
//           <div
//             key={contact.id}
//             className="flex items-center justify-between w-full gap-2 p-2 border-b border-gray-100 last:border-b-0"
//           >
//             <div className="flex items-center gap-2 min-w-0 flex-1">
//               <div className="h-8 w-8 min-w-[2rem] flex-shrink-0 border border-gray-200 rounded-full flex items-center justify-center overflow-hidden bg-gray-50">
//                 {contact.profile_pic_url ? (
//                   <img
//                     src={contact.profile_pic_url}
//                     alt={`${contact.first_name || ''} ${
//                       contact.last_name || ''
//                     }'s profile`}
//                     className="w-full h-full object-cover"
//                   />
//                 ) : (
//                   <FaUser className="text-gray-300 w-4 h-4" />
//                 )}
//               </div>
//               <div className="flex flex-col min-w-0">
//                 <div className="flex items-center gap-2">
//                   <span className="text-sm font-medium text-gray-700 truncate">
//                     {`${contact.first_name || ''} ${
//                       contact.last_name || ''
//                     }`.trim()}
//                   </span>
//                   {contact.confidence_score_percentage !== undefined &&
//                     contact.confidence_score_percentage !== null && (
//                       <span
//                         className={`text-xs font-medium ${getConfidenceColor(
//                           contact.confidence_score_percentage / 100
//                         )}`}
//                       >
//                         {contact.confidence_score_percentage}%
//                       </span>
//                     )}
//                 </div>
//                 <div className="flex items-center gap-2">
//                   {contact.linkedin_url && (
//                     <a
//                       href={contact.linkedin_url}
//                       target="_blank"
//                       rel="noopener noreferrer"
//                     >
//                       <FaLinkedin className="w-4 h-4 hover:text-blue-600" />
//                     </a>
//                   )}
//                   {contact.title && (
//                     <span className="text-xs text-gray-500 truncate">
//                       {contact.title.length > 30
//                         ? contact.title.slice(0, 30) + '...'
//                         : contact.title}
//                     </span>
//                   )}
//                 </div>
//               </div>
//             </div>

//             {onEnrichEmail && onEnrichPhone && (
//               <ContactWithEnrichment
//                 contact={contact}
//                 onEnrichEmail={onEnrichEmail}
//                 onEnrichPhone={onEnrichPhone}
//                 enrichingState={enrichingState}
//                 isAuthenticated={isAuthenticated}
//                 isOnboarding={isOnboarding}
//                 showNotifications={showNotifications}
//                 isFirstContact={index === 0}
//               />
//             )}
//           </div>
//         ))}
//     </div>
//   );

//   if (useContactsArray) {
//     return (
//       <div className="w-full h-full">
//         {contacts.length > 0
//           ? renderContactsList()
//           : renderFindContactsButton()}
//       </div>
//     );
//   }

//   return renderSingleContact();
// };

// export default ContactCell;
