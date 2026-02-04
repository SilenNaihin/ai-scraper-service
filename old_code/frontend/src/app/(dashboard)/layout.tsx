'use client';

// import { StartOnboarding } from '@/components/onboarding/StartOnboarding';
// import { PaymentPromptModal } from '@/components/marketplace/PaymentPromptModal';
import { LoadingIcon } from '../../components/shared/LoadingIcon';
import { LoadingSpinner } from '../../components/shared/LoadingSpinner';
import Sidebar from '../../components/shared/sidebar/Sidebar';
// import { creditCount } from '@/lib/global-state/credit-count';
import useSidebarStore from '@/utils/store/sidebarStore';
import useAuthModalStore from '@/utils/store/authModalStore';
// import { Crisp } from 'crisp-sdk-web';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import posthog from 'posthog-js';
import { Suspense, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { LuBot } from 'react-icons/lu';

// Add this component at the top level, before DashboardLayout
// function MobileOverlay() {
//   return (
//     <div className="fixed inset-0 z-[999] bg-white p-8 flex flex-col items-center justify-center text-center md:hidden">
//       <div className="w-24 h-24 mb-8 text-primary">
//         <svg
//           xmlns="http://www.w3.org/2000/svg"
//           fill="none"
//           viewBox="0 0 24 24"
//           strokeWidth={1.5}
//           stroke="currentColor"
//         >
//           <path
//             strokeLinecap="round"
//             strokeLinejoin="round"
//             d="M9 17.25v1.007a3 3 0 0 1-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0 1 15 18.257V17.25m6-12V15a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 15V5.25m18 0A2.25 2.25 0 0 0 18.75 3H5.25A2.25 2.25 0 0 0 3 5.25m18 0V12H3V5.25"
//           />
//         </svg>
//       </div>
//       <h1 className="text-2xl font-bold text-gray-900 mb-4">
//         Please Use a Laptop
//       </h1>
//       <p className="text-gray-600 max-w-sm">
//         Endflow is optimized for larger screens. Please access this application
//         on your laptop or desktop computer for the best experience.
//       </p>
//     </div>
//   );
// }

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <LoadingIcon
            icon={<LuBot className="w-12 h-12" />}
            text="Loading..."
            size="xl"
          />
        </div>
      }
    >
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </Suspense>
  );
}

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const {
    isOpen,
    modalText,
    currentQuery,
    initialMode,
    closeModal,
    executeStoredAction,
    storedAction,
  } = useAuthModalStore();

  // const crispWebsiteId = process.env.NEXT_PUBLIC_CRISP_WEBSITE_ID || '';
  // if (crispWebsiteId && typeof window !== 'undefined') {
  //   Crisp.configure(crispWebsiteId);
  // }

  // if (user && crispWebsiteId) {
  //   Crisp.user.setEmail(user.email || '');
  //   Crisp.user.setNickname(
  //     user.user_metadata?.first_name + ' ' + user.user_metadata?.last_name
  //   );
  //   Crisp.chat.show();
  // }

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { isSidebarClosed, setIsSidebarClosed } = useSidebarStore();

  const [hoverPopupCart, setHoverPopupCart] = useState<boolean>(false);
  // const [creditsRemaining, setCreditsRemaining] = useState<number | null>(null);
  // const [showOnboarding, setShowOnboarding] = useState(true);
  // const [showPaymentPrompt, setShowPaymentPrompt] = useState(true);

  // const [hasActiveSubscriptions, setHasActiveSubscriptions] = useState(false);
  // const [hasPastDue, setHasPastDue] = useState(false);
  // const [trialStatuses, setTrialStatuses] = useState<{
  //   canShowTrial: boolean;
  //   trialActive: boolean;
  //   trialDays: number | null;
  //   lastCouponCode: string | null;
  // } | null>(null);

  // Handle auth state and routing
  // useEffect(() => {
  //   if (!authLoading) {
  //     // Allow unauthenticated access to /leads
  //     if (
  //       !user &&
  //       pathname !== LEAD_ONBOARDING_PATH &&
  //       pathname !== '/knowledge'
  //     ) {
  //       router.push('/login');
  //     } else {
  //       providersMounted.current = true;
  //       setIsLoading(false);
  //     }
  //   }
  // }, [user, authLoading, router, pathname]);

  // Initialize providers and fetch data only when authenticated
  // useEffect(() => {
  //   // Skip data fetching for unauthenticated users on /leads
  //   if (!user || !providersMounted.current) {
  //     return;
  //   }

  //   const fetchAndUpdateCredits = async () => {
  //     // Only fetch credits if user is authenticated
  //     if (!user) return;

  //     const { data, error } = await supabase
  //       .from('app_organization')
  //       .select('*')
  //       .single();

  //     if (!error && data) {
  //       creditCount.publish(data.credit_count);
  //     } else if (error) {
  //       toast.error('Failed to fetch credits remaining');
  //     }
  //   };

  //   fetchAndUpdateCredits();

  //   // Set up credit count subscription
  //   const unsubscribe = creditCount.subscribe(setCreditsRemaining);

  //   // Set up polling and visibility change handler for credits
  //   const updateCreditsIfVisible = () => {
  //     if (document.visibilityState === 'visible') {
  //       fetchAndUpdateCredits();
  //     }
  //   };

  //   const pollInterval = setInterval(updateCreditsIfVisible, 30000);
  //   document.addEventListener('visibilitychange', updateCreditsIfVisible);

  //   return () => {
  //     unsubscribe();
  //     clearInterval(pollInterval);
  //     document.removeEventListener('visibilitychange', updateCreditsIfVisible);
  //   };
  // }, [user, supabase, pathname]);

  // useEffect(() => {
  //   const handlePostHogIdentification = async (user: User) => {
  //     try {
  //       // Identify authenticated user
  //       posthog.identify(user.id.toString(), {
  //         email: user.email,
  //         user_id: user.id,
  //         type: 'authenticated',
  //       });

  //       // Link session replay
  //       const sessionReplayUrl = posthog.get_session_replay_url();
  //       // if (sessionReplayUrl) {
  //       //   const result = await supabaseApi.linkSessionReplay(sessionReplayUrl);
  //       //   if (result.error) {
  //       //     console.error(
  //       //       'Failed to link session replay:',
  //       //       result.error.message
  //       //     );
  //       //   }
  //       // }
  //     } catch (err) {
  //       console.error(
  //         'Error in PostHog identification:',
  //         err instanceof Error ? err.message : 'Unknown error'
  //       );
  //     }
  //   };

  //   if (user) {
  //     // linkOnboardingId();
  //     handlePostHogIdentification(user);
  //   } else {
  //     // Reset identification for logged out users
  //     posthog.reset();
  //   }
  // }, [user]);

  // // Execute stored action after successful authentication
  // useEffect(() => {
  //   // Only execute if auth is fully loaded, user exists, token/workspace available, and there's a stored action
  //   if (!authLoading && user && token && workspaceId && storedAction) {
  //     console.log('🎯 Executing stored action after successful authentication');
  //     executeStoredAction({ token, workspaceId });
  //   }
  // }, [
  //   authLoading,
  //   user,
  //   token,
  //   workspaceId,
  //   storedAction,
  //   executeStoredAction,
  // ]);

  // Show loading state while checking auth
  // if (authLoading) {
  //   return (
  //     <div className="min-h-screen flex items-center justify-center">
  //       <LoadingIcon icon={<LuBot className="w-12 h-12" />} size="lg" />
  //     </div>
  //   );
  // }

  // Redirect if not authenticated AND not on home page
  // if (!user && pathname !== '/') {
  //   router.push('/login');
  //   return null;
  // }

  // Show onboarding if:
  // 1. User hasn't dismissed it (showOnboarding is true)
  // No agents exist (removed, because they could have clicked off after creating agents in the onboarding flow)
  // 2. Not currently in onboarding flow
  // 3. Either can show trial or no active trial (meaning they need to start one)
  // 4. If they have an active subscription, we don't show onboarding
  // 5. 2 agents or less exist
  // const shouldShowOnboarding =
  //   showOnboarding &&
  //   creditCount.currentState === 0 &&
  //   // agents.length === 0 &&
  //   !isOnboarding &&
  //   trialStatuses?.canShowTrial &&
  //   !trialStatuses?.trialActive &&
  //   !hasActiveSubscriptions &&
  //   !hasPastDue &&
  //   !creditCount.currentState;
  // TODO: this will still show if we add 1 agent through the org table
  // but good enough for now

  // Show payment prompt if:
  // 1. User has a last coupon code (indicating they had a trial)
  // 2. Either:
  //    a. Trial is not active and can't show trial anymore
  //    b. Trial is active but has 2 or fewer days remaining
  // 3. Not in onboarding flow
  // 4. User hasn't dismissed it
  // const shouldShowPaymentPrompt =
  //   showPaymentPrompt &&
  //   trialStatuses?.lastCouponCode &&
  //   !isOnboarding &&
  //   ((trialStatuses?.trialActive &&
  //     trialStatuses?.trialDays !== null &&
  //     trialStatuses?.trialDays <= 2) ||
  //     (!trialStatuses?.trialActive && !trialStatuses?.canShowTrial));

  return (
    <div className="flex h-screen bg-white">
      {/* Add the mobile overlay */}
      {/* <MobileOverlay /> */}

      {/* Only show sidebar when authenticated */}
      {/* {((pathname !== '/' && !user) || user) && (
        <Sidebar
          closed={isSidebarClosed}
          setClosed={setIsSidebarClosed}
          // creditsRemaining={creditsRemaining}
          creditsRemaining={1000}
        />
      )} */}

      <main
        className={`flex flex-col flex-1 overflow-y-auto transition-all duration-300`}
      >
        {children}
      </main>

      {/* Only render Cart if user is authenticated */}
      {/* {user && pathname !== '/inbox' && (
                <HelpButton />
                // <>
                //   {shouldShowOnboarding ? (
                //     <StartOnboarding onClose={() => setShowOnboarding(false)} />
                //   ) : (
                //     ) : shouldShowPaymentPrompt ? (
                //       <PaymentPromptModal
                //         onClose={() => setShowPaymentPrompt(false)}
                //       />
                //     !isOnboarding && <HelpButton />
                //   )}
                // </>
              )} */}

      {/* Global Auth Modal */}
      {/* <AuthModal
        open={isOpen}
        onOpenChange={closeModal}
        modalText={modalText}
        currentQuery={currentQuery}
        initialMode={initialMode}
      /> */}
    </div>
  );
}
