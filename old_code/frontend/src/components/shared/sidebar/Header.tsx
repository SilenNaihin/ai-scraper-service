'use client';

import { PRIMARY_REDIRECT_PATH } from '@/utils/constants';
import Link from 'next/link';
import {
  TbLayoutSidebarLeftCollapse,
  TbLayoutSidebarLeftExpand,
} from 'react-icons/tb';
import { LuPin } from 'react-icons/lu';

interface SidebarHeaderProps {
  closed: boolean;
  setClosed: React.Dispatch<React.SetStateAction<boolean>>;
  isPinned: boolean;
  setIsPinned: React.Dispatch<React.SetStateAction<boolean>>;
  openedViaHover: boolean;
  setOpenedViaHover: React.Dispatch<React.SetStateAction<boolean>>;
  justClicked: boolean;
  setJustClicked: React.Dispatch<React.SetStateAction<boolean>>;
}

const SidebarHeader: React.FC<SidebarHeaderProps> = ({
  setClosed,
  closed,
  isPinned,
  setIsPinned,
  openedViaHover,
  setOpenedViaHover,
  justClicked,
  setJustClicked,
}) => {
  return (
    <div className="flex border-b items-center px-4 h-24 w-full">
      <div className="flex items-center justify-between w-full">
        {!closed && openedViaHover && !isPinned ? (
          // Show pin button when opened via hover but not yet pinned
          <button
            onClick={() => setIsPinned(true)}
            className="flex items-center justify-center hover:text-gray-800 text-gray-600 flex-shrink-0"
            title="Pin sidebar"
          >
            <LuPin className="h-6 w-6 ml-1.5" />
          </button>
        ) : (
          // Show toggle button normally (closed, manually opened, or pinned)
          <button
            onMouseEnter={() => {
              if (closed && !justClicked) {
                setClosed(false);
                setOpenedViaHover(true);
              }
            }}
            onClick={() => {
              setJustClicked(true);
              setTimeout(() => setJustClicked(false), 200); // Reset after 200ms

              if (closed) {
                // If closed, open manually (not hover state)
                setClosed(false);
                setOpenedViaHover(false);
                setIsPinned(false);
              } else {
                // If open, always close completely
                setClosed(true);
                setIsPinned(false);
                setOpenedViaHover(false);
              }
            }}
            className="flex items-center justify-center hover:text-gray-800 text-gray-600 flex-shrink-0"
          >
            {closed ? (
              <TbLayoutSidebarLeftExpand className="h-6 w-6 ml-1.5" />
            ) : (
              <TbLayoutSidebarLeftCollapse className="h-6 w-6 ml-1.5" />
            )}
          </button>
        )}
        {!closed && (
          <div className="flex flex-row gap-4 items-center transition-all duration-300">
            <Link href={PRIMARY_REDIRECT_PATH}>
              <img
                src="/endflow/endflow_logo.png"
                alt="Endflow Logo"
                className="h-6"
              />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default SidebarHeader;
