// import { IssueBanner } from '@/components/shared/IssueBanner';
// import SupabaseProvider from '@/providers/supabase-provider';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Toaster } from 'react-hot-toast';
import './globals.css';
import { TooltipProvider } from '@/components/ui/tooltip';
import Script from 'next/script';
// import { CSPostHogProvider } from './providers';

const inter = Inter({ subsets: ['latin'] });

// I don't know why this was even here to begin with.
// if (!process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_')) {
//   console.error('Stripe key not loaded correctly in layout');
// }

export const metadata: Metadata = {
  title: 'Endflow',
  description: 'Prompt to data feed.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script id="rb2b-script" strategy="afterInteractive">
          {`
            !function () {var reb2b = window.reb2b = window.reb2b || [];
            if (reb2b.invoked) return;reb2b.invoked = true;reb2b.methods = ["identify", "collect"];
            reb2b.factory = function (method) {return function () {var args = Array.prototype.slice.call(arguments);
            args.unshift(method);reb2b.push(args);return reb2b;};};
            for (var i = 0; i < reb2b.methods.length; i++) {var key = reb2b.methods[i];reb2b[key] = reb2b.factory(key);}
            reb2b.load = function (key) {var script = document.createElement("script");script.type = "text/javascript";script.async = true;
            script.src = "https://s3-us-west-2.amazonaws.com/b2bjsstore/b/" + key + "/W6Z57H07L4OX.js.gz";
            var first = document.getElementsByTagName("script")[0];
            first.parentNode.insertBefore(script, first);};
            reb2b.SNIPPET_VERSION = "1.0.1";reb2b.load("W6Z57H07L4OX");}();
          `}
        </Script>
      </head>
      <body className={`${inter.className} w-full`} suppressHydrationWarning>
        <TooltipProvider>
          {children}
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: '#ffffff',
                color: '#1a1a1a',
                border: '1px solid #e5e7eb',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
              },
              success: {
                iconTheme: {
                  primary: '#2ab09c',
                  secondary: '#ffffff',
                },
                style: {
                  border: '1px solid #2ab09c',
                },
              },
              error: {
                iconTheme: {
                  primary: '#ef4444',
                  secondary: '#ffffff',
                },
                style: {
                  border: '1px solid #ef4444',
                },
              },
              loading: {
                iconTheme: {
                  primary: '#2ab09c',
                  secondary: '#ffffff',
                },
              },
              duration: 4000,
            }}
          />
        </TooltipProvider>
      </body>
    </html>
  );
}
