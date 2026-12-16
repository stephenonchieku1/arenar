'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, Check, Calendar } from 'lucide-react';

export interface YearSelectorProps {
  year: number;
  onChange: (year: number) => void;
  minYear?: number;
  maxYear?: number;
  className?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
}

export function YearSelector({
  year,
  onChange,
  minYear,
  maxYear,
  className = '',
  size = 'md',
  align = 'right',
}: YearSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentCalendarYear = new Date().getFullYear();
  const effectiveMin = minYear ?? currentCalendarYear - 4;
  const effectiveMax = maxYear ?? currentCalendarYear + 3;

  // Generate list of selectable years
  const selectableYears = React.useMemo(() => {
    const list: number[] = [];
    for (let y = effectiveMin; y <= effectiveMax; y++) {
      list.push(y);
    }
    return list;
  }, [effectiveMin, effectiveMax]);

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
    if (year > effectiveMin) {
      onChange(year - 1);
    }
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (year < effectiveMax) {
      onChange(year + 1);
    }
  };

  const handleSelectYear = (y: number) => {
    onChange(y);
    setIsOpen(false);
  };

  const isSmall = size === 'sm';

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      {/* Outer Segmented Controller (Exact Invoice Design) */}
      <div
        className={`inline-flex items-center rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 shadow-2xs overflow-hidden transition-all ${
          isOpen ? 'ring-2 ring-sky-500/20' : ''
        }`}
      >
        {/* Step Backward Button */}
        <button
          type="button"
          onClick={handlePrev}
          disabled={year <= effectiveMin}
          className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#586c87] dark:text-slate-300 border-r border-[#586c87]/30 dark:border-slate-700 transition-colors cursor-pointer active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
          title={`Previous Year (${year - 1})`}
          aria-label="Previous Year"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {/* Center Trigger: Year with Calendar Icon & Dropdown Chevron */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#586c87] dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer active:scale-95"
          aria-expanded={isOpen}
          aria-label="Select Year"
          title="Click to jump to another year"
        >
          <Calendar className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
          <span>{year}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {/* Step Forward Button */}
        <button
          type="button"
          onClick={handleNext}
          disabled={year >= effectiveMax}
          className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#586c87] dark:text-slate-300 border-l border-[#586c87]/30 dark:border-slate-700 transition-colors cursor-pointer active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
          title={`Next Year (${year + 1})`}
          aria-label="Next Year"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Modern Popover Grid for Fast Year Jumps */}
      {isOpen && (
        <div
          className={`absolute top-full mt-2 w-56 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {/* Header Row */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Select Year
            </span>
            {year !== currentCalendarYear && (
              <button
                type="button"
                onClick={() => handleSelectYear(currentCalendarYear)}
                className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                Current ({currentCalendarYear})
              </button>
            )}
          </div>

          {/* 3-Column Year Grid */}
          <div className="grid grid-cols-3 gap-1.5">
            {selectableYears.map((y) => {
              const isSelected = y === year;
              const isCurrent = y === currentCalendarYear;

              return (
                <button
                  key={y}
                  type="button"
                  onClick={() => handleSelectYear(y)}
                  className={`relative py-1.5 px-2 rounded-xl text-xs font-bold tabular-nums transition-all cursor-pointer flex flex-col items-center justify-center ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                      : 'text-[#586c87] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{y}</span>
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
