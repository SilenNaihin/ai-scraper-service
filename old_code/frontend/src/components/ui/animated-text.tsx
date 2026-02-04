'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface AnimatedTextProps {
  text: string;
  className?: string;
  isOptimistic?: boolean;
}

export const AnimatedText: React.FC<AnimatedTextProps> = ({
  text,
  className = '',
  isOptimistic = false,
}) => {
  const [displayText, setDisplayText] = useState(text);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (displayText !== text && !isOptimistic) {
      setIsUpdating(true);

      // Simulate the "erasing" effect
      const eraseTimer = setTimeout(() => {
        setDisplayText(text);
        setIsUpdating(false);
      }, 150);

      return () => clearTimeout(eraseTimer);
    } else if (isOptimistic) {
      setDisplayText(text);
    }
  }, [text, displayText, isOptimistic]);

  return (
    <motion.span
      className={`truncate text-left ${className}`}
      initial={false}
      animate={{
        opacity: isUpdating ? [1, 0.3, 1] : 1,
        scale: isUpdating ? [1, 0.98, 1] : 1,
      }}
      transition={{ duration: 0.3, ease: 'easeInOut' }}
    >
      <AnimatePresence mode="wait">
        <motion.span
          key={displayText}
          initial={isOptimistic ? { opacity: 0.7 } : { opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -2 }}
          transition={{ duration: isOptimistic ? 0.1 : 0.2 }}
          className={isOptimistic ? 'opacity-70' : ''}
        >
          {displayText}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
};
