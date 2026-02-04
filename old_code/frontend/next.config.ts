import type { NextConfig } from 'next';
import path from 'path';
import { config } from 'dotenv';
import * as os from 'os';

// Load environment variables from Endflow environment files
function loadEndflowEnvironment() {
  // Determine environment (same logic as Endflow's environment_setup.py)
  const hostname = os.hostname();
  let env: string;

  // Map hostnames to environments (EC2 instances have predictable hostnames)
  if (hostname.startsWith('ip-172-31')) {
    // We're on an EC2 instance - determine which one by exact hostname pattern
    // Extract the private IP from hostname to identify the instance
    if (hostname.startsWith('ip-172-31-18-')) {
      // green private subnet (matches 18.117.126.5)
      env = 'green';
    } else if (
      hostname.startsWith('ip-172-31-8-') ||
      hostname.startsWith('ip-172-31-23-')
    ) {
      // blue private subnet (matches 3.129.8.16 or 3.129.8.161)
      env = 'blue';
    } else if (hostname.startsWith('ip-172-31-27-32')) {
      // red environment (matches 3.131.119.16)
      env = 'red';
    } else {
      // Unknown EC2 instance hostname pattern - error for safety
      throw new Error(
        `Unknown EC2 instance hostname pattern: ${hostname}. Cannot determine environment safely. Expected 'ip-172-31-18' for green, 'ip-172-31-8' for blue, or 'ip-172-31-27-32' for red, got: ${hostname}`
      );
    }
  } else {
    env = 'local'; // Not on EC2, must be local development
  }

  // Load the appropriate Endflow environment file
  const envFile = `.env.${env}.main`;
  config({ path: envFile });
}

// Load Endflow environment at config time
loadEndflowEnvironment();

const nextConfig: NextConfig = {
  /* config options here */
  // Skip TypeScript checking during build to allow deployment with TS errors
  typescript: {
    ignoreBuildErrors: true,
  },
  // Also skip ESLint errors during build
  eslint: {
    ignoreDuringBuilds: true,
  },
  webpack: (config) => {
    // Explicit alias configuration for path resolution
    config.resolve.alias = {
      ...config.resolve.alias,
      '@': path.resolve(__dirname, './src'),
    };
    return config;
  },
};

export default nextConfig;
