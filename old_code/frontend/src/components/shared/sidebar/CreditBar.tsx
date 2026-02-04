const getCreditsColorClass = (credits: number | null) => {
  if (!credits) return 'text-gray-400';
  if (credits >= 950) return 'text-green-600';
  if (credits >= 500) return 'text-green-400';
  if (credits >= 250) return 'text-yellow-400';
  return 'text-orange-400';
};

const getProgressBarColorClass = (credits: number | null) => {
  if (!credits) return 'bg-gray-300';
  if (credits >= 950) return 'bg-green-500';
  if (credits >= 500) return 'bg-green-400';
  if (credits >= 250) return 'bg-yellow-400';
  if (credits >= 100) return 'bg-orange-400';
  return 'bg-red-500';
};
