'use client';

import React from 'react';

interface ShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
  shimmerSize?: string;
  shimmerDuration?: string;
  borderRadius?: string;
  background?: string;
  children: React.ReactNode;
}

export function ShimmerButton({
  shimmerColor = 'rgba(255, 255, 255, 0.25)',
  shimmerSize = '0.1em',
  shimmerDuration = '2.5s',
  borderRadius = '0.75rem',
  background,
  className = '',
  children,
  disabled,
  ...props
}: ShimmerButtonProps) {
  return (
    <button
      disabled={disabled}
      style={
        {
          borderRadius,
          '--shimmer-duration': shimmerDuration,
        } as React.CSSProperties
      }
      className={`group relative overflow-hidden inline-flex items-center justify-center font-bold transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${className}`}
      {...props}
    >
      {/* Container shine element */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <span
          className="shimmer-sweep-layer absolute inset-0 -translate-x-full [background:linear-gradient(90deg,transparent_0%,rgba(255,255,255,0.22)_50%,transparent_100%)] dark:[background:linear-gradient(90deg,transparent_0%,rgba(0,0,0,0.15)_50%,transparent_100%)]"
        />
      </span>

      {/* Button Content */}
      <span className="relative z-10 flex items-center justify-center gap-2">
        {children}
      </span>
    </button>
  );
}
