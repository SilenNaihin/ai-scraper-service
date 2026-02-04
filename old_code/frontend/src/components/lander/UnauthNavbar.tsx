'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function UnauthNavbar() {
  const router = useRouter();

  const handleLogin = () => {
    router.push('/login');
  };

  const handleSignup = () => {
    router.push('/signup');
  };

  return (
    <nav className="fixed top-0 left-0 right-0 bg-white/20 w-full px-6 py-4 z-50 transition-all duration-300">
      <div className="flex items-center justify-between max-w-7xl mx-auto">
        {/* Logo */}
        <div className="flex items-center">
          <Image
            src="/endflow/endflow_logo.svg"
            alt="Endflow"
            width={100}
            height={28}
            className="h-7 w-auto"
          />
        </div>

        {/* Auth Buttons */}
        <div className="flex items-center gap-3">
          <Button
            onClick={handleLogin}
            className="text-gray-600 border border-gray-200 rounded-full bg-white hover:bg-gray-50"
          >
            Login
          </Button>
          <Button
            onClick={handleSignup}
            className="bg-gray-800 rounded-full text-white hover:bg-black"
          >
            Sign up for free
          </Button>
        </div>
      </div>
    </nav>
  );
}
