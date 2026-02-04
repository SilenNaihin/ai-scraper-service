'use client';

import Link from 'next/link';
import { LuCheck } from 'react-icons/lu';
import { Button } from '@/components/ui/button';
import HeroLine1 from './HeroLine1';
import HeroLine2 from './HeroLine2';
import HeroLine3 from './HeroLine3';
import { BOOK_URL } from '@/utils/constants';
import { useRouter } from 'next/navigation';

const Cta = () => {
  const router = useRouter();

  const handleSignup = () => {
    router.push('/signup');
  };
  return (
    <section className="relative flex min-h-[400px] w-full items-center justify-center overflow-hidden bg-gray-50 pb-[145px] pt-[135px] dark:bg-dark max-md:py-20">
      <div className="absolute left-1/2 top-0 max-w-[1612px] -translate-x-1/2 max-md:hidden">
        <HeroLine1 />
      </div>
      <div className="absolute bottom-0 left-0 w-full max-md:hidden">
        <HeroLine2 />
      </div>
      <div className="absolute left-1/2 top-0 -translate-x-1/2 md:hidden">
        <HeroLine3 />
      </div>
      <div className="container relative z-10 mx-auto px-4">
        <div className="flex w-full flex-col items-center justify-center text-center">
          <h2 className="mb-6 text-3xl font-bold tracking-tight text-primary">
            Solve your data bottleneck.
          </h2>
          <p className="mb-12 max-w-2xl text-lg text-primary/70">
            Build once, scale forever. No GTM engineers required.
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <Button
              onClick={handleSignup}
              size="lg"
              className="font-semibold rounded-full bg-gray-800 text-white hover:bg-black"
            >
              Sign up for free
            </Button>
          </div>
          <div className="mt-16 flex max-w-4xl flex-wrap items-center justify-center gap-6 md:gap-8 lg:mt-20">
            <div className="flex items-center gap-3">
              <LuCheck className="h-5 w-5 text-primary" />
              <span className="text-sm font-medium text-primary/80">
                Limited Spots Available
              </span>
            </div>
            <div className="flex items-center gap-3">
              <LuCheck className="h-5 w-5 text-primary" />
              <span className="text-sm font-medium text-primary/80">
                Special Beta Pricing
              </span>
            </div>
            <div className="flex items-center gap-3">
              <LuCheck className="h-5 w-5 text-primary" />
              <span className="text-sm font-medium text-primary/80">
                Dedicated 24/7 Support
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Cta;
