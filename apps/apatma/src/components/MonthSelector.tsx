'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, Calendar } from 'lucide-react';
import { MONTH_NAMES } from '../lib/ledgerService';

export interface MonthSelectorProps {
  monthIndex: number; // 0 to 11
  onChange: (monthIndex: number) => void;
  className?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  showSteppers?: boolean;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function MonthSelector({
  monthIndex,
  onChange,
  className = '',
  size = 'md',
  align = 'right',
  showSteppers = true,
}: MonthSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentCalendarMonth = new Date().getMonth();
  const currentMonthName = MONTH_NAMES[monthIndex] || 'Month';

  // Click outside and escape key handling
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (monthIndex === 0) {
      onChange(11);
    } else {
      onChange(monthIndex - 1);
    }
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (monthIndex === 11) {
      onChange(0);
    } else {
      onChange(monthIndex + 1);
    }
  };

  const handleSelectMonth = (idx: number) => {
    onChange(idx);
    setIsOpen(false);
  };

  const isSmall = size === 'sm';

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      {/* Outer Segmented Controller / Button Container (Exact Invoice Design) */}
      <div
        className={`inline-flex items-center rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 shadow-2xs overflow-hidden transition-all ${
          isOpen ? 'ring-2 ring-sky-500/20' : ''
        }`}
      >
        {/* Step Backward Button */}
        {showSteppers && (
          <button
            type="button"
            onClick={handlePrev}
            className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#586c87] dark:text-slate-300 border-r border-[#586c87]/30 dark:border-slate-700 transition-colors cursor-pointer active:scale-95"
            title={`Previous Month (${MONTH_NAMES[monthIndex === 0 ? 11 : monthIndex - 1]})`}
            aria-label="Previous Month"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Center Trigger: Month Button with Calendar Icon & Dropdown Chevron */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#586c87] dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer active:scale-95"
          aria-expanded={isOpen}
          aria-label="Select Month"
          title="Click to choose a month"
        >
          <Calendar className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
          <span>{currentMonthName}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {/* Step Forward Button */}
        {showSteppers && (
          <button
            type="button"
            onClick={handleNext}
            className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#586c87] dark:text-slate-300 border-l border-[#586c87]/30 dark:border-slate-700 transition-colors cursor-pointer active:scale-95"
            title={`Next Month (${MONTH_NAMES[monthIndex === 11 ? 0 : monthIndex + 1]})`}
            aria-label="Next Month"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Popover Dropdown for Fast Month Selection */}
      {isOpen && (
        <div
          className={`absolute top-full mt-2 w-64 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {/* Header Row */}
          <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Select Month
            </span>
            {monthIndex !== currentCalendarMonth && (
              <button
                type="button"
                onClick={() => handleSelectMonth(currentCalendarMonth)}
                className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                Current ({SHORT_MONTHS[currentCalendarMonth]})
              </button>
            )}
          </div>

          {/* 3-Column Month Grid (12 Months) */}
          <div className="grid grid-cols-3 gap-1.5">
            {MONTH_NAMES.map((name, idx) => {
              const isSelected = idx === monthIndex;
              const isCurrent = idx === currentCalendarMonth;
              const shortName = SHORT_MONTHS[idx];

              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => handleSelectMonth(idx)}
                  className={`relative py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex flex-col items-center justify-center uppercase tracking-wider ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                      : 'text-[#586c87] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title={name}
                >
                  <span>{shortName}</span>
                  {isCurrent && !isSelected && (
                    <span className="w-1 h-1 rounded-full bg-sky-500 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
