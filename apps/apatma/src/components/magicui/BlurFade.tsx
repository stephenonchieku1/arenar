'use client';

import React, { ReactNode } from 'react';

interface BlurFadeProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  yOffset?: number;
}

export function BlurFade({
  children,
  className = '',
  delay = 0,
  duration = 0.3,
  yOffset = 8,
}: BlurFadeProps) {
  return (
    <div
      style={
        {
          '--blur-fade-delay': `${delay}s`,
          '--blur-fade-duration': `${duration}s`,
          '--blur-fade-offset': `${yOffset}px`,
        } as React.CSSProperties
      }
      className={`blur-fade-anim ${className}`}
    >
      {children}
    </div>
  );
}
