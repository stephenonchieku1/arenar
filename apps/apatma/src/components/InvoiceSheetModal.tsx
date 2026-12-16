'use client';

import React, { useState, useMemo } from 'react';
import {
  X,
  Printer,
  Share2,
  Check,
  Copy,
  DollarSign,
  CreditCard,
  Edit3,
  RotateCcw,
  Building2,
  Calendar,
  Send,
  Loader2,
  CheckCircle2,
  Plus,
  Trash2,
  Link2,
  Phone,
  Mail,
} from 'lucide-react';
import { UnitYearLedgerRow, MonthData, MonthBill, createBillItem, isMonthBeforeMoveIn } from '../lib/ledgerService';
import { AppSettings, PaymentMethodConfig, getEffectiveUtilities, formatPaymentMethodsText } from '../lib/settingsService';
import { formatCurrency, formatUnitTypeFull, formatWhatsAppNumber } from '../lib/formatters';
import { getCurrentUserOrgId } from '../lib/propertyService';
import { buildInvoiceShareUrl } from '../lib/invoiceLinkService';
import { WhatsAppIcon, TextSmsIcon, GmailIcon } from './icons/BrandIcons';

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: string;
  unitPrice: number;
  amount: number;
}

interface InvoiceSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  row: UnitYearLedgerRow;
  month: MonthData;
  invoiceNumber: string;
  year: number;
  selectedMonthIndex: number;
  monthName: string;
  appSettings: AppSettings;
  propertyName?: string;
  onPaymentRecorded?: () => void;
  initialTab?: 'STATEMENT' | 'PAYMENTS';
}

