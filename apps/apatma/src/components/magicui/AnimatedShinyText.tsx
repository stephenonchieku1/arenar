'use client';

import React, { CSSProperties, ReactNode } from 'react';

interface AnimatedShinyTextProps {
  children: ReactNode;
  className?: string;
  shimmerWidth?: number;
}

export function AnimatedShinyText({
  children,
  className = '',
  shimmerWidth = 100,
}: AnimatedShinyTextProps) {
  return (
    <span
      style={
        {
          '--shimmer-width': `${shimmerWidth}px`,
        } as CSSProperties
      }
      className={`shiny-text-effect inline-flex items-center bg-gradient-to-r from-slate-600 via-slate-900 to-slate-600 dark:from-slate-400 dark:via-white dark:to-slate-400 bg-clip-text text-transparent ${className}`}
    >
      {children}
    </span>
  );
}
