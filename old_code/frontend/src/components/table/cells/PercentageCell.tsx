import { CircularProgress } from '@/components/ui/circular-progress';
import React from 'react';

interface PercentageCellProps {
  numerator?: number;
  denominator?: number;
  value?: string | number;
}

const PercentageCell: React.FC<PercentageCellProps> = ({
  numerator,
  denominator = 100,
  value,
}) => {
  return (
    <div className="flex items-center justify-center">
      <CircularProgress
        value={value}
        numerator={numerator}
        denominator={denominator}
        size={70}
        strokeWidth={5}
        showValue={true}
        autoColor={true}
      />
    </div>
  );
};

export default PercentageCell;
