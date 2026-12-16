'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, Calendar } from 'lucide-react';

interface MonthYearPickerProps {
  value: string; // Format: "YYYY-MM" (e.g., "2026-09")
  onChange: (newValue: string) => void;
  className?: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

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

export const MonthYearPicker: React.FC<MonthYearPickerProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Parse current selected year and month (1-indexed)
  const [selectedYear, selectedMonth] = useMemo(() => {
    const parts = (value || '').split('-');
    const y = parseInt(parts[0], 10) || new Date().getFullYear();
    const m = parseInt(parts[1], 10) || new Date().getMonth() + 1;
    return [y, m];
  }, [value]);

  const [viewYear, setViewYear] = useState<number>(selectedYear);
  const [isYearMode, setIsYearMode] = useState<boolean>(false);

  // Sync viewYear when selected value changes
  useEffect(() => {
    setViewYear(selectedYear);
  }, [selectedYear]);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsYearMode(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    let newMonth = selectedMonth - 1;
    let newYear = selectedYear;
    if (newMonth < 1) {
      newMonth = 12;
      newYear -= 1;
    }
    onChange(`${newYear}-${String(newMonth).padStart(2, '0')}`);
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    let newMonth = selectedMonth + 1;
    let newYear = selectedYear;
    if (newMonth > 12) {
      newMonth = 1;
      newYear += 1;
    }
    onChange(`${newYear}-${String(newMonth).padStart(2, '0')}`);
  };

  const handleSelectMonth = (monthIndex: number) => {
    const formattedMonth = String(monthIndex + 1).padStart(2, '0');
    onChange(`${viewYear}-${formattedMonth}`);
    setIsOpen(false);
    setIsYearMode(false);
  };

  const handleSelectYear = (year: number) => {
    setViewYear(year);
    setIsYearMode(false);
  };

  // Generate 12-year window for year mode (e.g. viewYear - 5 to viewYear + 6)
  const startYear = Math.floor(viewYear / 10) * 10 - 1;
  const yearList = Array.from({ length: 12 }, (_, i) => startYear + i);

  const displayMonthName = MONTH_NAMES[selectedMonth - 1] || 'September';

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      {/* Outer Segmented Controller (Exact Invoice Design) */}
      <div
        className={`inline-flex items-center rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 shadow-2xs overflow-hidden transition-all ${
          isOpen ? 'ring-2 ring-sky-500/20' : ''
        }`}
      >
        {/* Step Backward Button */}
        <button
          type="button"
          onClick={handlePrevMonth}
          className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#586c87] dark:text-slate-300 border-r border-[#586c87]/30 dark:border-slate-700 transition-colors cursor-pointer active:scale-95"
          title="Previous Month"
          aria-label="Previous Month"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {/* Center Trigger: Month & Year with Calendar Icon & Dropdown Chevron */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#586c87] dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer active:scale-95"
          aria-expanded={isOpen}
          aria-label="Select Month and Year"
          title="Click to jump to another month or year"
        >
          <Calendar className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
          <span>
            {displayMonthName} {selectedYear}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {/* Step Forward Button */}
        <button
          type="button"
          onClick={handleNextMonth}
          className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#586c87] dark:text-slate-300 border-l border-[#586c87]/30 dark:border-slate-700 transition-colors cursor-pointer active:scale-95"
          title="Next Month"
          aria-label="Next Month"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* DROPDOWN POPOVER */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-2 z-50 w-72 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-800 shadow-2xl p-4 space-y-3 animate-fade-in text-slate-900 dark:text-white">
          {/* HEADER NAV: YEAR & PREV/NEXT */}
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3">
            <button
              type="button"
              onClick={() => setViewYear((prev) => prev - 1)}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Previous Year"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsYearMode((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg text-xs font-black text-slate-900 dark:text-white hover:bg-sky-50 dark:hover:bg-sky-950/40 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
              title="Click to toggle year selector"
            >
              <span>{viewYear}</span>
            </button>

            <button
              type="button"
              onClick={() => setViewYear((prev) => prev + 1)}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Next Year"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* BODY: MONTHS GRID OR YEARS GRID */}
          {isYearMode ? (
            /* YEARS GRID (12 Years) */
            <div className="grid grid-cols-3 gap-2">
              {yearList.map((y) => {
                const isSelected = y === selectedYear;
                const isCurrentView = y === viewYear;
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => handleSelectYear(y)}
                    className={`py-2 px-1 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                        : isCurrentView
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-[#586c87] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {y}
                  </button>
                );
              })}
            </div>
          ) : (
            /* MONTHS GRID (12 Months) */
            <div className="grid grid-cols-3 gap-2">
              {SHORT_MONTHS.map((mShort, idx) => {
                const monthNum = idx + 1;
                const isSelected = viewYear === selectedYear && monthNum === selectedMonth;
                const isCurrentMonthNow =
                  viewYear === new Date().getFullYear() && monthNum === new Date().getMonth() + 1;

                return (
                  <button
                    key={mShort}
                    type="button"
                    onClick={() => handleSelectMonth(idx)}
                    className={`py-2.5 px-2 text-xs font-bold rounded-xl transition-all relative cursor-pointer uppercase tracking-wider ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                        : 'text-[#586c87] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {mShort}
                    {isCurrentMonthNow && !isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 absolute top-1.5 right-1.5" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
