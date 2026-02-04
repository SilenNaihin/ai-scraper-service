import React from 'react';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';

interface WhiteButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children?: React.ReactNode;
  isProcessing?: boolean;
  finalIsDisabled?: boolean;
  selectedRows?: Set<any>;
  buttonIcon?: React.ReactNode;
  buttonText?: string;
  variant?: 'outline' | 'ghost' | 'default' | 'link';
}

const FilterCount = ({ children }: { children: React.ReactNode }) => (
  <span className="ml-2 px-2 py-0.5 bg-gray-100 text-gray-700 text-xs rounded-full font-medium">
    {children}
  </span>
);

export function WhiteButton({
  children,
  isProcessing = false,
  finalIsDisabled = false,
  selectedRows,
  buttonIcon,
  buttonText,
  className = '',
  variant = 'outline',
  onClick,
  ...props
}: WhiteButtonProps) {
  return (
    <Button
      variant={variant}
      disabled={finalIsDisabled}
      onClick={onClick}
      className={`flex items-center font-medium justify-between px-3 py-1.5 border border-gray-200 bg-white rounded-md text-gray-700 hover:bg-gray-50 transition-colors gap-2 ${
        finalIsDisabled ? 'opacity-50 cursor-not-allowed' : ''
      } ${className}`}
      {...props}
    >
      <div className="flex items-center gap-2">
        {isProcessing ? (
          <LoadingSpinner size="sm" justSpinner className="text-gray-700" />
        ) : (
          buttonIcon
        )}
        <span className="font-medium">{buttonText || children}</span>
      </div>
      {selectedRows && selectedRows.size > 0 && (
        <FilterCount>{selectedRows.size}</FilterCount>
      )}
    </Button>
  );
}

export default WhiteButton;
