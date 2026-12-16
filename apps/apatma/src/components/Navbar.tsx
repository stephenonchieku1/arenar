'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, Plus, RefreshCw, Send, Sun, Moon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useActiveProperty } from '../lib/useActiveProperty';
import { AppButton } from './AppButton';

export interface NavbarProps {
  propertyName?: string;
  pageTitle?: string;
  pageIcon?: React.ComponentType<{ className?: string }>;
  badge?: React.ReactNode;
  onAddNew?: () => void;
  addNewLabel?: string;
  onRefresh?: () => void;
  loading?: boolean;
  onGenerateMonthlyBills?: () => void;
  showThemeToggle?: boolean;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  propertyName,
  pageTitle,
  pageIcon: PageIcon,
  badge,
  onAddNew,
  addNewLabel = 'Add New',
  onRefresh,
  loading,
  onGenerateMonthlyBills,
  showThemeToggle = true,
  actions,
  children,
  className = '',
}) => {
  const { activePropertyName } = useActiveProperty();
  const displayName = (propertyName || activePropertyName || 'My Property').trim();
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className={`sticky top-3 md:top-4 z-30 mx-3 sm:mx-6 lg:mx-8 mb-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800/80 shadow-md shadow-slate-200/30 dark:shadow-none font-sans transition-all ${className}`}>
      <div className="w-full px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2.5 sm:gap-3 min-w-0 overflow-hidden">
        {/* Dynamic Current Property Header with Switcher Link */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 overflow-hidden">
          <Link
            href="/properties"
            prefetch={true}
            suppressHydrationWarning
            className="group flex items-center gap-2 sm:gap-3 min-w-0 overflow-hidden shrink-0"
            title={`Active Property: ${displayName} (Click to switch property)`}
          >
            {/* Sidebar-matching squircle brand icon */}
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-slate-900 to-slate-800 dark:from-slate-800 dark:to-slate-700 text-white flex items-center justify-center shadow-md shadow-slate-900/20 shrink-0 group-hover:scale-105 transition-transform">
              <Building2 className="w-4 h-4 text-white" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1
                  suppressHydrationWarning
                  className="text-xs sm:text-sm md:text-base font-black text-slate-900 dark:text-white uppercase tracking-tight leading-none truncate max-w-[140px] xs:max-w-[200px] sm:max-w-[280px] md:max-w-[360px]"
                >
                  {displayName}
                </h1>
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 shadow-xs animate-pulse hidden sm:inline-block" />
              </div>
            </div>
          </Link>

          {/* Optional Page Title or Badge */}
          {pageTitle && (
            <>
              <div className="hidden sm:block h-5 w-[1px] bg-slate-200/80 dark:bg-slate-800/80 shrink-0" />
              <div className="hidden md:flex items-center gap-1.5 min-w-0 text-slate-500 dark:text-slate-400 font-bold text-xs uppercase tracking-wider truncate">
                {PageIcon && <PageIcon className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />}
                <span className="truncate">{pageTitle}</span>
              </div>
            </>
          )}

          {badge}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {actions || children}

          {onGenerateMonthlyBills && (
            <AppButton
              onClick={onGenerateMonthlyBills}
              icon={<Send className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />}
            >
              <span className="hidden sm:inline">Monthly Bills</span>
              <span className="sm:hidden">Bills</span>
            </AppButton>
          )}

          {onAddNew && (
            <AppButton
              variant="dark"
              onClick={onAddNew}
              icon={<Plus className="w-3.5 h-3.5 text-white" />}
            >
              <span className="hidden sm:inline">{addNewLabel}</span>
              <span className="sm:hidden">{addNewLabel === 'Add New' ? 'Add' : addNewLabel}</span>
            </AppButton>
          )}

          {/* Theme Toggle Button */}
          {showThemeToggle && (
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 sm:p-2.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-[#586c87] dark:text-slate-200 shadow-2xs transition-all cursor-pointer flex items-center justify-center active:scale-95 shrink-0"
              title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#586c87] dark:text-slate-200" />
              )}
            </button>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="p-2 sm:p-2.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-[#586c87] dark:text-slate-200 shadow-2xs transition-all cursor-pointer flex items-center justify-center disabled:opacity-50 active:scale-95 shrink-0"
              title="Refresh"
            >
              <RefreshCw
                className={`w-4 h-4 text-[#586c87] dark:text-slate-200 ${
                  loading ? 'animate-spin' : ''
                }`}
              />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
