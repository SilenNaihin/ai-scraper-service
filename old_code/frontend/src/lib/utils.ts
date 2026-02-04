import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Test comment to check if frontend changes are picked up by deploy

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Format integer with commas for thousands separator
export function formattedInt(num: number): string {
  return new Intl.NumberFormat('en-US').format(num);
}
