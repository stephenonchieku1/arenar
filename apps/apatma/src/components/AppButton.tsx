'use client';

import React from 'react';

export interface AppButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'outline' | 'solid' | 'ghost' | 'dark';
  size?: 'xs' | 'sm' | 'md';
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
}

/**
 * Reusable class generator matching short toolbar button design:
 * - Rounded-xl corners
 * - Outline variant: 1.5px border in #586c87, text #586c87
 * - Dark variant: bg-slate-900 dark:bg-slate-800 text-white (keeps dark background)
 * - Font bold, uppercase, tracking-wider
 * - Smooth hover & active (scale-95)
 */
export const getAppButtonClassName = ({
  variant = 'outline',
  size = 'sm',
  className = '',
}: {
  variant?: 'outline' | 'solid' | 'ghost' | 'dark';
  size?: 'xs' | 'sm' | 'md';
  className?: string;
} = {}): string => {
  const sizeClasses = {
    xs: 'px-2.5 py-1 text-[11px] gap-1.5',
    sm: 'px-4 py-2 text-xs gap-2',
    md: 'px-5 py-2.5 text-sm gap-2.5',
  }[size];

  const variantClasses = {
    outline:
      'bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 border-[1.5px] border-[#586c87] dark:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs',
    dark:
      'bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white border-[1.5px] border-slate-900 dark:border-slate-700 shadow-2xs',
    solid:
      'bg-[#586c87] hover:bg-[#47576e] active:bg-[#3b4759] text-white border-[1.5px] border-[#586c87] shadow-xs',
    ghost:
      'text-[#586c87] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border-[1.5px] border-transparent',
  }[variant];

  return `inline-flex items-center justify-center rounded-xl font-bold uppercase tracking-wider cursor-pointer transition-all active:scale-95 disabled:opacity-50 whitespace-nowrap ${sizeClasses} ${variantClasses} ${className}`;
};

/**
 * Reusable AppButton component matching the Export Button style
 */
export const AppButton: React.FC<AppButtonProps> = ({
  children,
  variant = 'outline',
  size = 'sm',
  icon,
  iconPosition = 'left',
  className = '',
  suppressHydrationWarning = true,
  ...props
}) => {
  return (
    <button
      type="button"
      className={getAppButtonClassName({ variant, size, className })}
      suppressHydrationWarning={suppressHydrationWarning}
      {...props}
    >
      {icon && iconPosition === 'left' && <span className="shrink-0">{icon}</span>}
      {children && <span suppressHydrationWarning={suppressHydrationWarning}>{children}</span>}
      {icon && iconPosition === 'right' && <span className="shrink-0">{icon}</span>}
    </button>
  );
};
