'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react';
import { cn } from '@/helpers/classname-helper';
import {
  Printer,
  Download,
  Copy,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatCurrency } from '@/lib/formatters';
import type { TenantPortalReceipt } from '@/lib/invoiceLinkService';
import { downloadReceiptPdf } from '@/lib/receiptPdf';

export type ReceiptPrinterStage = 'processing' | 'printing' | 'complete';
export type ReceiptFeedMotion = 'smooth' | 'stepped';

export type ReceiptPrinterRootProps = Omit<
  ComponentPropsWithoutRef<'section'>,
  'children'
> & {
  /** Disables all stage transitions when false. */
  animate?: boolean;
  children: ReactNode;
  /** Controls whether the paper feeds continuously or one line at a time. */
  feedMotion?: ReceiptFeedMotion;
  /** Current state of the printer. */
  stage: ReceiptPrinterStage;
};

export type ReceiptPrinterMachineProps = ComponentPropsWithoutRef<'div'>;
export type ReceiptPrinterHeaderProps = ComponentPropsWithoutRef<'div'>;
export type ReceiptPrinterScreenProps = ComponentPropsWithoutRef<'div'>;
export type ReceiptPrinterOutputProps = ComponentPropsWithoutRef<'div'>;
export type ReceiptPrinterPaperProps = ComponentPropsWithoutRef<'article'>;

export type ReceiptPrinterStatusProps = Omit<
  ComponentPropsWithoutRef<'div'>,
  'children'
> & {
  children?: ReactNode;
};

type ReceiptPrinterContextValue = {
  animate: boolean;
  feedMotion: ReceiptFeedMotion;
  shouldMove: boolean;
  stage: ReceiptPrinterStage;
};

const ReceiptPrinterContext = createContext<ReceiptPrinterContextValue | null>(null);

// Sawtooth tear perforation points for authentic thermal receipt paper
const receiptToothCount = 36;
const receiptToothDepth = 5;
const receiptToothPoints = Array.from(
  { length: receiptToothCount * 2 },
  (_, index) => {
    const x = 100 - ((index + 1) * 100) / (receiptToothCount * 2);
    const y = index % 2 === 0 ? '100%' : `calc(100% - ${receiptToothDepth}px)`;
    return `${x}% ${y}`;
  }
).join(', ');
export const receiptClipPath = `polygon(0 0, 100% 0, 100% calc(100% - ${receiptToothDepth}px), ${receiptToothPoints})`;

const statusLabels: Record<ReceiptPrinterStage, ReactNode> = {
  processing: 'Preparing receipt details...',
  printing: 'Printing thermal receipt...',
  complete: 'Official receipt ready',
};

export function useReceiptPrinter(component: string) {
  const context = useContext(ReceiptPrinterContext);
  if (!context) {
    throw new Error(`${component} must be used inside ReceiptPrinter.Root.`);
  }
  return context;
}

export function ReceiptPrinterRoot({
  'aria-label': ariaLabel = 'Receipt printer',
  animate = true,
  children,
  className,
  feedMotion = 'stepped',
  stage,
  ...props
}: ReceiptPrinterRootProps) {
  const context = {
    animate,
    feedMotion,
    shouldMove: animate,
    stage,
  };

  return (
    <ReceiptPrinterContext.Provider value={context}>
      <section
        aria-label={ariaLabel}
        className={cn(
          'relative isolate flex w-full max-w-md flex-col items-center mx-auto',
          className
        )}
        data-stage={stage}
        {...props}
      >
        {children}
      </section>
    </ReceiptPrinterContext.Provider>
  );
}

