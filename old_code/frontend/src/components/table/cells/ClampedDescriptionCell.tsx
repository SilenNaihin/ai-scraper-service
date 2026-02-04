import React, { useState, useRef, useEffect } from 'react';
import tw from 'tailwind-styled-components';

interface ClampedDescriptionCellProps {
  description: string;
}

const ClampedDescriptionCell: React.FC<ClampedDescriptionCellProps> = ({
  description,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<'top' | 'bottom'>('bottom');

  useEffect(() => {
    if (isHovered && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const viewportMiddle = window.innerHeight / 2;
      setPosition(rect.top > viewportMiddle ? 'top' : 'bottom');
    }
  }, [isHovered]);

  return (
    <Container
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Description>{description}</Description>
      {isHovered && (
        <Tooltip $position={position}>
          <TooltipContent>{description}</TooltipContent>
        </Tooltip>
      )}
    </Container>
  );
};

export default ClampedDescriptionCell;

const Container = tw.div`
  relative
  h-full
  w-full
  cursor-pointer
`;

const Description = tw.div`
  line-clamp-4
  overflow-hidden
`;

interface TooltipProps {
  $position: 'top' | 'bottom';
}

const Tooltip = tw.div<TooltipProps>`
  absolute
  z-20
  min-w-[400px]
  max-w-2xl
  p-2
  text-sm
  text-white
  bg-gray-900/90
  rounded-lg
  shadow-lg
  ${(p) => (p.$position === 'top' ? 'bottom-full mb-1' : 'top-full mt-1')}
  left-0
  backdrop-blur-sm
`;

const TooltipContent = tw.div`
  max-h-[40vh]
  overflow-y-auto
  whitespace-pre-wrap
  break-words
  scrollbar-thin
  scrollbar-thumb-gray-400
  scrollbar-track-transparent
  pr-2
`;
