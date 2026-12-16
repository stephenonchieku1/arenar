'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, ChevronDown } from 'lucide-react';
import { useActiveProperty } from '../lib/useActiveProperty';

interface PropertyHeaderBadgeProps {
  customName?: string;
  className?: string;
  showSwitchHint?: boolean;
}

export const PropertyHeaderBadge: React.FC<PropertyHeaderBadgeProps> = ({
  customName,
  className = '',
  showSwitchHint = false,
}) => {
  const { activePropertyName } = useActiveProperty();
  const displayName = (customName || activePropertyName || 'My Property').trim();

  return (
    <Link
      href="/properties"
      suppressHydrationWarning
      className={`group inline-flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 hover:border-slate-300 dark:hover:border-slate-600 transition-all text-xs font-black uppercase tracking-tight shadow-2xs shrink min-w-0 max-w-[120px] xs:max-w-[145px] sm:max-w-[170px] md:max-w-[190px] lg:max-w-[260px] active:scale-95 ${className}`}
      title={`Active Property: ${displayName} (Click to switch property)`}
    >
      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 shadow-xs animate-pulse" />
      <Building2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 group-hover:text-slate-900 dark:group-hover:text-white transition-colors" />
      <span suppressHydrationWarning className="truncate min-w-0">{displayName}</span>
      {showSwitchHint && (
        <ChevronDown className="w-3 h-3 text-slate-400 shrink-0 hidden sm:inline-block group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors" />
      )}
    </Link>
  );
};
