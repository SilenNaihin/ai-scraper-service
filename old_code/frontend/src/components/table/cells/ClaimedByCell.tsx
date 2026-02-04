// import { useAuth } from '@/context/auth';
// import { Lead } from '@/lib/lead-types';
// import { SupabaseApi } from '@/lib/SupabaseApi';
// import useShowSignUpModalStore from '@/store/showSignUpModalStore';
// import { createSupabaseClientSideClient } from '@/utils/supabase/client';
// import { UserIcon } from '@heroicons/react/24/outline';
// import { useRouter, useSearchParams } from 'next/navigation';
// import { useEffect, useState } from 'react';
// import toast from 'react-hot-toast';
// import { FiUserPlus } from 'react-icons/fi';
// import tw from 'tailwind-styled-components';
// import offTheBeatenBathRouting from '../../funnel/offTheBeatenBathRouting';

// interface ClaimedByCellProps {
//   lead: Lead;
//   onLeadUpdate?: (updatedLead: Lead) => void;
// }

// export const ClaimedByCell: React.FC<ClaimedByCellProps> = ({
//   lead,
//   onLeadUpdate,
// }) => {
//   const { user } = useAuth();
//   const router = useRouter();
//   const searchParams = useSearchParams();
//   const { setShowSignUpModal } = useShowSignUpModalStore();
//   const isOnboarding = searchParams.has('onboarding');

//   const [isClaiming, setIsClaiming] = useState(false);
//   const [claimingUser, setClaimingUser] = useState<{
//     id: string;
//     first_name: string | null;
//     last_name: string | null;
//     email: string;
//   } | null>(null);

//   const supabaseApi = SupabaseApi.fromGivenClient(
//     createSupabaseClientSideClient()
//   );

//   useEffect(() => {
//     // Initialize claimed state from lead data
//     if (lead.claiming_user) {
//       setClaimingUser(lead.claiming_user);
//     }
//   }, [lead.claiming_user]);

//   const handleOffTheBeatenBathRouting = (action: string) => {
//     offTheBeatenBathRouting(searchParams, router, setShowSignUpModal);
//     toast.loading(
//       <div>
//         <span
//           onClick={() => setShowSignUpModal(true)}
//           className="text-primary hover:text-primary-dark font-medium text-left"
//         >
//           Create an account
//         </span>{' '}
//         to {action}
//       </div>,
//       {
//         icon: <FiUserPlus className="h-4 w-4" />,
//       }
//     );
//   };

//   const handleClaimLead = async (e: React.MouseEvent) => {
//     e.stopPropagation(); // Prevent row click navigation

//     if (!user) {
//       handleOffTheBeatenBathRouting('claim lead');
//       return;
//     }

//     const leadId = lead.id;

//     if (!leadId) {
//       toast.error('Missing required information to claim lead');
//       return;
//     }

//     setIsClaiming(true);

//     try {
//       const { error } = await supabaseApi.claimLead(leadId);

//       if (error) {
//         toast.error(error.message);
//       } else {
//         const newClaimingUser = {
//           id: user.id,
//           first_name: user.user_metadata?.first_name || null,
//           last_name: user.user_metadata?.last_name || null,
//           email: user.email || '',
//         };

//         setClaimingUser(newClaimingUser);
//         toast.success('Lead claimed successfully');

//         // Update the lead with claiming user info if callback provided
//         if (onLeadUpdate) {
//           onLeadUpdate({
//             ...lead,
//             claiming_user: newClaimingUser,
//           });
//         }
//       }
//     } catch (error) {
//       console.error('Failed to claim lead:', error);
//       if (error instanceof Error) {
//         toast.error(`Failed to claim lead: ${error.message}`);
//       } else {
//         toast.error('Failed to claim lead: Unknown error');
//       }
//     } finally {
//       setIsClaiming(false);
//     }
//   };

//   if (claimingUser) {
//     return (
//       <ClaimedContainer
//         className={
//           claimingUser.id === user?.id ? 'text-green-600' : 'text-red-500'
//         }
//       >
//         <UserIcon className="h-4 w-4" />
//         <span className="text-xs">
//           {claimingUser.id === user?.id ? (
//             <>You claimed</>
//           ) : (
//             <>
//               Claimed by{' '}
//               <span className="font-medium">
//                 {claimingUser.first_name || claimingUser.email}
//               </span>
//             </>
//           )}
//         </span>
//       </ClaimedContainer>
//     );
//   }

//   return (
//     <CenteredContainer>
//       <UnclaimedButton onClick={handleClaimLead} disabled={isClaiming}>
//         {isClaiming ? 'Claiming...' : 'Claim Lead'}
//       </UnclaimedButton>
//     </CenteredContainer>
//   );
// };

// const ClaimedContainer = tw.div`
//   flex
//   items-center
//   gap-1.5
//   text-sm
//   justify-center
// `;

// const UnclaimedButton = tw.button`
//   px-3
//   py-1.5
//   rounded-lg
//   font-medium
//   text-sm
//   transition-colors
//   border
//   border-gray-300
//   text-gray-700
//   hover:bg-gray-50
//   disabled:bg-gray-100
//   disabled:cursor-not-allowed
//   shadow-sm
//   hover:shadow
//   transition-all
// `;

// const CenteredContainer = tw.div`
//   flex
//   justify-center
//   items-center
//   h-full
// `;
