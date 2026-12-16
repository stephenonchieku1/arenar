'use client';

import React, { useState, useRef, useEffect, useId } from 'react';
import {
  Download,
  Share2,
  FileSpreadsheet,
  FileText,
  Printer,
  ChevronDown,
  Copy,
  Check,
  MessageSquare,
  Mail,
  ExternalLink,
  X,
  Sparkles,
  BarChart3,
  Folder,
} from 'lucide-react';
import {
  ExportReportOptions,
  exportToCSV,
  exportToWord,
  exportToPDF,
  generateShareSummary,
  shareReport,
  downloadBlob,
} from '../lib/exportService';

export interface ExportShareMenuProps<T = any> {
  options: ExportReportOptions<T>;
  label?: string;
  buttonText?: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'icon';
  size?: 'xs' | 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
  disabled?: boolean;
}

export function ExportShareMenu<T = any>({
  options,
  label,
  buttonText,
  variant = 'outline',
  size = 'sm',
  align = 'right',
  className = '',
  disabled = false,
}: ExportShareMenuProps<T>) {
  const displayLabel = (label || buttonText || 'EXPORT').toUpperCase();
  const [isOpen, setIsOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const modalId = useId();

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (isOpen) setIsOpen(false);
        if (isShareModalOpen) setIsShareModalOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isShareModalOpen]);

  // Trigger handlers
  const handleCSV = async () => {
    setIsOpen(false);
    await exportToCSV(options);
  };

  const handleWord = () => {
    setIsOpen(false);
    exportToWord(options);
  };

  const handlePDF = async () => {
    setIsOpen(false);
    await exportToPDF(options);
  };

  const handleExportCharts = async () => {
    setIsOpen(false);
    if (options.getChartExport) {
      try {
        const res = await options.getChartExport();
        if (res && res.blob) {
          downloadBlob(res.blob, res.filename);
        }
      } catch (err) {
        console.warn('Manual chart export failed:', err);
      }
    }
  };

  const handleShareClick = async () => {
    setIsOpen(false);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(summaryText);
        setCopiedText(true);
        setTimeout(() => setCopiedText(false), 2500);
      } catch (err) {
        console.warn('Clipboard write error:', err);
      }
    }
    setIsShareModalOpen(true);
  };

  const summaryText = generateShareSummary(options);

  // Safe concise WhatsApp text that fits URL specifications with zero errors
  const shortWhatsAppText = React.useMemo(() => {
    const summaryCards = options.summaryCards || (options as any).summaryMetrics || [];
    const lines = [
      `*${options.title.toUpperCase()}*`,
      options.propertyName ? `Property: ${options.propertyName}` : '',
      options.subtitle ? `Period: ${options.subtitle}` : '',
      `Total Records: ${options.data.length}`,
      ...summaryCards.map((c: any) => `• ${c.label}: ${c.value}`),
      typeof window !== 'undefined' ? `Portal: ${window.location.href}` : '',
    ].filter(Boolean);
    return lines.join('\n');
  }, [options]);

  const handleCopySummary = () => {
    navigator.clipboard.writeText(summaryText);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2500);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  // WhatsApp share link (using safe compact text)
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shortWhatsAppText)}`;

  // Email share link
  const emailUrl = `mailto:?subject=${encodeURIComponent(
    `${options.propertyName ? `${options.propertyName} - ` : ''}${options.title}`
  )}&body=${encodeURIComponent(summaryText)}`;

  // Size classes
  const sizeClasses = {
    xs: 'px-2 sm:px-2.5 py-1 text-[11px] gap-1.5',
    sm: 'px-2.5 sm:px-4 py-2 text-xs gap-1.5 sm:gap-2',
    md: 'px-3 sm:px-5 py-2.5 text-sm gap-2 sm:gap-2.5',
  }[size];

  // Variant classes
  const variantClasses = {
    primary:
      'bg-sky-600 hover:bg-sky-500 text-white font-bold uppercase tracking-wider shadow-xs border border-sky-600',
    secondary:
      'bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 font-bold uppercase tracking-wider border border-slate-900 dark:border-slate-100 shadow-xs',
    outline:
      'bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-300 border-[1.5px] border-[#586c87] dark:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/80 font-bold uppercase tracking-wider shadow-2xs',
    ghost:
      'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold uppercase tracking-wider',
    icon:
      'p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800',
  }[variant];

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      {/* Trigger Button */}
      {variant === 'icon' ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          disabled={disabled || options.data.length === 0}
          suppressHydrationWarning
          className={`${variantClasses} ${className} cursor-pointer transition-all disabled:opacity-50`}
          title={displayLabel}
          aria-expanded={isOpen}
        >
          <Share2 className="w-4 h-4" />
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          disabled={disabled || options.data.length === 0}
          suppressHydrationWarning
          className={`inline-flex items-center justify-center rounded-xl cursor-pointer transition-all disabled:opacity-50 ${sizeClasses} ${variantClasses} ${className}`}
          aria-expanded={isOpen}
          title="Export as CSV, Word, or PDF, or Share"
        >
          <span className="hidden lg:inline font-bold tracking-wider">{displayLabel}</span>
          <Folder className="w-4 h-4 fill-[#586c87] text-[#586c87] dark:fill-slate-300 dark:text-slate-300 shrink-0" />
        </button>
      )}

      {/* Popover Dropdown Menu */}
      {isOpen && (
        <div
          className={`absolute z-50 mt-1.5 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-1.5 animate-in fade-in zoom-in-95 duration-100 ${
            align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
          }`}
        >
          <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
              Export & Share Options
            </span>
            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate block">
              {options.data.length} records ready
            </span>
          </div>

          <div className="py-1 space-y-0.5">
            {/* 1. PDF Direct Download */}
            <button
              type="button"
              onClick={handlePDF}
              className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer group"
            >
              <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                <Printer className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                  <span>Download as PDF</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 font-bold">
                    .PDF
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">
                  {options.getChartExport ? 'Directly download PDF report with charts' : 'Directly download PDF file'}
                </div>
              </div>
            </button>

            {/* 2. CSV / Excel Direct Download */}
            <button
              type="button"
              onClick={handleCSV}
              className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer group"
            >
              <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                <FileSpreadsheet className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                  <span>{options.getChartExport ? 'Download as CSV (+ Charts)' : 'Download as CSV / Excel'}</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-bold">
                    {options.getChartExport ? '.CSV + .PNG' : '.CSV'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">
                  {options.getChartExport
                    ? 'Downloads CSV spreadsheet and visual chart (.PNG)'
                    : 'Directly download Excel spreadsheet'}
                </div>
              </div>
            </button>

            {/* 2b. Standalone Charts Image Download */}
            {options.getChartExport && (
              <button
                type="button"
                onClick={handleExportCharts}
                className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-900/60 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                  <BarChart3 className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                    <span>Download Charts Only</span>
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 font-bold">
                      .PNG
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400">High-resolution executive visual graphic</div>
                </div>
              </button>
            )}

            {/* 3. Word Document Direct Download */}
            <button
              type="button"
              onClick={handleWord}
              className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer group"
            >
              <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-900/60 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                <FileText className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                  <span>Download as Word</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 font-bold">
                    .DOC / .DOCX
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">Directly download Word document</div>
              </div>
            </button>
          </div>

          <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800">
            {/* 4. Share Link & Message */}
            <button
              type="button"
              onClick={handleShareClick}
              className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer group"
            >
              <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900/60 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                <Share2 className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                  <span>Share & Copy Summary</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold">
                    SHARE
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">Copy text or share via WhatsApp</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* INTERACTIVE SHARE MODAL */}
      {isShareModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsShareModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={modalId}
        >
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center shrink-0">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 id={modalId} className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">
                    Share {options.title}
                  </h3>
                  <span className="text-[10px] font-medium text-slate-400">
                    {options.propertyName ? `${options.propertyName} • ` : ''}
                    {options.data.length} Records
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              {/* Quick Share Buttons */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Quick Share Channels
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={emailUrl}
                    className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Email Report</span>
                  </a>
                </div>
              </div>

              {/* Pre-formatted Summary Text */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Executive Summary Text
                  </label>
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {copiedText ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span className="text-emerald-600 dark:text-emerald-400">Copied to Clipboard!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Text</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-44 overflow-y-auto leading-relaxed select-all">
                  {summaryText}
                </div>
              </div>

              {/* Instant File Download Buttons */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Instant Direct File Downloads
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      exportToPDF(options);
                    }}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-bold hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      exportToCSV(options);
                    }}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      exportToWord(options);
                    }}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 font-bold hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Word</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <ExternalLink className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Link Copied!' : 'Copy Portal Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
