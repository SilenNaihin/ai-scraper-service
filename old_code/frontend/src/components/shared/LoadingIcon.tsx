import { FC, ReactElement } from 'react';

/*
Usage Examples:

import { LuBot } from 'lucide-react';
import { LoadingIcon, LoadingIconScreen } from '@/components/shared/LoadingIcon';

// Basic usage
<LoadingIcon icon={<LuBot />} text="Loading..." size="lg" />

// Full screen loading
<LoadingIconScreen icon={<LuBot />} text="Preparing your agent..." size="xl" />

// Custom styling
<LoadingIcon 
  icon={<LuBot />} 
  text="Processing..." 
  size="md"
  className="my-8"
  iconClassName="text-blue-500"
/>
*/

interface LoadingIconProps {
  icon: ReactElement;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  text?: string;
  className?: string;
  iconClassName?: string;
}

export const LoadingIcon: FC<LoadingIconProps> = ({
  icon,
  size = 'md',
  text,
  className = '',
  iconClassName = '',
}) => {
  const sizeClasses = {
    sm: {
      icon: 'w-6 h-6',
      container: 'gap-2',
      text: 'text-sm',
    },
    md: {
      icon: 'w-8 h-8',
      container: 'gap-3',
      text: 'text-base',
    },
    lg: {
      icon: 'w-12 h-12',
      container: 'gap-4',
      text: 'text-lg',
    },
    xl: {
      icon: 'w-16 h-16',
      container: 'gap-5',
      text: 'text-xl',
    },
  };

  const currentSize = sizeClasses[size];

  return (
    <div
      className={`flex flex-col items-center justify-center ${currentSize.container} ${className}`}
    >
      {/* Animated icon container */}
      <div className="relative">
        {/* Pulsing background circle */}
        <div
          className={`absolute inset-0 rounded-full bg-primary/10 animate-ping ${currentSize.icon}`}
          style={{
            animationDuration: '2s',
            animationIterationCount: 'infinite',
          }}
        />

        {/* Main icon with breathing animation */}
        <div
          className={`relative flex items-center justify-center text-primary/80 animate-pulse ${currentSize.icon} ${iconClassName}`}
          style={{
            animationDuration: '1.5s',
            animationIterationCount: 'infinite',
          }}
        >
          {icon}
        </div>
      </div>

      {/* Optional text */}
      {text && (
        <p
          className={`font-medium text-muted-foreground animate-pulse ${currentSize.text}`}
          style={{
            animationDuration: '1.5s',
            animationIterationCount: 'infinite',
            animationDelay: '0.3s',
          }}
        >
          {text}
        </p>
      )}
    </div>
  );
};

// Full-screen loading variant for page-level loading
export const LoadingIconScreen: FC<LoadingIconProps> = (props) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <LoadingIcon {...props} />
    </div>
  );
};
