'use client';

import React from 'react';

export interface SearchInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  wrapperClassName?: string;
}

/**
 * Reusable Search Input
 * Exactly as requested: clean rounded border, no internal icon, with "Search" placeholder
 */
export const SearchInput: React.FC<SearchInputProps> = ({
  placeholder = 'Search',
  className = '',
  wrapperClassName = '',
  ...props
}) => {
  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        type="text"
        placeholder={placeholder}
        className={`w-full px-4 py-2 sm:py-2.5 text-sm rounded-xl border border-[#cad1d7] hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder:text-[#525f7f] dark:placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all shadow-2xs ${className}`}
        {...props}
      />
    </div>
  );
};

