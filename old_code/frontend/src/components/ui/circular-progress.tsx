'use client';

interface CircularProgressProps {
  value?: number | string;
  numerator?: number;
  denominator?: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
  showValue?: boolean;
  innerContent?: React.ReactNode;
  autoColor?: boolean;
  color?: string;
}

export function CircularProgress({
  value: propValue,
  numerator: propNumerator,
  denominator = 100,
  size = 70,
  strokeWidth = 5,
  className = '',
  showValue = false,
  innerContent,
  autoColor = false,
  color,
}: CircularProgressProps) {
  const parseValue = (val: string | number | undefined): number => {
    if (val === undefined || val === null) return propNumerator ?? 0;

    if (typeof val === 'number') return val;

    if (typeof val === 'string') {
      const percentMatch = val.match(/(\d+(?:\.\d+)?)%/);
      if (percentMatch) {
        return parseFloat(percentMatch[1]);
      }

      const numMatch = val.match(/(\d+(?:\.\d+)?)/);
      if (numMatch) {
        return parseFloat(numMatch[1]);
      }
    }

    return propNumerator ?? 0;
  };

  let actualValue: number;
  let displayValue: number;

  if (typeof propValue === 'number') {
    actualValue = propValue;
    displayValue = propValue;
  } else if (typeof propValue === 'string' || propNumerator !== undefined) {
    const numerator = parseValue(propValue) ?? propNumerator ?? 0;
    displayValue = numerator;
    actualValue = Math.min(Math.max((numerator / denominator) * 100, 0), 100);
  } else {
    actualValue = 0;
    displayValue = 0;
  }

  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (actualValue / 100) * circumference;

  const getAutoColor = (percent: number): string => {
    const ratio = Math.max(0, Math.min(1, percent / 100));

    const red = Math.round(255 * (1 - ratio));
    const green = Math.round(255 * ratio);
    const blue = 0;

    return `rgb(${red}, ${green}, ${blue})`;
  };

  const strokeColor =
    color || (autoColor ? getAutoColor(actualValue) : 'currentColor');

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <div
        className="absolute inset-0 rounded-full "
        style={{
          width: size,
          height: size,
        }}
      />
      <svg
        className="transform -rotate-90 relative z-10"
        width={size}
        height={size}
      >
        <circle
          className="text-gray-100"
          strokeWidth={strokeWidth}
          stroke="currentColor"
          fill="transparent"
          r={radius}
          cx={size / 2}
          cy={size / 2}
        />
        <circle
          className={`transition-all duration-500 ease-out ${className}`}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          stroke={strokeColor}
          fill="transparent"
          r={radius}
          cx={size / 2}
          cy={size / 2}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {innerContent ||
          (showValue && (
            <div className="text-base font-medium">
              {Math.round(displayValue)}%
            </div>
          ))}
      </div>
    </div>
  );
}
