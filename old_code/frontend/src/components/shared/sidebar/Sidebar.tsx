'use client';
import { useAuth } from '@/components/provider/authProvider';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import React, {
  SetStateAction,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FaCoins } from 'react-icons/fa6';
import { IoLogInOutline, IoLogOutOutline, IoSparkles } from 'react-icons/io5';
import {
  LuBookMarked,
  LuBriefcase,
  LuCctv,
  LuChevronRight,
  LuCode,
  LuDownload,
  LuHouse,
  LuList,
  LuLock,
  LuLockOpen,
  LuLoader,
  LuPin,
  LuPinOff,
  LuPlus,
  LuSearch,
  LuServer,
  LuSettings,
  LuStore,
} from 'react-icons/lu';
import { HiCommandLine, HiOutlineCommandLine } from 'react-icons/hi2';

import tw from 'tailwind-styled-components';
import SidebarHeader from './Header';

import { renderLuIcon } from '@/utils/renderIcons';
import useDataFeedsStore from '@/utils/store/dataFeedsStore';
import { AnimatedText } from '@/components/ui/animated-text';
// import Tooltip from '@/components/shared/Tooltip';
// import { START_ONBOARDING_PATH } from '@/utils/constants';
// import useLastUrlStore from '@/store/lastUrlStore';

import { AnimatePresence, motion } from 'framer-motion';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';

// import { Crisp } from 'crisp-sdk-web';
// import AIChat from './AIChat';

interface TabGroup {
  title?: string;
  tabs: TabConfig[];
  id?: string;
  defaultClosed?: boolean;
  requiresAdmin?: boolean;
}

interface TabConfig {
  id: string;
  label: string;
  icon: React.ReactNode;
  path: string;
  requiresAuth?: boolean;
  requiresAdmin?: boolean;
  devFeature?: boolean;
  inBeta?: boolean;
  isOptimistic?: boolean;
  summary?: string;
  ref?: React.RefObject<HTMLButtonElement | null>;
}

const BOTTOM_TABS: TabGroup[] = [
  // {
  //   title: 'Admin',
  //   id: 'admin',
  //   requiresAdmin: true,
  //   defaultClosed: true,
  //   tabs: [
  //     {
  //       id: 'pipelines',
  //       label: 'Pipelines',
  //       icon: <HiOutlineCommandLine className="h-5 w-5" />,
  //       path: 'pipelines',
  //     },
  //     {
  //       id: 'scraper-admin',
  //       label: 'Scraper Admin',
  //       icon: <LuServer className="h-5 w-5" />,
  //       path: 'scraper-admin',
  //     },
  //     {
  //       id: 'admin',
  //       label: 'Dashboard',
  //       icon: <LuLockOpen className="h-5 w-5" />,
  //       path: 'admin',
  //     },
  //     // {
  //     //   id: 'temp-campaigns',
  //     //   label: 'Temp Campaigns',
  //     //   icon: <GrFlows className="h-5 w-5" />,
  //     //   path: 'temp-campaigns',
  //     // },
  //     // {
  //     //   id: 'admin-searches',
  //     //   label: 'Admin Searches',
  //     //   icon: <LuSearch className="h-5 w-5" />,
  //     //   path: 'admin-searches',
  //     // },
  //   ],
  // },
  {
    id: 'system',
    tabs: [
      // {
      //   id: 'marketplace',
      //   label: 'Marketplace',
      //   icon: <LuStore className="h-5 w-5" />,
      //   path: 'marketplace',
      //   requiresAuth: true,
      // },
      // {
      //   id: 'knowledge',
      //   label: 'Knowledge',
      //   icon: <LuBookMarked className="h-5 w-5" />,
      //   path: 'knowledge',
      //   requiresAuth: false,
      // },
      // {
      //   id: 'settings',
      //   label: 'Settings',
      //   icon: <LuSettings className="h-5 w-5" />,
      //   path: 'settings',
      // },
    ],
  },
];

interface TabProps {
  $isActive: boolean;
  $closed: boolean;
}

const Tab = tw.button<TabProps>`
  ${(props) => (props.$isActive ? 'bg-gray-100' : '')}}
  relative
  flex
  items-center
  ${({ $closed }) => ($closed ? 'py-2 px-3' : 'py-1 px-4')}
  w-full
  rounded-lg
  text-gray-600
  hover:bg-gray-100
  hover:text-purple
  transition-all
  duration-200
`;