export const InvoiceSheetModal: React.FC<InvoiceSheetModalProps> = ({
  isOpen,
  onClose,
  row,
  month,
  invoiceNumber: initialInvoiceNumber,
  year,
  selectedMonthIndex,
  monthName,
  appSettings,
  propertyName,
  onPaymentRecorded,
  initialTab = 'STATEMENT',
}) => {
  const dueDay = appSettings.rentDueDay || 5;
  const graceDays = appSettings.gracePeriodDays || 5;
  const period = `${year}-${String(selectedMonthIndex + 1).padStart(2, '0')}`;

  // Organization & Property Details
  const rawPropName = (propertyName || '').trim();
  const cleanPropName = (!rawPropName || /^apartment\s*management$/i.test(rawPropName) || /apatma/i.test(rawPropName))
    ? (appSettings.organizationName && !/apatma/i.test(appSettings.organizationName) ? appSettings.organizationName : '')
    : rawPropName;
  const companyName = cleanPropName || appSettings.organizationName || 'Property Management';
  const companyEmail = appSettings.companyEmail || '';
  const companyPhone = appSettings.companyPhone || '';
  const companyAddress = appSettings.companyAddress || '';

  // Dates
  const defaultInvoiceDate = `${year}-${String(selectedMonthIndex + 1).padStart(2, '0')}-01`;
  const defaultDueDate = `${year}-${String(selectedMonthIndex + 1).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;

  // Editable state
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [invoiceNumber, setInvoiceNumber] = useState<string>(initialInvoiceNumber);
  const [invoiceDate, setInvoiceDate] = useState<string>(defaultInvoiceDate);
  const [dueDate, setDueDate] = useState<string>(defaultDueDate);
  const [termsText, setTermsText] = useState<string>(
    'Any remaining balance is payable on or before the due date. Unpaid rent past the grace period may attract penalty charges.'
  );

  // Compute standard line items from bills and row (current period charges)
  const defaultLineItems = useMemo<InvoiceLineItem[]>(() => {
    const items: InvoiceLineItem[] = [];

    // 1. Rent
    if (row.rentAmount > 0) {
      items.push({
        id: 'rent',
        description: 'Rent',
        quantity: '1 Month',
        unitPrice: row.rentAmount,
        amount: row.rentAmount,
      });
    }

    // 2. Water
    const waterBill = month.bills?.find((b) => b.bill_type === 'WATER');
    if (waterBill && Number(waterBill.amount) > 0) {
      const prevR = waterBill.previous_reading !== null && waterBill.previous_reading !== undefined ? Number(waterBill.previous_reading) : null;
      const currR = waterBill.current_reading !== null && waterBill.current_reading !== undefined ? Number(waterBill.current_reading) : null;
      const cons = waterBill.consumption !== null && waterBill.consumption !== undefined ? Number(waterBill.consumption) : (prevR !== null && currR !== null ? Math.max(0, currR - prevR) : 1);
      const rate = Number(waterBill.rate) || appSettings.defaultWaterRate || 150;

      items.push({
        id: 'water',
        description: `Water Bill (Prev: ${prevR ?? '—'} · Curr: ${currR ?? '—'} = ${cons} m³)`,
        quantity: `${cons} Units`,
        unitPrice: rate,
        amount: Number(waterBill.amount) || cons * rate,
      });
    }

    // 3. Garbage
    const garbageBill = month.bills?.find((b) => b.bill_type === 'GARBAGE');
    const defaultGarbage = Number(row.garbageAmount ?? appSettings.defaultGarbageFee ?? 200);
    const garbageAmt = garbageBill ? Number(garbageBill.amount) : defaultGarbage;
    if (garbageAmt > 0) {
      items.push({
        id: 'garbage',
        description: 'Garbage Bill',
        quantity: '1 Month',
        unitPrice: garbageAmt,
        amount: garbageAmt,
      });
    }

    // 4. Other custom utilities
    const effectiveUtils = getEffectiveUtilities(appSettings);
    effectiveUtils
      .filter((u) => u.type === 'fixed' && u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
      .forEach((u) => {
        if (u.rate > 0) {
          items.push({
            id: `util_${u.id}`,
            description: `${u.name} Service Fee`,
            quantity: '1 Month',
            unitPrice: u.rate,
            amount: u.rate,
          });
        }
      });

    return items;
  }, [row, month, appSettings]);

  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>(defaultLineItems);

  // Totals - Clean dynamic calculation
  const subTotal = useMemo(() => {
    return lineItems
      .filter((item) => item.id !== 'arrears')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  }, [lineItems]);

  const arrearsAmount = useMemo(() => {
    const priorMonths = row.months.filter((m) => {
      if (m.monthIndex >= selectedMonthIndex) return false;
      if (m.balance <= 0) return false;
      if (row.tenantMoveInDate && isMonthBeforeMoveIn(row.tenantMoveInDate, year, m.monthIndex)) {
        return false;
      }
      return true;
    });
    return priorMonths.reduce((sum, m) => sum + m.balance, 0);
  }, [row, selectedMonthIndex, year]);

  const creditAmount = useMemo(() => {
    const priorOverpaid = row.months.filter((m) => {
      if (m.monthIndex >= selectedMonthIndex) return false;
      if (m.balance >= 0) return false;
      if (row.tenantMoveInDate && isMonthBeforeMoveIn(row.tenantMoveInDate, year, m.monthIndex)) {
        return false;
      }
      return true;
    });
    return Math.abs(priorOverpaid.reduce((sum, m) => sum + m.balance, 0));
  }, [row, selectedMonthIndex, year]);

  const creditApplied = useMemo(() => {
    if (month.creditApplied && month.creditApplied > 0) return month.creditApplied;
    return Math.min(subTotal + arrearsAmount, creditAmount);
  }, [month, subTotal, arrearsAmount, creditAmount]);

  const totalDue = Math.max(0, subTotal + arrearsAmount - creditApplied);
  const amountPaid = month.paid || 0;
  const balanceDue = Math.max(0, totalDue - amountPaid);

  // Quick Payment Recording State
  const [showPayForm, setShowPayForm] = useState<boolean>(initialTab === 'PAYMENTS');
  const [payAmount, setPayAmount] = useState<number>(balanceDue > 0 ? balanceDue : totalDue);
  const [payMethod, setPayMethod] = useState<string>('MPESA');
  const [payRef, setPayRef] = useState<string>('');
  const [recordingPay, setRecordingPay] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Compute public online invoice URL
  const onlineInvoiceUrl = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIdx = now.getMonth();

    const sanitizedMonths = (row.months || []).filter((m) => {
      if (year > currentYear) return false;
      if (year === currentYear && m.monthIndex > currentMonthIdx) return false;
      if (row.tenantMoveInDate && isMonthBeforeMoveIn(row.tenantMoveInDate, year, m.monthIndex)) return false;
      return true;
    });

    return buildInvoiceShareUrl({
      p: companyName,
      u: row.unitNumber,
      ut: row.unitType,
      t: row.tenantName || 'Resident',
      m: `${monthName} ${year}`,
      inv: invoiceNumber,
      due: dueDate,
      billed: totalDue,
      paid: amountPaid,
      bal: balanceDue,
      arr: arrearsAmount,
      items: lineItems.map((i) => ({
        name: i.description,
        amount: i.amount,
      })),
      payInstructions: formatPaymentMethodsText(appSettings.paymentMethods),
      paybill: appSettings.paymentMethods?.find((m) => m.category === 'MPESA_PAYBILL' || m.category === 'MPESA_TILL')?.businessNumber,
      accNumber: row.unitNumber,
      tid: row.tenantId || undefined,
      uid: row.unitId || undefined,
      pid: (row.months[0]?.bills?.[0] as any)?.property_id || undefined,
      moveInDate: row.tenantMoveInDate || undefined,
      monthsData: sanitizedMonths,
    });
  }, [
    companyName,
    row,
    monthName,
    year,
    invoiceNumber,
    dueDate,
    totalDue,
    amountPaid,
    balanceDue,
    arrearsAmount,
    lineItems,
    appSettings,
  ]);

  // Print handler
  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = 'Apatma';
    window.print();
    document.title = prevTitle;
  };

  // WhatsApp Dispatch
  const handleWhatsApp = () => {
    const phone = row.tenantWhatsapp || row.tenantPhone;
    if (!phone) {
      alert(`No phone number found for ${row.tenantName || 'this tenant'}`);
      return;
    }

    const itemsSummary = lineItems
      .map((i) => `• ${i.description}: KES ${i.amount.toLocaleString()}`)
      .join('\n');

    const paymentText = formatPaymentMethodsText(appSettings.paymentMethods);
    const linkBlock = onlineInvoiceUrl
      ? `\n\n*View & Download Invoice Statements Online:*\n${onlineInvoiceUrl}`
      : '';

    const message = `*INVOICE: ${invoiceNumber}*\n*${companyName.toUpperCase()}*\n\nDear ${
      row.tenantName || 'Resident'
    },\nHere is your rent invoice for *Unit ${row.unitNumber}* for *${monthName} ${year}*:\n\n${itemsSummary}\n\n*Total Payable:* KES ${totalDue.toLocaleString()}\n*Amount Paid:* KES ${amountPaid.toLocaleString()}\n*Balance Due:* KES ${balanceDue.toLocaleString()}\n*Due Date:* ${dueDate}\n\n*Payment Details:*\n${paymentText}${linkBlock}\n\nThank you for paying on time!`;

    const formattedNumber = formatWhatsAppNumber(phone);
    const url = `https://wa.me/${formattedNumber}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // SMS / Text Dispatch
  const handleSMS = () => {
    const phone = row.tenantPhone || row.tenantWhatsapp;
    if (!phone) {
      alert(`No phone number found for ${row.tenantName || 'this tenant'}`);
      return;
    }

    const itemsSummary = lineItems
      .map((i) => `• ${i.description}: KES ${i.amount.toLocaleString()}`)
      .join('\n');

    const paymentText = formatPaymentMethodsText(appSettings.paymentMethods);
    const linkBlock = onlineInvoiceUrl
      ? `\n\nView & Download Invoice Statements Online:\n${onlineInvoiceUrl}`
      : '';

    const text = `INVOICE ${invoiceNumber}\n${companyName}\nUnit: ${row.unitNumber}\nTenant: ${
      row.tenantName || 'Resident'
    }\nPeriod: ${monthName} ${year}\nDue Date: ${dueDate}\n\nLine Items:\n${itemsSummary}\n\nTotal Due: KES ${totalDue.toLocaleString()}\nAmount Paid: KES ${amountPaid.toLocaleString()}\nBalance Due: KES ${balanceDue.toLocaleString()}\n\nPayment Details:\n${paymentText}${linkBlock}`;

    const cleanPhone = formatWhatsAppNumber(phone);
    const url = `sms:${cleanPhone}?body=${encodeURIComponent(text)}`;
    window.location.href = url;
  };

  // Email Dispatch
  const handleEmail = () => {
    const email = row.tenantEmail;
    if (!email) {
      alert(`No email address found for ${row.tenantName || 'this tenant'}`);
      return;
    }

    const itemsSummary = lineItems
      .map((i) => `• ${i.description}: KES ${i.amount.toLocaleString()}`)
      .join('\n');

    const paymentText = formatPaymentMethodsText(appSettings.paymentMethods);
    const linkBlock = onlineInvoiceUrl
      ? `\n\nView & Download Invoice Statements Online:\n${onlineInvoiceUrl}`
      : '';

    const text = `INVOICE ${invoiceNumber}\n${companyName}\nUnit: ${row.unitNumber}\nTenant: ${
      row.tenantName || 'Resident'
    }\nPeriod: ${monthName} ${year}\nDue Date: ${dueDate}\n\nLine Items:\n${itemsSummary}\n\nTotal Due: KES ${totalDue.toLocaleString()}\nAmount Paid: KES ${amountPaid.toLocaleString()}\nBalance Due: KES ${balanceDue.toLocaleString()}\n\nPayment Details:\n${paymentText}${linkBlock}`;

    const subject = `${companyName} Invoice ${invoiceNumber} - Unit ${row.unitNumber} (${monthName} ${year})`;
    const url = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    window.location.href = url;
  };

  // Copy Link Handler
  const handleCopyLink = () => {
    if (!onlineInvoiceUrl) return;
    navigator.clipboard.writeText(onlineInvoiceUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Copy Plain Text Summary
  const handleCopy = () => {
    const itemsSummary = lineItems
      .map((i) => `• ${i.description}: KES ${i.amount.toLocaleString()}`)
      .join('\n');
    const paymentText = formatPaymentMethodsText(appSettings.paymentMethods);
    const linkBlock = onlineInvoiceUrl
      ? `\n\nView & Download Invoice Statements Online:\n${onlineInvoiceUrl}`
      : '';
    const text = `INVOICE ${invoiceNumber}\n${companyName}\nUnit: ${row.unitNumber}\nTenant: ${
      row.tenantName || 'Resident'
    }\nPeriod: ${monthName} ${year}\nDue Date: ${dueDate}\n\nLine Items:\n${itemsSummary}\n\nTotal Due: KES ${totalDue.toLocaleString()}\nAmount Paid: KES ${amountPaid.toLocaleString()}\nBalance Due: KES ${balanceDue.toLocaleString()}\n\nPayment Details:\n${paymentText}${linkBlock}`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Record payment
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!row.tenantId || payAmount <= 0) return;

    try {
      setRecordingPay(true);
      const orgId = await getCurrentUserOrgId();
      if (!orgId) throw new Error('Organization not resolved.');

      const { supabase } = await import('../lib/supabase');
      const { error } = await supabase.from('payments').insert([
        {
          tenant_id: row.tenantId,
          unit_id: row.unitId || '00000000-0000-0000-0000-000000000001',
          property_id: (row.months[0]?.bills?.[0] as any)?.property_id || '00000000-0000-0000-0000-000000000001',
          organization_id: orgId,
          amount: payAmount,
          payment_method: payMethod,
          reference: payRef || null,
          payment_date: new Date().toISOString(),
          status: 'COMPLETED',
          notes: `Payment for Invoice ${invoiceNumber}`,
        },
      ]);

      if (error) throw error;

      // Sync resident portal record immediately
      try {
        await fetch('/api/portal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'sync',
            unitNumber: row.unitNumber,
            tenantName: row.tenantName,
          }),
        });
      } catch (syncErr) {
        console.warn('Portal sync after payment error:', syncErr);
      }

      setShowPayForm(false);
      if (onPaymentRecorded) onPaymentRecorded();
    } catch (err: any) {
      console.error('Error saving payment:', err);
      alert(err.message || 'Failed to save payment.');
    } finally {
      setRecordingPay(false);
    }
  };

  // Add line item
  const handleAddLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      {
        id: `custom_${Date.now()}`,
        description: 'New Charge / Service',
        quantity: '1',
        unitPrice: 0,
        amount: 0,
      },
    ]);
  };

  const handleUpdateItem = (id: string, field: keyof InvoiceLineItem, value: any) => {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: value };
        if (field === 'unitPrice' || field === 'quantity') {
          const qtyNum = parseFloat(String(updated.quantity)) || 1;
          const priceNum = Number(updated.unitPrice) || 0;
          updated.amount = qtyNum * priceNum;
        }
        return updated;
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    setLineItems((prev) => prev.filter((i) => i.id !== id));
  };

  // Format date display
  const formatDateDisplay = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  // Pad table with empty rows to match the reference design if fewer than 5 items
  const emptyRowsCount = Math.max(0, 5 - lineItems.length);

  // Extract M-Pesa & Bank payment details
  const mpesaMethod = appSettings.paymentMethods?.find(
    (p) => p.category === 'MPESA_PAYBILL' || p.category === 'MPESA_TILL'
  );
  const bankMethod = appSettings.paymentMethods?.find((p) => p.category === 'BANK');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl flex flex-col my-auto border border-slate-200 dark:border-slate-800 print:border-none print:shadow-none print:rounded-none">
        {/* ------------------------------------------------------------- */}
        {/* TOP ACTION TOOLBAR (Hidden in Print) */}
        {/* ------------------------------------------------------------- */}
        <div className="p-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/50 rounded-t-3xl print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Invoice Preview
            </span>
            <span className="text-xs font-mono font-semibold text-sky-600 dark:text-sky-400 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/60">
              {invoiceNumber}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Customize / Edit details toggle */}
            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isEditing
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
              title="Customize details"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditing ? 'Done Editing' : 'Customize'}</span>
            </button>

            {/* Quick Record Payment */}
            <button
              type="button"
              onClick={() => setShowPayForm(!showPayForm)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5 text-slate-500" />
              <span>Record Pay</span>
            </button>

            {/* WhatsApp */}
            <button
              type="button"
              onClick={handleWhatsApp}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Send via WhatsApp"
            >
              <WhatsAppIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">WhatsApp</span>
            </button>

            {/* Text / SMS */}
            <button
              type="button"
              onClick={handleSMS}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Send via Text (SMS)"
            >
              <TextSmsIcon className="w-3.5 h-3.5 text-sky-600" />
              <span className="hidden sm:inline">Text</span>
            </button>

            {/* Gmail / Email */}
            <button
              type="button"
              onClick={handleEmail}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Send via Gmail / Email"
            >
              <GmailIcon className="w-3.5 h-3.5 text-rose-600" />
              <span className="hidden sm:inline">Gmail</span>
            </button>

            {/* Copy Online Invoice Link */}
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Copy online invoice link"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-sky-600" />
              )}
              <span className="hidden sm:inline">{copiedLink ? 'Link Copied!' : 'Copy Link'}</span>
            </button>

            {/* Copy Text */}
            <button
              type="button"
              onClick={handleCopy}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs transition-colors cursor-pointer"
              title="Copy plain text"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            {/* Print */}
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              title="Print Invoice"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* PAYMENT RECORDING PANEL (Accordion, Hidden in Print) */}
        {/* ------------------------------------------------------------- */}
        {showPayForm && (
          <div className="p-4 sm:px-6 bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 print:hidden animate-fade-in">
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-sky-600" />
                  <span>Record Payment for {row.unitNumber}</span>
                </span>
                <span className="text-xs text-slate-500">
                  Current Balance: <strong>{formatCurrency(balanceDue)}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-1">
                    Amount (KES)
                  </label>
                  <input
                    type="number"
                    value={payAmount === 0 ? '' : payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-sky-600"
                    required
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-1">
                    Method
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-sky-600"
                  >
                    <option value="MPESA">M-Pesa</option>
                    <option value="BANK">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-1">
                    Reference #
                  </label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g. QKH7892301"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPayForm(false)}
                  className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recordingPay}
                  className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {recordingPay ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>Save Payment</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* INVOICE PAPER SHEET CONTAINER */}
        {/* Exact match to the user's reference design: */}
        {/* Dotted border frame, outline INVOICE title, blue header table */}
        {/* ------------------------------------------------------------- */}
        <div className="p-4 sm:p-8 bg-slate-100 dark:bg-slate-950 flex justify-center overflow-x-auto print:p-0 print:bg-white">
          <div
            id="printable-invoice-sheet"
            className="w-full max-w-3xl bg-white text-slate-900 p-6 sm:p-10 shadow-lg border-[2.5px] border-dotted border-blue-600 relative print:shadow-none print:m-0 print:w-full print:max-w-none print:border-[2px] print:border-dotted print:border-blue-600"
            style={{ minHeight: '1000px' }}
          >
            {/* 1. TOP HEADER: OUTLINE "INVOICE" TITLE & PAID IN FULL STAMP */}
            <div className="flex items-start justify-between mb-6">
              <svg className="w-full max-w-[280px] h-14" viewBox="0 0 280 60" fill="none">
                <text
                  x="0"
                  y="46"
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2.5"
                  fontSize="48"
                  fontWeight="900"
                  fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
                  letterSpacing="4"
                >
                  INVOICE
                </text>
              </svg>

              {/* Status Stamp on Top Right */}
              {balanceDue <= 0 && (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 font-bold text-xs uppercase tracking-wider shadow-2xs mt-1">
                  <CheckCircle2 className="w-4 h-4 text-blue-600" />
                  <span>PAID IN FULL</span>
                </div>
              )}
            </div>

            {/* 2. METADATA SECTION: Bill To | Property Details | Invoice Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-4 text-xs">
              {/* Left Column: Bill To */}
              <div>
                <span className="font-bold text-slate-500 uppercase tracking-wider block mb-1 text-[11px]">
                  Bill To
                </span>
                <div className="space-y-1 text-slate-800">
                  <p className="font-bold text-[13px] text-slate-900">
                    {row.tenantName || 'Resident / Occupant'}
                  </p>
                  {row.tenantPhone ? (
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-500">Phone:</span> {row.tenantPhone}
                    </p>
                  ) : null}
                  {row.tenantEmail ? (
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-500">Email:</span> {row.tenantEmail}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Middle Column: Property Details */}
              <div>
                <span className="font-bold text-slate-500 uppercase tracking-wider block mb-1 text-[11px]">
                  Property Details
                </span>
                <div className="space-y-1 text-slate-800">
                  <p className="font-bold text-[13px] text-slate-900">
                    {companyName}
                  </p>
                  <p>
                    <span className="font-medium text-slate-500">Unit:</span> <span className="font-semibold text-slate-800">{row.unitNumber}</span> {row.unitType ? `(${formatUnitTypeFull(row.unitType)})` : ''}
                  </p>
                  {companyAddress ? (
                    <p className="text-slate-600">{companyAddress}</p>
                  ) : null}
                  {companyPhone ? (
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-500">Phone:</span> {companyPhone}
                    </p>
                  ) : null}
                  {companyEmail ? (
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-500">Email:</span> {companyEmail}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Right Column: Invoice Details */}
              <div className="sm:text-right">
                <div className="space-y-1">
                  <p className="font-bold text-slate-900 text-[13px]">
                    Invoice No.{' '}
                    {isEditing ? (
                      <input
                        type="text"
                        value={invoiceNumber}
                        onChange={(e) => setInvoiceNumber(e.target.value)}
                        className="border border-slate-300 rounded px-1.5 py-0.5 text-xs text-right font-mono font-bold focus:outline-hidden focus:ring-1 focus:ring-slate-400"
                      />
                    ) : (
                      <span className="font-mono">{invoiceNumber}</span>
                    )}
                  </p>
                  <p className="text-slate-600">
                    Invoice date:{' '}
                    {isEditing ? (
                      <input
                        type="date"
                        value={invoiceDate}
                        onChange={(e) => setInvoiceDate(e.target.value)}
                        className="border border-slate-300 rounded px-1 text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-400"
                      />
                    ) : (
                      <span className="font-medium text-slate-800">{formatDateDisplay(invoiceDate)}</span>
                    )}
                  </p>
                  <p className="pt-2">
                    <span className="font-medium text-slate-500">Due Date: </span>
                    {isEditing ? (
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="border border-slate-300 rounded px-1 text-xs focus:outline-hidden focus:ring-1 focus:ring-slate-400"
                      />
                    ) : (
                      <span className="font-semibold text-slate-900">{formatDateDisplay(dueDate)}</span>
                    )}
                  </p>
                  <p>
                    <span className="font-medium text-slate-500">Period: </span>
                    <span className="font-semibold text-slate-900">
                      {monthName} {year}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Payment Terms note */}
            <div className="text-right text-[11px] text-slate-500 italic mb-4">
              Payment terms: Please pay on or before {formatDateDisplay(dueDate)} (Grace period: {graceDays} days).
            </div>

            {/* 3. LINE ITEMS TABLE (Clean, Beautiful & Minimal) */}
            <div className="mb-6">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 text-slate-700 font-bold text-xs border-b border-slate-200">
                      <th className="py-2.5 px-4 border-r border-slate-200/80 w-[50%] uppercase tracking-wider text-[11px] text-slate-600">Description</th>
                      <th className="py-2.5 px-4 border-r border-slate-200/80 w-[15%] text-center uppercase tracking-wider text-[11px] text-slate-600">Quantity</th>
                      <th className="py-2.5 px-4 border-r border-slate-200/80 w-[17%] text-right uppercase tracking-wider text-[11px] text-slate-600">Unit Price</th>
                      <th className="py-2.5 px-4 w-[18%] text-right uppercase tracking-wider text-[11px] text-slate-600">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs">
                    {lineItems.map((item) => (
                      <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                        <td className="py-2.5 px-4 border-r border-slate-100 font-medium text-slate-800">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) => handleUpdateItem(item.id, 'description', e.target.value)}
                                className="w-full border border-slate-200 rounded px-2 py-0.5 text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(item.id)}
                                className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                                title="Delete row"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            item.description
                          )}
                        </td>
                        <td className="py-2.5 px-4 border-r border-slate-100 text-center text-slate-700">
                          {isEditing ? (
                            <input
                              type="text"
                              value={item.quantity}
                              onChange={(e) => handleUpdateItem(item.id, 'quantity', e.target.value)}
                              className="w-16 border border-slate-200 rounded px-1 py-0.5 text-xs text-center focus:outline-hidden focus:ring-1 focus:ring-slate-400"
                            />
                          ) : (
                            item.quantity
                          )}
                        </td>
                        <td className="py-2.5 px-4 border-r border-slate-100 text-right text-slate-700 font-mono">
                          {isEditing ? (
                            <input
                              type="number"
                              value={item.unitPrice}
                              onChange={(e) => handleUpdateItem(item.id, 'unitPrice', e.target.value)}
                              className="w-20 border border-slate-200 rounded px-1 py-0.5 text-xs text-right font-mono focus:outline-hidden focus:ring-1 focus:ring-slate-400"
                            />
                          ) : (
                            formatCurrency(item.unitPrice)
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900 font-mono">
                          {formatCurrency(item.amount)}
                        </td>
                      </tr>
                    ))}

                    {/* Empty rows to complete the 5-row structured grid aesthetic */}
                    {Array.from({ length: emptyRowsCount }).map((_, i) => (
                      <tr key={`empty_${i}`} className="border-b border-slate-100 h-9 last:border-0">
                        <td className="py-2 px-4 border-r border-slate-100">&nbsp;</td>
                        <td className="py-2 px-4 border-r border-slate-100">&nbsp;</td>
                        <td className="py-2 px-4 border-r border-slate-100">&nbsp;</td>
                        <td className="py-2 px-4">&nbsp;</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Add Custom Item Button (When in Edit mode) */}
              {isEditing && (
                <div className="mt-2 text-right">
                  <button
                    type="button"
                    onClick={handleAddLineItem}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>
              )}
            </div>

            {/* 4. BOTTOM SECTION: Terms & Payment Info (Left) | Totals Box (Right) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start mb-8 text-xs">
              {/* Left Column: Payment Information & Terms (Clean, Beautiful & Minimal) */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs flex flex-col justify-between space-y-4 shadow-2xs">
                {/* Payment Information */}
                <div>
                  <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-2.5 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                    <span>Payment Information</span>
                  </h4>
                  <div className="space-y-1.5 text-slate-700">
                    <p className="font-bold text-slate-900 text-[13px]">{companyName}</p>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="font-medium text-slate-500">Payment Account / Ref</span>
                      <span className="font-mono font-bold text-slate-900">Unit {row.unitNumber}</span>
                    </div>
                    {appSettings.paymentMethods && appSettings.paymentMethods.length > 0 ? (
                      appSettings.paymentMethods.map((pm) => (
                        <div key={pm.id} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                          <span className="font-medium text-slate-500">{pm.name}</span>
                          <span className="font-mono font-semibold text-slate-800">
                            {pm.businessNumber || pm.accountNumber || ''}
                            {pm.accountName ? ` (${pm.accountName})` : ''}
                          </span>
                        </div>
                      ))
                    ) : null}
                  </div>
                </div>

                {/* Terms & Conditions */}
                <div className="pt-3 border-t border-slate-100">
                  <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1.5">
                    Terms & Conditions
                  </h4>
                  {isEditing ? (
                    <textarea
                      value={termsText}
                      onChange={(e) => setTermsText(e.target.value)}
                      rows={2}
                      className="w-full border border-slate-200 rounded-lg p-2 text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
                    />
                  ) : (
                    <p className="text-slate-500 leading-relaxed text-[11px]">{termsText}</p>
                  )}
                </div>
              </div>

              {/* Right Column: Totals Summary (Clean, Beautiful & Minimal) */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
                {/* SUB TOTAL */}
                <div className="flex justify-between items-center py-2.5 px-4 border-b border-slate-100">
                  <span className="font-semibold text-slate-600">Sub Total</span>
                  <span className="font-mono font-bold text-slate-900">{formatCurrency(subTotal)}</span>
                </div>

                {/* PRIOR ARREARS */}
                <div className="flex justify-between items-center py-2 px-4 border-b border-slate-100">
                  <span className="font-medium text-slate-500">Prior Arrears</span>
                  <span className={`font-mono font-medium ${arrearsAmount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-600'}`}>
                    {formatCurrency(arrearsAmount)}
                  </span>
                </div>

                {/* CREDIT */}
                <div className="flex justify-between items-center py-2 px-4 border-b border-slate-100">
                  <span className="font-medium text-slate-500">Credit</span>
                  <span className={`font-mono font-medium ${creditAmount > 0 ? 'text-blue-700 font-semibold' : 'text-slate-600'}`}>
                    {formatCurrency(creditAmount)}
                  </span>
                </div>

                {/* CREDIT APPLIED */}
                <div className="flex justify-between items-center py-2 px-4 border-b border-slate-100">
                  <span className="font-medium text-slate-500">Credit Applied</span>
                  <span className={`font-mono font-medium ${creditApplied > 0 ? 'text-blue-700 font-semibold' : 'text-slate-600'}`}>
                    {creditApplied > 0 ? `-${formatCurrency(creditApplied)}` : formatCurrency(0)}
                  </span>
                </div>

                {/* TOTAL PAYABLE */}
                <div className="flex justify-between items-center py-2.5 px-4 border-b border-slate-200">
                  <span className="font-bold text-slate-900">Total Payable</span>
                  <span className="font-mono font-bold text-slate-900">{formatCurrency(totalDue)}</span>
                </div>

                {/* AMOUNT PAID */}
                <div className="flex justify-between items-center py-2 px-4 border-b border-slate-200">
                  <span className="font-medium text-slate-600">Amount Paid</span>
                  <span className="font-mono font-bold text-slate-900">{formatCurrency(amountPaid)}</span>
                </div>

                {/* BALANCE DUE */}
                <div className="flex justify-between items-center py-3 px-4 bg-slate-50/70">
                  <span className="font-black text-slate-900 uppercase tracking-wider text-[11px]">Balance Due</span>
                  <span className={`font-mono font-black text-sm ${balanceDue <= 0 ? 'text-blue-600' : 'text-slate-900'}`}>
                    {formatCurrency(balanceDue)}
                  </span>
                </div>
              </div>
            </div>

            {/* 5. FOOTER */}
            <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-slate-500">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-md bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
                  ▲
                </div>
                <span className="font-bold text-slate-900 text-sm tracking-tight">
                  {companyName}
                </span>
              </div>

              {(companyPhone || companyEmail) && (
                <div>
                  {companyPhone && <span>{companyPhone}</span>}
                  {companyPhone && companyEmail && <span className="mx-2 text-slate-300">|</span>}
                  {companyEmail && <span>{companyEmail}</span>}
                </div>
              )}

              <div className="sm:text-right">
                {companyAddress && (
                  <div className="text-slate-400 text-[10px]">
                    {companyAddress}
                  </div>
                )}
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                  Generated by <span className="font-bold text-slate-900">Apatma</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
