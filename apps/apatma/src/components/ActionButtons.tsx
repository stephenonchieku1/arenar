'use client';

import React from 'react';
import { SquarePen, Trash2 } from 'lucide-react';

export interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Reusable Edit Action Button matching the Creative Tim / Argon design
 */
export const EditActionButton: React.FC<ActionButtonProps> = ({
  label = 'Edit',
  size = 'md',
  className = '',
  ...props
}) => {
  const sizeClasses =
    size === 'sm'
      ? 'px-3 py-1 text-xs gap-1.5 rounded-lg'
      : size === 'lg'
      ? 'px-5 py-2 text-sm gap-2 rounded-xl'
      : 'px-3.5 py-1.5 text-xs gap-1.5 rounded-xl';

  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center bg-[#e2e8f0] hover:bg-[#cbd5e1] active:bg-[#94a3b8] dark:bg-slate-700 dark:hover:bg-slate-600 text-[#334155] dark:text-slate-100 font-semibold shadow-xs hover:shadow transition-all cursor-pointer whitespace-nowrap active:scale-95 disabled:opacity-50 ${sizeClasses} ${className}`}
      {...props}
    >
      <SquarePen className={size === 'sm' ? 'w-3.5 h-3.5 text-[#334155] dark:text-slate-200 shrink-0' : 'w-3.5 h-3.5 text-[#334155] dark:text-slate-200 shrink-0'} />
      <span>{label}</span>
    </button>
  );
};

/**
 * Reusable Delete Action Button matching the Creative Tim / Argon design
 */
export const DeleteActionButton: React.FC<ActionButtonProps> = ({
  label = 'Delete',
  size = 'md',
  className = '',
  ...props
}) => {
  const sizeClasses =
    size === 'sm'
      ? 'px-3 py-1 text-xs gap-1.5 rounded-lg'
      : size === 'lg'
      ? 'px-5 py-2 text-sm gap-2 rounded-xl'
      : 'px-3.5 py-1.5 text-xs gap-1.5 rounded-xl';

  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center bg-[#dc2626] hover:bg-[#b91c1c] active:bg-[#991b1b] text-white font-semibold shadow-xs hover:shadow transition-all cursor-pointer whitespace-nowrap active:scale-95 disabled:opacity-50 ${sizeClasses} ${className}`}
      {...props}
    >
      <Trash2 className={size === 'sm' ? 'w-3.5 h-3.5 text-white shrink-0' : 'w-3.5 h-3.5 text-white shrink-0'} />
      <span>{label}</span>
    </button>
  );
};