interface SidebarProps {
  setClosed: (value: SetStateAction<boolean>) => void;
  closed: boolean;
  creditsRemaining: number | null;
}

const Sidebar: React.FC<SidebarProps> = ({
  setClosed,
  closed,
  creditsRemaining,
}) => {
  const { user, logout, workspaceId, token } = useAuth();
  const isAdmin = user?.is_admin || false;
  const router = useRouter();
  const pathname = usePathname();
  const [activeTab, setActiveTab] = useState<string>('home');
  const searchParams = useSearchParams();
  const isOnboarding = searchParams.has('onboarding');

  // const { getUrl, clearUrl } = useLastUrlStore();
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);
  const [isPinned, setIsPinned] = useState<boolean>(false);
  const [openedViaHover, setOpenedViaHover] = useState<boolean>(false);
  const [justClicked, setJustClicked] = useState<boolean>(false);

  // Use the data feeds store
  const {
    feeds,
    isLoading: isLoadingFeeds,
    currentFeedId,
    fetchFeeds,
    setCurrentFeedId,
  } = useDataFeedsStore();

  // Transform feeds into TOP_TABS format
  const TOP_TABS: (TabGroup | null)[] = useMemo(() => {
    if (feeds.length === 0) return [];

    const feedTabs: TabConfig[] = feeds.map((feed) => {
      // Use summary if available, otherwise use user_input. Truncate for display.
      const displayText = feed.summary || feed.user_input;
      const truncatedText =
        displayText.length > 50
          ? `${displayText.substring(0, 47)}...`
          : displayText;

      return {
        id: String(feed.id),
        label: truncatedText,
        icon: null,
        path: String(feed.id),
        isOptimistic: feed.isOptimistic,
        summary: feed.summary,
      };
    });

    // Add the + button to create new search
    const addFeedTab: TabConfig = {
      id: 'add-feed',
      label: 'New Search',
      icon: <LuPlus className="h-4 w-4" />,
      path: 'add-feed',
    };

    const feedGroup: TabGroup = {
      id: 'data-feeds',
      tabs: [...feedTabs, addFeedTab],
    };

    return [feedGroup];
  }, [feeds]);

  // Fetch data feeds on component mount when workspace and token are available
  useEffect(() => {
    if (workspaceId && token) {
      fetchFeeds(workspaceId, token);
    } else {
      console.log(
        '❌ Sidebar: No workspace or token. WorkspaceId:',
        workspaceId,
        'Token:',
        token ? 'present' : 'null'
      );
    }
  }, [workspaceId, token, fetchFeeds]);

  // Toggle section collapse
  const toggleSection = (
    sectionId: string,
    e: React.MouseEvent<HTMLElement>
  ) => {
    e.stopPropagation();
    setCollapsedSections((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(sectionId)) {
        newSet.delete(sectionId);
      } else {
        newSet.add(sectionId);
      }
      return newSet;
    });
  };

  // Initialize with any defaultClosed sections
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(
    () => {
      const initialCollapsed = new Set<string>();
      // Add defaultClosed sections to the initial set
      TOP_TABS.forEach((group) => {
        if (group && group.id && group.defaultClosed) {
          initialCollapsed.add(group.id);
        }
      });
      BOTTOM_TABS.forEach((group) => {
        if (group.id && group.defaultClosed) {
          initialCollapsed.add(group.id);
        }
      });
      return initialCollapsed;
    }
  );

  // Check if section is collapsed
  const isSectionCollapsed = (sectionId: string) => {
    return collapsedSections.has(sectionId);
  };

  useEffect(() => {
    const pathSegments = pathname.split('/').filter(Boolean);

    if (pathSegments.length === 0) {
      // We're on the home page - only set activeTab if currentFeedId exists
      // This prevents clearing currentFeedId from triggering this effect
      if (currentFeedId) {
        setActiveTab(currentFeedId);
      }
    } else if (pathSegments.length === 1) {
      // We're on a feed page
      const feedId = pathSegments[0];
      setActiveTab(feedId);
      setCurrentFeedId(feedId);
    } else {
      // Other pages
      setActiveTab(pathSegments[0].toLowerCase());
    }
  }, [pathname, setCurrentFeedId]); // Removed currentFeedId from dependencies to prevent race conditions

  // Auto-close sidebar on initial load if viewport width is above 1100px
  useEffect(() => {
    // Only run on client-side
    if (typeof window !== 'undefined') {
      // Use a small timeout to ensure this runs after initial render
      const timer = setTimeout(() => {
        if (window.innerWidth < 1100) {
          setClosed(true);
        }
      }, 0);

      return () => clearTimeout(timer);
    }
    // Empty dependency array ensures this only runs once on mount
  }, []);

  // Reset pin state when sidebar is manually closed
  useEffect(() => {
    if (closed) {
      setIsPinned(false);
      setOpenedViaHover(false);
    }
  }, [closed]);

  const tabClickHandler = (tab: TabConfig) => {
    // if (tab.requiresAuth && !user) {
    //   offTheBeatenBathRouting(searchParams, router, setShowSignUpModal);
    //   return;
    // }

    // Handle special add-feed button
    if (tab.id === 'add-feed') {
      // Explicitly clear both states immediately
      setActiveTab('');
      setCurrentFeedId(null);

      // If we're already on the home page, refresh to reset all state
      if (pathname === '/') {
        window.location.href = '/';
        return;
      }

      // Otherwise, navigate normally
      setTimeout(() => {
        router.push('/');
      }, 0);
      return;
    }

    // Handle URL state for tabs with lead types
    if (tab.id) {
      const currentPath = `/${tab.path}`;
      // const savedUrl = getUrl(tab.id);

      // If we're already on the page and have a saved URL, refresh
      // if (pathname === currentPath && savedUrl) {
      //   clearUrl(tab.id);
      //   // window.location.replace(currentPath);
      //   return;
      // }

      // // If we have a saved URL for this type, navigate to it
      // if (savedUrl) {
      //   router.push(`${currentPath}${savedUrl}`);
      //   return;
      // }
    }

    // Default navigation
    setActiveTab(tab.path);
    router.push(`/${tab.path}`);
  };

  const renderTabGroup = (
    group: TabGroup | null,
    index: number,
    groups: (TabGroup | null)[]
  ) => {
    if (!group || !group.id) return null;

    // Check if group requires admin access
    if (
      group.requiresAdmin &&
      !isAdmin &&
      process.env.NODE_ENV !== 'development'
    ) {
      return null;
    }

    const visibleTabs = group.tabs.filter(
      (tab) =>
        (!tab.requiresAdmin ||
          isAdmin ||
          process.env.NODE_ENV === 'development') &&
        (!tab.devFeature || process.env.NODE_ENV === 'development')
    );

    if (visibleTabs.length === 0) return null;

    const isCollapsed = isSectionCollapsed(group.id);

    // Check if this group doesn't have a title but follows a group that does
    const prevGroup = index > 0 ? groups[index - 1] : null;
    const needsExtraSpacing = !group.title && prevGroup?.title;

    return (
      <div
        className={`gap-2 flex flex-col ${
          closed && group.title ? 'mt-3 relative' : ''
        } ${needsExtraSpacing ? 'mt-2' : ''}`}
      >
        {closed && group.title && (
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                className="relative h-4 mx-2 cursor-pointer group"
                onClick={(e) => toggleSection(group.id!, e)}
                onMouseEnter={() => setHoveredTab(`section-${group.id}`)}
                onMouseLeave={() => setHoveredTab(null)}
              >
                {isCollapsed ? (
                  <div className="absolute top-1/2 -translate-y-1/2 left-0 right-0 flex justify-center gap-2">
                    <div className="h-[0.5px] w-2 bg-gray-400 group-hover:bg-primary transition-colors" />
                    <div className="h-[0.5px] w-2 bg-gray-400 group-hover:bg-primary transition-colors" />
                    <div className="h-[0.5px] w-2 bg-gray-400 group-hover:bg-primary transition-colors" />
                  </div>
                ) : (
                  <div className="absolute top-1/2 left-0 right-0 h-[1px] bg-gray-300 group-hover:bg-primary transition-colors" />
                )}
              </div>
            </TooltipTrigger>
            <TooltipContent side="right">{group.title}</TooltipContent>
          </Tooltip>
        )}

        {group.title && !closed && (
          <div
            className="flex items-center px-4 mt-2 -mb-1 w-full text-gray-500 text-sm font-medium cursor-pointer hover:bg-gray-50 rounded-lg transition-colors py-1"
            onClick={(e) => toggleSection(group.id!, e)}
          >
            <motion.div
              initial={false}
              animate={{ rotate: isCollapsed ? 0 : 90 }}
              transition={{ duration: 0.3 }}
              className="mr-1"
            >
              <LuChevronRight className="h-5 w-5" />
            </motion.div>
            <span>{group.title}</span>
            {group.requiresAdmin && (
              <LuLock className="ml-auto h-3.5 w-3.5 text-primary" />
            )}
          </div>
        )}

        <AnimatePresence initial={false}>
          {(!isCollapsed || (closed && !isCollapsed)) && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeInOut' }}
              className={`flex flex-col gap-2 overflow-hidden ${
                closed ? 'min-h-0' : ''
              }`}
            >
              {visibleTabs
                .filter((tab) => !closed || tab.id === 'add-feed')
                .map((tab) => (
                  <motion.div
                    key={tab.id}
                    initial={{ opacity: 0, x: -20, scale: 0.95 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -20, scale: 0.95 }}
                    transition={{
                      duration: 0.3,
                      ease: 'easeOut',
                      delay: tab.isOptimistic ? 0 : 0.1,
                    }}
                  >
                    {closed ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Tab
                            $isActive={
                              currentFeedId === tab.id || activeTab === tab.path
                            }
                            onClick={() => tabClickHandler(tab)}
                            ref={tab.ref as React.Ref<HTMLButtonElement>}
                            $closed={closed}
                            onMouseEnter={() => setHoveredTab(tab.path)}
                            onMouseLeave={() => setHoveredTab(null)}
                            className={`${closed ? 'justify-center' : ''} ${
                              tab.id === 'add-feed'
                                ? 'bg-white hover:bg-gray-50'
                                : ''
                            }`}
                          >
                            {tab.icon && (
                              <div
                                className={`${
                                  closed ? 'w-6 flex justify-center' : 'w-10'
                                } `}
                              >
                                {tab.icon}
                              </div>
                            )}
                            {!closed && (
                              <div className="flex items-center w-full">
                                <AnimatedText
                                  text={tab.label}
                                  isOptimistic={tab.isOptimistic}
                                />
                                <div className="flex items-center gap-1">
                                  {/* {tab.inBeta && (
                                  <span className="text-xs font-medium text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded-full">
                                    BETA
                                  </span>
                                )} */}
                                  {tab.requiresAdmin && (
                                    <LuLock className="ml-1 h-3.5 w-3.5 text-primary" />
                                  )}
                                  {tab.devFeature && (
                                    <LuCode className="ml-1 h-3.5 w-3.5 text-primary" />
                                  )}
                                </div>
                              </div>
                            )}
                          </Tab>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                          {tab.summary || tab.label}
                        </TooltipContent>
                      </Tooltip>
                    ) : (
                      <Tab
                        $isActive={
                          currentFeedId === tab.id || activeTab === tab.path
                        }
                        onClick={() => tabClickHandler(tab)}
                        ref={tab.ref as React.Ref<HTMLButtonElement>}
                        $closed={closed}
                        onMouseEnter={() => setHoveredTab(tab.path)}
                        onMouseLeave={() => setHoveredTab(null)}
                        className={`${closed ? 'justify-center' : ''} ${
                          tab.id === 'add-feed'
                            ? 'bg-white hover:bg-gray-50'
                            : ''
                        }`}
                      >
                        {tab.icon && (
                          <div
                            className={`${
                              closed ? 'w-6 flex justify-center' : 'w-10'
                            } `}
                          >
                            {tab.icon}
                          </div>
                        )}
                        {!closed && (
                          <div className="flex items-center justify-between w-full">
                            <AnimatedText
                              text={tab.label}
                              isOptimistic={tab.isOptimistic}
                            />
                            <div className="flex items-center gap-1">
                              {/* {tab.inBeta && (
                              <span className="text-xs font-medium text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded-full">
                                BETA
                              </span>
                            )} */}
                              {tab.requiresAdmin && (
                                <LuLock className="ml-1 h-3.5 w-3.5 text-primary" />
                              )}
                              {tab.devFeature && (
                                <LuCode className="ml-1 h-3.5 w-3.5 text-primary" />
                              )}
                            </div>
                          </div>
                        )}
                      </Tab>
                    )}
                  </motion.div>
                ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <Container
      className={`border-r ${closed ? 'w-[68px]' : 'w-[16.666667%]'}`}
      onMouseLeave={() => {
        if (!isPinned) {
          setClosed(true);
        }
      }}
    >
      <SidebarHeader
        setClosed={setClosed}
        closed={closed}
        isPinned={isPinned}
        setIsPinned={setIsPinned}
        openedViaHover={openedViaHover}
        setOpenedViaHover={setOpenedViaHover}
        justClicked={justClicked}
        setJustClicked={setJustClicked}
      />

      {/* Admin Chat Toggle (only shown in development) */}
      <TabsContainer>
        <TopTabs>
          {isLoadingFeeds ? (
            <div className="flex items-center justify-center py-8">
              {closed ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div>
                      <LuLoader className="h-6 w-6 animate-spin text-gray-400" />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    Loading data feeds...
                  </TooltipContent>
                </Tooltip>
              ) : (
                <div className="flex items-center gap-2">
                  <LuLoader className="h-5 w-5 animate-spin text-gray-400" />
                  <span className="text-sm text-gray-500">
                    Loading data feeds...
                  </span>
                </div>
              )}
            </div>
          ) : (
            TOP_TABS.map((group, index) => (
              <React.Fragment key={index}>
                {renderTabGroup(group, index, TOP_TABS)}
              </React.Fragment>
            ))
          )}
        </TopTabs>
        <div>
          {BOTTOM_TABS.map((group, index) => (
            <React.Fragment key={index}>
              {renderTabGroup(group, index, BOTTOM_TABS)}
            </React.Fragment>
          ))}

          {closed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="px-0.5 w-full">
                  <button
                    onClick={() => {
                      if (user) {
                        logout();
                        // if (process.env.NEXT_PUBLIC_CRISP_WEBSITE_ID) {
                        //   Crisp.chat.hide();
                        //   Crisp.session.reset();
                        // }
                      } else {
                        tabClickHandler({
                          id: 'signup',
                          label: 'Sign up',
                          icon: null,
                          path: 'signup',
                        });
                      }
                    }}
                    onMouseEnter={() => setHoveredTab('auth')}
                    onMouseLeave={() => setHoveredTab(null)}
                    className={`flex items-center px-4 py-2 rounded-lg ${
                      closed ? 'justify-center' : 'justify-between'
                    } w-full text-sm text-gray-500 hover:text-black hover:bg-gray-100 transition-colors`}
                  >
                    {!closed && (
                      <span className="truncate">
                        {user ? user.email : 'Sign up'}
                      </span>
                    )}
                    {user ? (
                      <IoLogOutOutline className="w-6 h-6 flex-shrink-0" />
                    ) : (
                      <IoLogInOutline className="w-6 h-6 flex-shrink-0" />
                    )}
                  </button>
                </div>
              </TooltipTrigger>
              <TooltipContent side="right">
                {user ? 'Sign out' : 'Sign up'}
              </TooltipContent>
            </Tooltip>
          ) : (
            <div className="px-0.5 w-full">
              <button
                onClick={() => {
                  if (user) {
                    logout();
                    // if (process.env.NEXT_PUBLIC_CRISP_WEBSITE_ID) {
                    //   Crisp.chat.hide();
                    //   Crisp.session.reset();
                    // }
                  } else {
                    tabClickHandler({
                      id: 'signup',
                      label: 'Sign up',
                      icon: null,
                      path: 'signup',
                    });
                  }
                }}
                onMouseEnter={() => setHoveredTab('auth')}
                onMouseLeave={() => setHoveredTab(null)}
                className={`flex items-center px-4 py-2 rounded-lg ${
                  closed ? 'justify-center' : 'justify-between'
                } w-full text-sm text-gray-500 hover:text-black hover:bg-gray-100 transition-colors`}
              >
                {!closed && (
                  <span className="truncate">
                    {user ? user.email : 'Sign up'}
                  </span>
                )}
                {user ? (
                  <IoLogOutOutline className="w-6 h-6 flex-shrink-0" />
                ) : (
                  <IoLogInOutline className="w-6 h-6 flex-shrink-0" />
                )}
              </button>
            </div>
          )}
        </div>
      </TabsContainer>
    </Container>
  );
};

export default Sidebar;

const Container = tw.div`
  flex
  flex-col
  h-full
  bg-white
  transition-all
  duration-300
`;

const TabsContainer = tw.div`
  flex
  flex-col
  flex-grow
  justify-between
  py-4
  px-2
`;

const TopTabs = tw.div`  
  flex
  flex-col
  gap-2
  overflow-y-auto
  max-h-[calc(100vh-240px)]
  scrollbar-thin
  scrollbar-thumb-gray-300
  scrollbar-track-transparent
`;