export function ReceiptPrinterMachine({
  children,
  className,
  ...props
}: ReceiptPrinterMachineProps) {
  return (
    <div
      className={cn(
        'relative isolate w-full overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-3 pb-8 text-slate-900 shadow-xl',
        'shadow-[0_20px_40px_-15px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,1),inset_0_-1px_0_rgba(0,0,0,0.04)]',
        className
      )}
      {...props}
    >
      {/* Front texture sheen */}
      <div className="pointer-events-none absolute inset-0 z-0 rounded-[inherit] bg-gradient-to-b from-slate-50/60 via-transparent to-slate-100/50" />

      {children}

      {/* Printer Paper Output Feed Slit */}
      <div
        aria-hidden="true"
        className="absolute inset-x-7 bottom-2 z-40 h-2.5 rounded-full border border-slate-300 bg-slate-200 shadow-[inset_0_1px_3px_rgba(0,0,0,0.15)]"
      >
        <div className="mx-auto h-0.5 w-16 rounded-full bg-slate-400 mt-1" />
      </div>
    </div>
  );
}

export function ReceiptPrinterHeader({
  children,
  className,
  ...props
}: ReceiptPrinterHeaderProps) {
  return (
    <div
      className={cn(
        'relative z-10 flex h-10 items-center justify-between px-2 mb-2',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function ReceiptPrinterScreen({
  children,
  className,
  ...props
}: ReceiptPrinterScreenProps) {
  return (
    <div
      className={cn(
        'relative z-10 isolate overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-4 text-slate-800 shadow-[inset_0_1px_3px_rgba(0,0,0,0.03)]',
        className
      )}
      {...props}
    >
      <div className="relative z-10">{children}</div>
    </div>
  );
}

function StatusIndicator({
  stage,
}: {
  stage: ReceiptPrinterStage;
}) {
  const isComplete = stage === 'complete';

  if (isComplete) {
    return (
      <span className="relative grid size-5 shrink-0 place-items-center text-emerald-600">
        <CheckCircle2 className="w-4 h-4 animate-scale-in" />
      </span>
    );
  }

  return (
    <span className="relative grid size-5 shrink-0 place-items-center text-sky-600">
      <Loader2 className="w-4 h-4 animate-spin" />
    </span>
  );
}

export function ReceiptPrinterStatus({
  children,
  className,
  ...props
}: ReceiptPrinterStatusProps) {
  const { stage } = useReceiptPrinter('ReceiptPrinter.Status');

  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)} {...props}>
      <StatusIndicator stage={stage} />
      <div aria-live="polite" className="grid min-w-0 flex-1 items-center" role="status">
        <div className="truncate font-semibold text-xs tracking-tight text-slate-600">
          {children ?? statusLabels[stage]}
        </div>
      </div>
    </div>
  );
}

export function ReceiptPrinterPaper({
  children,
  className,
  style,
  ...props
}: ReceiptPrinterPaperProps) {
  return (
    <article
      id="printable-receipt-sheet"
      className={cn(
        'relative z-10 min-h-80 bg-white px-5 pt-6 pb-9 font-mono text-slate-900 shadow-xl border border-slate-200/90 rounded-b-sm',
        'before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(#000000_1px,transparent_1px)] before:[background-size:16px_16px] before:opacity-[0.03]',
        className
      )}
      style={{ clipPath: receiptClipPath, ...style }}
      {...props}
    >
      {children}
    </article>
  );
}

export function ReceiptPrinterOutput({
  children,
  className,
  ...props
}: ReceiptPrinterOutputProps) {
  const { animate, feedMotion, stage } = useReceiptPrinter('ReceiptPrinter.Output');
  const isReceiptVisible = stage !== 'processing';

  // Choose appropriate CSS animation class
  let feedClass = '';
  let inlineTransform: string | undefined = undefined;

  if (stage === 'printing') {
    feedClass = feedMotion === 'stepped' ? 'receipt-stepped-feed' : 'receipt-smooth-feed';
  } else if (stage === 'complete') {
    inlineTransform = 'translateY(0%)';
  } else {
    // processing: tucked behind machine slit
    inlineTransform = 'translateY(calc(-100% + 2px))';
  }

  return (
    <div
      className={cn(
        'relative z-50 -mt-3 w-[calc(90%+1rem)] max-w-full overflow-hidden px-4 pb-4',
        className
      )}
      {...props}
    >
      {/* Dark shadow under slit */}
      {isReceiptVisible && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 z-20 h-3 bg-gradient-to-b from-black/60 to-transparent blur-xs"
        />
      )}

      <div
        className={cn(
          'relative isolate will-change-transform',
          feedClass,
          stage === 'complete' && 'receipt-status-transition'
        )}
        style={{
          opacity: isReceiptVisible ? 1 : 0,
          transform: inlineTransform,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export const ReceiptPrinter = {
  Header: ReceiptPrinterHeader,
  Machine: ReceiptPrinterMachine,
  Output: ReceiptPrinterOutput,
  Paper: ReceiptPrinterPaper,
  Root: ReceiptPrinterRoot,
  Screen: ReceiptPrinterScreen,
  Status: ReceiptPrinterStatus,
};

/**
 * High-Level Tactile Receipt Machine Viewer Modal / Component
 * Renders the full animated POS receipt printer experience for a given receipt!
 */
export interface ReceiptViewModalProps {
  receipt: TenantPortalReceipt;
  isOpen: boolean;
  onClose: () => void;
  autoPrint?: boolean;
}

export function ReceiptViewModal({
  receipt,
  isOpen,
  onClose,
  autoPrint = false,
}: ReceiptViewModalProps) {
  const [stage, setStage] = useState<ReceiptPrinterStage>('printing');
  const [copied, setCopied] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const uniqueReceiptNo = useMemo(() => {
    let num = receipt.receiptNumber;
    const cleanU = (receipt.unitNumber || 'U').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const refCode =
      receipt.reference && !receipt.reference.startsWith('REC-')
        ? receipt.reference.trim().toUpperCase()
        : receipt.id
        ? receipt.id.replace(/-/g, '').slice(-5).toUpperCase()
        : '01';

    if (!num || num === 'REC-202610' || num === receipt.reference) {
      return `REC-202610-${cleanU}-${refCode}`;
    }
    if (!num.includes('-' + cleanU)) {
      return `${num}-${cleanU}`;
    }
    return num;
  }, [receipt.receiptNumber, receipt.unitNumber, receipt.reference, receipt.id]);

  useEffect(() => {
    if (isOpen) {
      setStage('printing');
      // After mechanical feed animation finishes (1.75s), transition to 'complete'
      const timer = setTimeout(() => {
        setStage('complete');
      }, 1800);
      return () => clearTimeout(timer);
    }
  }, [isOpen, receipt.id]);

  const displayPropName = useMemo(() => {
    const raw = (receipt.propertyName || '').trim();
    if (!raw || /apatma/i.test(raw) || /^apartment\s*management$/i.test(raw)) {
      return receipt.unitNumber ? `UNIT ${receipt.unitNumber}` : 'PROPERTY RECEIPT';
    }
    return raw.toUpperCase();
  }, [receipt.propertyName, receipt.unitNumber]);

  if (!isOpen) return null;

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = `Receipt-${receipt.reference || uniqueReceiptNo || 'Payment'}`;
    document.body.classList.add('printing-receipt');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('printing-receipt');
      document.title = prevTitle;
    }, 500);
  };

  const handleCopyRef = async () => {
    const text = receipt.reference || uniqueReceiptNo;
    if (!text) return;

    let success = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        success = true;
      }
    } catch {
      // fallback
    }

    if (!success) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        textarea.style.top = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const res = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (res) success = true;
      } catch (fallbackErr) {
        console.error('Fallback copy failed', fallbackErr);
      }
    }

    setCopied(true);
    setToastMessage(`Copied: ${text}`);
    setTimeout(() => setCopied(false), 2500);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleDownload = async () => {
    try {
      setDownloading(true);
      await new Promise((resolve) => setTimeout(resolve, 150));
      downloadReceiptPdf({ ...receipt, receiptNumber: uniqueReceiptNo });
      setToastMessage('Receipt PDF downloaded!');
      setTimeout(() => setToastMessage(null), 3000);
    } catch (err) {
      console.error('Download PDF failed:', err);
      setToastMessage('Could not generate PDF. Please try printing.');
      setTimeout(() => setToastMessage(null), 3500);
    } finally {
      setDownloading(false);
    }
  };

  const handleReplayPrint = () => {
    setStage('processing');
    setTimeout(() => {
      setStage('printing');
      setTimeout(() => setStage('complete'), 1800);
    }, 400);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in print:p-0 print:bg-white print:static"
    >
      <div className="relative w-full max-w-lg my-auto py-5 px-3 sm:px-6 bg-white rounded-3xl border border-slate-200 shadow-2xl max-h-[94vh] overflow-y-auto">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between mb-3 px-1 print:hidden">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              {receipt.propertyName ? `${receipt.propertyName} Official Receipt` : 'Official Receipt'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* The Receipt Printer Machine Root */}
        <ReceiptPrinter.Root stage={stage} feedMotion="stepped">
          <ReceiptPrinter.Machine className="print:hidden">
            <ReceiptPrinter.Header>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black tracking-wider text-slate-900 uppercase">
                  {displayPropName}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleReplayPrint}
                  title="Feed Paper Again"
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200 text-xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="text-[10px] font-bold hidden sm:inline">Feed</span>
                </button>
              </div>
            </ReceiptPrinter.Header>

            <ReceiptPrinter.Screen>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Paid By
                    </span>
                    <p className="text-xs font-bold text-slate-900 truncate max-w-[180px]">
                      {receipt.payerName}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Unit {receipt.unitNumber}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Amount Paid
                    </span>
                    <p className="text-sm font-black text-slate-900 font-mono">
                      {formatCurrency(receipt.amount)}
                    </p>
                  </div>
                </div>

                <ReceiptPrinter.Status />
              </div>
            </ReceiptPrinter.Screen>
          </ReceiptPrinter.Machine>

          {/* Animated Output Paper */}
          <ReceiptPrinter.Output>
            <ReceiptPrinter.Paper>
              {/* Thermal Paper Header */}
              <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
                <div className="mb-1">
                  <span className="font-black text-base tracking-wider text-slate-900 uppercase">
                    {displayPropName}
                  </span>
                </div>
                <h3 className="text-xs font-black tracking-wider uppercase text-slate-800">
                  OFFICIAL PAYMENT RECEIPT
                </h3>
              </div>

              {/* Receipt Key Metadata Grid */}
              <div className="text-[11px] space-y-1.5 border-b border-dashed border-slate-300 pb-3 mb-3 text-slate-700">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Receipt No:</span>
                  <span className="font-bold text-slate-900">{uniqueReceiptNo}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Date & Time:</span>
                  <span className="font-semibold text-slate-900">
                    {receipt.formattedDateTime || receipt.paymentDate}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Reference:</span>
                  <div className="flex items-center gap-1 font-mono font-black text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                    <span>{receipt.reference}</span>
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Payer Name:</span>
                  <span className="font-bold text-slate-900">{receipt.payerName}</span>
                </div>

                {receipt.payerPhone && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Payer Phone:</span>
                    <span className="font-medium text-slate-800">{receipt.payerPhone}</span>
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Unit:</span>
                  <span className="font-semibold text-slate-900">
                    Unit {receipt.unitNumber}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Payment Type:</span>
                  <span className="font-semibold text-slate-800">{receipt.paymentType}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Payment Method:</span>
                  <span className="font-bold text-slate-900">{receipt.paymentMethod}</span>
                </div>
              </div>

              {/* Total Paid Prominent Box */}
              <div className="bg-slate-100 rounded-xl p-3 my-3 text-center border border-slate-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Total Amount Paid
                </span>
                <span className="text-xl font-black text-slate-900 font-mono tracking-tight block mt-0.5">
                  {formatCurrency(receipt.amount)}
                </span>
              </div>

              {/* Barcode & Verification Footer */}
              <div className="text-center pt-2 space-y-2 text-slate-500">
                {/* Visual barcode imitation */}
                <div className="flex items-center justify-center gap-[2px] h-9 py-1 px-4 opacity-75">
                  {[3, 1, 4, 1, 2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 1, 3, 1, 2, 3, 4, 1, 2, 4, 1, 3].map(
                    (w, idx) => (
                      <div
                        key={idx}
                        className="h-full bg-slate-900"
                        style={{ width: `${w * 1.5}px` }}
                      />
                    )
                  )}
                </div>
                <p className="text-[9px] font-mono text-slate-400">
                  REFERENCE CODE: {receipt.reference}
                </p>

                <p className="text-[10px] text-slate-600 font-medium">
                  Thank you for your prompt payment!
                </p>
                <p className="text-[9px] text-slate-400">
                  Issued electronically by {receipt.propertyName && !/apatma/i.test(receipt.propertyName) ? receipt.propertyName : 'Property Management'}. Keep for your records.
                </p>
              </div>
            </ReceiptPrinter.Paper>
          </ReceiptPrinter.Output>
        </ReceiptPrinter.Root>

        {/* Toast Notification */}
        {toastMessage && (
          <div className="flex justify-center mt-3 px-2 print:hidden">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-semibold shadow-lg animate-fade-in">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate max-w-[280px]">{toastMessage}</span>
            </div>
          </div>
        )}

        {/* Action Buttons Underneath Terminal */}
        <div className="flex items-center justify-center gap-2 sm:gap-2.5 mt-4 print:hidden">
          {/* 1. Copy Reference Button */}
          <button
            type="button"
            onClick={handleCopyRef}
            title={copied ? 'Reference Copied' : 'Copy Reference'}
            aria-label={copied ? 'Reference Copied' : 'Copy Reference'}
            className={cn(
              'size-11 sm:size-auto sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all duration-150 cursor-pointer shadow-2xs flex items-center justify-center gap-1.5 shrink-0 active:scale-95',
              copied
                ? 'bg-emerald-50 border border-emerald-500 text-emerald-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
            )}
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4 text-slate-600" />
            )}
            <span className="hidden sm:inline">
              {copied ? 'Reference Copied' : 'Copy Reference'}
            </span>
          </button>

          {/* 2. Print Receipt Button */}
          <button
            type="button"
            onClick={handlePrint}
            title="Print Receipt"
            aria-label="Print Receipt"
            className="size-11 sm:size-auto sm:px-4 sm:py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all duration-150 cursor-pointer shadow-sm flex items-center justify-center gap-1.5 shrink-0 active:scale-95"
          >
            <Printer className="w-4 h-4 text-white" />
            <span className="hidden sm:inline">Print Receipt</span>
          </button>

          {/* 3. Download PDF Button */}
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            title="Download PDF"
            aria-label="Download PDF"
            className="size-11 sm:size-auto sm:px-3.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-75 text-slate-800 border border-slate-200 text-xs font-bold transition-all duration-150 cursor-pointer shadow-2xs flex items-center justify-center gap-1.5 shrink-0 active:scale-95"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
            ) : (
              <Download className="w-4 h-4 text-slate-700" />
            )}
            <span className="hidden sm:inline">
              {downloading ? 'Downloading...' : 'Download PDF'}
            </span>
          </button>

          {/* 4. Done / Close Button */}
          <button
            type="button"
            onClick={onClose}
            title="Close Receipt"
            aria-label="Close Receipt"
            className="size-11 sm:size-auto sm:px-3.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition-all duration-150 cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95"
          >
            <X className="w-4 h-4 text-slate-600 sm:hidden" />
            <span className="hidden sm:inline">Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
