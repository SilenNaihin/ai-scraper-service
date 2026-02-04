'use client';

import { useState, useEffect, useRef } from 'react';
// import { useAuth } from '@/context/auth';
import { FaSignOutAlt } from 'react-icons/fa';
import tw from 'tailwind-styled-components';
import { useRouter } from 'next/navigation';

const Profile = () => {
  // const { user, signOut } = useAuth();
  const router = useRouter();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // const handleSignOut = async (e: React.MouseEvent) => {
  //   e.stopPropagation();
  //   try {
  //     await signOut();
  //     // await supabase.auth.signOut();
  //     router.push('/');
  //   } catch (error) {
  //     console.error('Sign out error:', error);
  //   }
  // };

  const toggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMenuOpen(!isMenuOpen);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  return (
    <MenuWrapper ref={menuRef}>
      <div className="flex items-center gap-2">
        <UserButton onClick={toggleMenu}>
          {/* {user?.user_metadata?.full_name?.charAt(0) || 'U'} */}U
        </UserButton>
        {/* {user?.user_metadata?.full_name} */}
      </div>
      {isMenuOpen && (
        <MenuContent onClick={(e: React.MouseEvent) => e.stopPropagation()}>
          <div>
            {/* <UserName>{user?.user_metadata?.full_name}</UserName> */}
            <UserName>John Doe</UserName>
            {/* <UserEmail>{user?.email}</UserEmail> */}
            <UserEmail>john.doe@example.com</UserEmail>
          </div>
          <Divider />
          <MenuItem>
            {/* onClick={handleSignOut} */}
            <FaSignOutAlt className="mr-2 h-4 w-4" />
            Log out
          </MenuItem>
        </MenuContent>
      )}
    </MenuWrapper>
  );
};

export default Profile;
const MenuWrapper = tw.div`
  relative
`;

const UserButton = tw.button`
  h-8 w-8 border-gray-700 bg-gray-200 text-gray-700 rounded-full border
`;

const MenuContent = tw.div`
  absolute bottom-full left-0 mb-2
  bg-white text-black
  w-48
  p-4
  rounded-lg
  shadow-lg
  border
`;

const UserName = tw.p`
 
`;

const UserEmail = tw.p`
  text-xs text-gray-500
`;

const Divider = tw.div`
  bg-gray-200
`;

const MenuItem = tw.div`
  flex gap-2 items-center
`;
