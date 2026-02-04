import * as LuIcons from 'react-icons/lu';
import { LuUsers } from 'react-icons/lu';

// Utility function to render LucideIcons
export const renderLuIcon = (
  iconName: string | undefined | null,
  className: string = 'h-5 w-5'
): React.ReactNode => {
  if (!iconName) return <LuUsers className={className} />;

  // Get the icon component from LuIcons
  const IconComponent = (
    LuIcons as Record<string, React.ComponentType<{ className?: string }>>
  )[iconName];

  // Return the icon if found, otherwise return default
  return IconComponent ? (
    <IconComponent className={className} />
  ) : (
    <LuUsers className={className} />
  );
};
