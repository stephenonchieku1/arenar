'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  MessageSquare,
  Mail,
  Printer,
  Share2,
  Check,
  Copy,
  Receipt,
  Building2,
  Calendar,
  Phone,
  Droplets,
  DollarSign,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  CreditCard,
  History,
  List,
  Trash2,
} from 'lucide-react';
import { MonthBill, MonthPayment, updateMonthRecord, generateStatementTextMessage } from '../lib/ledgerService';
import { PaymentMethodConfig, getAppSettings, getAppSettingsSync, getEffectiveUtilities, CustomUtility, DEFAULT_PAYMENT_METHODS } from '../lib/settingsService';
import { formatUnitTypeFull, formatWhatsAppNumber, formatDisplayPhone } from '../lib/formatters';

import { supabase } from '../lib/supabase';
import { useData } from '../context/DataContext';

export interface PriorMonthArrearsItem {
  monthIndex?: number;
  monthName: string;
  period: string;
  balance: number;
  billed?: number;
  paid?: number;
  bills?: MonthBill[];
}

interface InvoiceDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  unitNumber: string;
  unitType?: string;
  tenantId?: string | null;
  unitId?: string | null;
  period?: string;
  tenantName?: string | null;
  tenantPhone?: string | null;
  tenantEmail?: string | null;
  tenantWhatsapp?: string | null;
  monthName: string;
  year: number;
  billedAmount: number;
  paidAmount: number;
  balanceAmount: number;
  previousArrears?: number;
  rentAmount?: number;
  garbageAmount?: number;
  creditApplied?: number;
  overpaidCredit?: number;
  carriedCredit?: number;
  priorMonths?: PriorMonthArrearsItem[];
  bills?: MonthBill[];
  payments?: MonthPayment[];
  onPaymentRecorded?: () => void;
  propertyName?: string;
  paymentMethods?: PaymentMethodConfig[];
  monthsData?: any[];
}

export const InvoiceDispatchModal: React.FC<InvoiceDispatchModalProps> = ({
  isOpen,
  onClose,
  unitNumber,
  unitType,
  tenantId,
  unitId,
  period,
  tenantName,
  tenantPhone,
  tenantEmail,
  tenantWhatsapp,
  monthName,
  year,
  billedAmount,
  paidAmount,
  balanceAmount,
  previousArrears = 0,
  rentAmount = 0,
  garbageAmount = 300,
  creditApplied = 0,
  overpaidCredit = 0,
  carriedCredit = 0,
  priorMonths = [],
  bills = [],
  payments = [],
  onPaymentRecorded,
  propertyName,
  paymentMethods: propPaymentMethods,
  monthsData,
}) => {
  const { refreshData } = useData();
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'PAYMENTS' | 'STATEMENT'>('PAYMENTS');
  const [paymentHistory, setPaymentHistory] = useState<MonthPayment[]>(payments || []);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodConfig[]>(() => {
    if (propPaymentMethods) return propPaymentMethods;
    return getAppSettingsSync().paymentMethods || [];
  });
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const handleDeletePayment = async (paymentId: string) => {
    if (!paymentId) return;
    setDeletingPaymentId(paymentId);
    try {
      const { error } = await supabase.from('payments').delete().eq('id', paymentId);
      if (error) throw error;

      const target = paymentHistory.find((p: MonthPayment) => p.id === paymentId);
      if (target) {
        const amt = Number(target.amount || 0);
        setCurrentPaid((prev: number) => Math.max(0, prev - amt));
      }

      setPaymentHistory((prev: MonthPayment[]) => prev.filter((p: MonthPayment) => p.id !== paymentId));
      setDeleteConfirmId(null);
      if (refreshData) {
        await refreshData(true);
      }
    } catch (err) {
      console.error('Error deleting payment record:', err);
    } finally {
      setDeletingPaymentId(null);
    }
  };

  // Sync payment history from props or fetch ALL payments from database
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;

    async function fetchAllPayments() {
      let query = supabase.from('payments').select('*').order('payment_date', { ascending: false });

      if (tenantId && unitId) {
        query = query.or(`tenant_id.eq.${tenantId},unit_id.eq.${unitId}`);
      } else if (tenantId) {
        query = query.eq('tenant_id', tenantId);
      } else if (unitId) {
        query = query.eq('unit_id', unitId);
      } else if (payments && payments.length > 0) {
        setPaymentHistory(payments);
        return;
      }

      const { data, error } = await query;
      if (!isMounted) return;

      if (error) {
        console.error('Error fetching payments:', error);
        if (payments && payments.length > 0) setPaymentHistory(payments);
        return;
      }

      if (data && data.length > 0) {
        const targetPeriod = period || (monthName && year ? `${year}-${String(new Date(`${monthName} 1, ${year}`).getMonth() + 1).padStart(2, '0')}` : null);

        let filtered = data;
        if (targetPeriod) {
          const monthMatches = data.filter((p) => !p.payment_date || p.payment_date.startsWith(targetPeriod));
          if (monthMatches.length > 0) {
            filtered = monthMatches;
          }
        }
        setPaymentHistory(filtered);
      } else if (payments && payments.length > 0) {
        setPaymentHistory(payments);
      } else {
        setPaymentHistory([]);
      }
    }

    fetchAllPayments();

    return () => {
      isMounted = false;
    };
  }, [isOpen, tenantId, unitId, period, year, monthName, payments]);

  // Fetch configured payment channels if not supplied by parent
  useEffect(() => {
    if (propPaymentMethods) {
      setPaymentMethods(propPaymentMethods);
    } else {
      // Sync from local cache immediately
      const syncSettings = getAppSettingsSync();
      setPaymentMethods(syncSettings.paymentMethods || []);
      // Then revalidate from DB
      getAppSettings().then((st) => {
        setPaymentMethods(st.paymentMethods || []);
      });
    }
  }, [propPaymentMethods, isOpen]);
  
  // Payment Form & State Management - default to showing form automatically for unpaid statements
  const [showPaymentForm, setShowPaymentForm] = useState(true);
  const [savingPayment, setSavingPayment] = useState(false);
  const [currentPaid, setCurrentPaid] = useState<number>(paidAmount);
  const [currentBalance, setCurrentBalance] = useState<number>(balanceAmount);

  // Deduplicate and break down monthly charges into Rent, Garbage, and Water
  const itemizedCharges = React.useMemo(() => {
    // 1. Deduplicate WATER bills
    let seenWater = false;
    const cleanBills: MonthBill[] = [];
    for (const b of bills || []) {
      if (b.bill_type === 'WATER') {
        if (seenWater) continue;
        seenWater = true;
      }
      cleanBills.push(b);
    }

    // 2. Separate component bills if present
    const waterBill = cleanBills.find((b) => b.bill_type === 'WATER');
    const garbageBill = cleanBills.find((b) => b.bill_type === 'GARBAGE');
    const rentBill = cleanBills.find((b) => b.bill_type === 'RENT');
    const otherBills = cleanBills.filter(
      (b) => !['RENT', 'GARBAGE', 'WATER'].includes(b.bill_type)
    );

    const appSettings = getAppSettingsSync();
    const effectiveUtils = getEffectiveUtilities(appSettings);

    let waterAmt = 0;
    if (waterBill) {
      let amt = Number(waterBill.amount) || 0;
      if (waterBill.current_reading !== undefined && waterBill.current_reading !== null && waterBill.previous_reading !== undefined && waterBill.previous_reading !== null) {
        const prevR = Number(waterBill.previous_reading) || 0;
        const currR = Number(waterBill.current_reading) || 0;
        const rRate = Number(waterBill.rate) || appSettings.defaultWaterRate || 150;
        amt = Math.max(0, currR - prevR) * rRate;
      }
      waterAmt = amt;
    }
    let garbageAmt = garbageBill
      ? Number(garbageBill.amount) || 0
      : (garbageAmount !== undefined && garbageAmount !== null ? garbageAmount : (appSettings.defaultGarbageFee ?? 300));

    // Custom utilities (Security, Wi-Fi, Compound Cleaning, etc.)
    const customItems: Array<{
      bill_type: string;
      label: string;
      amount: number;
      description?: string;
    }> = [];
    let customFixedSum = 0;

    effectiveUtils.forEach((u) => {
      const isGarbage = u.id === 'util_garbage' || u.name.toLowerCase().includes('garbage');
      const isWater = u.id === 'util_water' || u.name.toLowerCase().includes('water');
      if (isGarbage || isWater) return;

      const explicitBill = otherBills.find(
        (b) =>
          b.bill_type.toLowerCase() === u.name.toLowerCase() ||
          b.description?.toLowerCase().includes(u.name.toLowerCase())
      );

      if (explicitBill) {
        const amt = Number(explicitBill.amount) || 0;
        customItems.push({
          bill_type: u.name.toUpperCase().replace(/[^A-Z0-9]/g, '_'),
          label: u.name,
          amount: amt,
          description: explicitBill.description || `${u.name} monthly fee`,
        });
        customFixedSum += amt;
      } else if (u.type === 'fixed' && u.rate > 0) {
        customItems.push({
          bill_type: u.name.toUpperCase().replace(/[^A-Z0-9]/g, '_'),
          label: u.name,
          amount: u.rate,
          description: `${u.name} monthly charge`,
        });
        customFixedSum += u.rate;
      }
    });

    // Unmatched other bills
    const unmatchedOtherBills = otherBills.filter((b) => {
      return !effectiveUtils.some(
        (u) =>
          b.bill_type.toLowerCase() === u.name.toLowerCase() ||
          b.description?.toLowerCase().includes(u.name.toLowerCase())
      );
    });

    const otherBillsSum = unmatchedOtherBills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);

    let rentAmt = rentAmount && rentAmount > 0
      ? rentAmount
      : (rentBill ? Number(rentBill.amount) || 0 : Math.max(0, billedAmount - garbageAmt - waterAmt - customFixedSum - otherBillsSum));

    const items: Array<{
      bill_type: string;
      label: string;
      amount: number;
      description?: string;
    }> = [];

    if (rentAmt > 0 || rentBill) {
      items.push({
        bill_type: 'RENT',
        label: 'Rent',
        amount: rentAmt,
        description: rentBill?.description || 'Monthly Base Rent',
      });
    }

    if (garbageAmt > 0 || garbageBill) {
      items.push({
        bill_type: 'GARBAGE',
        label: 'Garbage',
        amount: garbageAmt,
        description: garbageBill?.description || 'Garbage collection fee',
      });
    }

    if (waterAmt > 0 || waterBill) {
      items.push({
        bill_type: 'WATER',
        label: 'Water',
        amount: waterAmt,
        description: waterBill?.description || (waterAmt === 0 ? 'No water consumption logged' : 'Water consumption bill'),
      });
    }

    customItems.forEach((ci) => {
      items.push(ci);
    });

    unmatchedOtherBills.forEach((b) => {
      items.push({
        bill_type: b.bill_type,
        label: b.bill_type,
        amount: Number(b.amount) || 0,
        description: b.description || undefined,
      });
    });

    return items;
  }, [bills, billedAmount, rentAmount, garbageAmount]);

  const actualItemizedSum = itemizedCharges.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const currentMonthBilledTotal = actualItemizedSum > 0 ? actualItemizedSum : (billedAmount > 0 ? billedAmount : (rentAmount || 0) + (garbageAmount || 300));
  const totalPayableWithArrears = currentMonthBilledTotal + previousArrears;
  const netBalanceWithArrears = Math.max(0, totalPayableWithArrears - currentPaid);
  const isPaid = netBalanceWithArrears === 0 && totalPayableWithArrears > 0;
  const isPartial = netBalanceWithArrears > 0 && currentPaid > 0;

  const [inputAmount, setInputAmount] = useState<number>(
    (balanceAmount > 0 ? balanceAmount : currentMonthBilledTotal) + previousArrears
  );
  const [paymentMethod, setPaymentMethod] = useState<string>('MPESA');
  const [reference, setReference] = useState<string>('');

  const paymentsCount = payments?.length || 0;
  const firstPaymentRef = payments?.[0]?.reference || '';
  const firstPaymentMethod = payments?.[0]?.payment_method || '';

  useEffect(() => {
    setCurrentPaid(paidAmount);
    setCurrentBalance(balanceAmount);
    const totalDue = (balanceAmount > 0 ? balanceAmount : currentMonthBilledTotal) + previousArrears;
    setInputAmount(totalDue);
    if (firstPaymentRef) setReference(firstPaymentRef);
    if (firstPaymentMethod) setPaymentMethod(firstPaymentMethod);

    // Automatically display Record Payment form by default if unpaid / partial
    const isCurrentlyPaid = Math.max(0, totalDue - paidAmount) === 0 && totalDue > 0;
    setShowPaymentForm(!isCurrentlyPaid);
  }, [paidAmount, balanceAmount, currentMonthBilledTotal, previousArrears, paymentsCount, firstPaymentRef, firstPaymentMethod]);

  const resolvedPeriod = period || `${year}-${String(new Date(`${monthName} 1, ${year}`).getMonth() + 1).padStart(2, '0')}`;
  const formattedMonth = `${monthName} ${year}`;
  const displayTenant = tenantName || 'Valued Resident / Unassigned';
  const [recipientPhone, setRecipientPhone] = useState<string>('');

  useEffect(() => {
    setRecipientPhone(tenantPhone || tenantWhatsapp || '');
  }, [tenantPhone, tenantWhatsapp, isOpen]);

  const targetPhone = recipientPhone.trim() || tenantPhone || tenantWhatsapp || '';
  const formattedWhatsappNumber = formatWhatsAppNumber(targetPhone);
  const cleanPhone = formattedWhatsappNumber;

  const activeRef = reference || (payments && payments.length > 0 ? payments[0].reference : null);
  const activeMethod = paymentMethod || (payments && payments.length > 0 ? payments[0].payment_method : 'MPESA');

  // Month-by-month prior arrears breakdown formatted text
  const priorArrearsBreakdownText =
    priorMonths && priorMonths.length > 0
      ? priorMonths
          .map((pm) => {
            const yr = pm.period ? pm.period.split('-')[0] : year;
            const mLabel = `${pm.monthName} ${yr}`;
            const isPartialPrior = pm.paid && pm.paid > 0 && pm.billed && pm.billed > pm.paid;

            if (isPartialPrior) {
              const pPaid = pm.paid ?? 0;
              const pBilled = pm.billed ?? 0;
              return `  - ${mLabel}: KES ${pm.balance.toLocaleString()} (Paid KES ${pPaid.toLocaleString()} of KES ${pBilled.toLocaleString()})`;
            }

            return `  - ${mLabel}: KES ${pm.balance.toLocaleString()}`;
          })
          .join('\n')
      : '';

  const [activePropName, setActivePropName] = useState<string>(propertyName || 'My Property');

  useEffect(() => {
    if (propertyName) {
      setActivePropName(propertyName);
    } else if (typeof window !== 'undefined') {
      const activeId = localStorage.getItem('apatma_active_property_id');
      if (activeId && activeId !== 'ALL') {
        supabase
          .from('properties')
          .select('name')
          .eq('id', activeId)
          .maybeSingle()
          .then(({ data }) => {
            if (data?.name) setActivePropName(data.name);
          });
      } else {
        setActivePropName('My Property');
      }
    }
  }, [propertyName]);

  // Formatted Invoice Text Message
  const invoiceText = generateStatementTextMessage({
    propertyName: activePropName,
    monthName: formattedMonth,
    year: new Date().getFullYear(),
    unitNumber,
    unitType,
    tenantName: displayTenant,
    itemizedCharges: itemizedCharges.map((item) => ({
      label: item.bill_type,
      amount: item.amount,
      description: item.description || undefined,
    })),
    currentMonthBilled: currentMonthBilledTotal,
    previousArrears,
    priorArrearsBreakdownText,
    creditApplied,
    overpaidCredit,
    carriedCredit,
    totalPayable: totalPayableWithArrears,
    totalPaid: currentPaid,
    remainingBalance: netBalanceWithArrears,
    isPaid,
    isPartial,
    reference: activeRef || undefined,
    paymentMethods,
    tenantId: tenantId || undefined,
    unitId: unitId || undefined,
    propertyId: (bills?.[0] as any)?.property_id || undefined,
    monthsData,
  });

  // WhatsApp Link
  const whatsappUrl = formattedWhatsappNumber
    ? `https://wa.me/${formattedWhatsappNumber}?text=${encodeURIComponent(invoiceText)}`
    : '#';

  // Mailto Link
  const mailtoUrl = `mailto:${tenantEmail || ''}?subject=${encodeURIComponent(`${activePropName} Invoice Statement - Unit ${unitNumber} (${formattedMonth})`)}&body=${encodeURIComponent(invoiceText)}`;

  // SMS Link
  const smsUrl = formattedWhatsappNumber
    ? `sms:${formattedWhatsappNumber}?body=${encodeURIComponent(invoiceText)}`
    : '#';


  const handleCopyText = () => {
    navigator.clipboard.writeText(invoiceText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handlePrint = () => {
    window.print();
  };

  // Submit payment to Supabase to mark month as PAID
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) return;

    setSavingPayment(true);
    try {
      const newPaid = Number(inputAmount);
      const newBalance = Math.max(0, billedAmount - newPaid);

      await updateMonthRecord({
        tenantId,
        unitId,
        period: resolvedPeriod,
        paid: newPaid,
        balance: newBalance,
        paymentMethod,
        reference,
      });

      setCurrentPaid(newPaid);
      setCurrentBalance(newBalance);
      setShowPaymentForm(false);
      setActiveTab('PAYMENTS');

      // Append new payment to local payment history
      const newlyAdded: MonthPayment = {
        id: Date.now().toString(),
        amount: newPaid,
        payment_method: paymentMethod,
        reference: reference || 'DIRECT',
        payment_date: new Date().toISOString(),
        status: 'COMPLETED',
      };
      setPaymentHistory((prev) => [newlyAdded, ...prev]);

      if (onPaymentRecorded) onPaymentRecorded();
    } catch (err) {
      console.error('Error recording payment:', err);
    } finally {
      setSavingPayment(false);
    }
  };

  // Reset payment (Mark as Unpaid)
  const handleResetPayment = async () => {
    if (!tenantId) return;
    if (!confirm(`Are you sure you want to reset payment for ${formattedMonth} back to UNPAID?`)) return;

    setSavingPayment(true);
    try {
      await updateMonthRecord({
        tenantId,
        unitId,
        period: resolvedPeriod,
        paid: 0,
        balance: billedAmount,
      });

      setCurrentPaid(0);
      setCurrentBalance(billedAmount);
      setInputAmount(billedAmount + previousArrears);
      setPaymentHistory([]);
      setShowPaymentForm(false);
      if (onPaymentRecorded) onPaymentRecorded();
    } catch (err) {
      console.error('Error resetting payment:', err);
    } finally {
      setSavingPayment(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/50 backdrop-blur-md animate-fade-in print:p-0 print:bg-white"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-5 shadow-2xl shadow-slate-950/20 print:shadow-none print:border-none print:w-full print:max-w-none">
        {/* MODAL HEADER */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/15 flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Unit {unitNumber} {unitType ? `• ${formatUnitTypeFull(unitType)}` : ''}
                </h3>
                {/* Minimal Status Tag */}
                <span
                  className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border transition-colors ${
                    isPaid
                      ? 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                      : isPartial
                      ? 'border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/10'
                      : 'border-rose-500/30 text-rose-600 dark:text-rose-400 bg-rose-500/10'
                  }`}
                >
                  {isPaid ? 'PAID ✓' : isPartial ? 'PARTIAL' : 'UNPAID'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {displayTenant} • {formattedMonth}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isPaid && tenantId && !showPaymentForm && (
              <button
                type="button"
                onClick={() => {
                  setInputAmount(netBalanceWithArrears > 0 ? netBalanceWithArrears : totalPayableWithArrears);
                  setShowPaymentForm(true);
                }}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-all cursor-pointer shadow-sm flex items-center gap-1.5 active:scale-95"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Record Payment</span>
              </button>
            )}

            {isPaid && tenantId && (
              <button
                type="button"
                onClick={handleResetPayment}
                disabled={savingPayment}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 hover:text-rose-600 hover:border-rose-200 dark:hover:border-rose-900/50 transition-colors cursor-pointer"
                title="Reset back to Unpaid"
              >
                Mark Unpaid
              </button>
            )}

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* EXPANDABLE PAYMENT RECORDING FORM */}
        {tenantId && showPaymentForm && (
          <div className="p-4 rounded-2xl bg-sky-50/50 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/30 space-y-3 print:hidden">
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-sky-600" />
                  Record Payment
                </span>
                <button
                  type="button"
                  onClick={() => setShowPaymentForm(false)}
                  className="text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Amount (KES)
                  </label>
                  <input
                    type="number"
                    value={inputAmount === 0 ? '' : inputAmount}
                    placeholder="0"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setInputAmount(e.target.value === '' ? 0 : Number(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 outline-none"
                  >
                    <option value="MPESA">M-Pesa</option>
                    <option value="BANK">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Reference #
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. QKH7892301"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPayment}
                className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-[0.99]"
              >
                {savingPayment ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Save Payment</span>
              </button>
            </form>
          </div>
        )}

        {/* VIEW TAB SWITCHER: Payment Records List vs Invoice Statement */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800/70 p-1 rounded-2xl border border-slate-200/70 dark:border-slate-800 text-xs font-semibold print:hidden">
          <button
            type="button"
            onClick={() => setActiveTab('PAYMENTS')}
            className={`flex-1 py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'PAYMENTS'
                ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Payments ({paymentHistory.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('STATEMENT')}
            className={`flex-1 py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'STATEMENT'
                ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Statement</span>
          </button>
        </div>

        {/* PAYMENT RECORDS LIST CARD */}
        {activeTab === 'PAYMENTS' && (
          <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-800/80 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-3">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Payment History
              </h4>
              <div className="text-right">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Paid</span>
                <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                  KES {currentPaid.toLocaleString()}
                </span>
              </div>
            </div>

            {paymentHistory.length > 0 ? (
              <div className="space-y-2.5">
                {paymentHistory.map((pm, idx) => {
                  const methodLabel = pm.payment_method || 'MPESA';
                  const dateStr = pm.payment_date
                    ? new Date(pm.payment_date).toLocaleDateString('en-KE', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : formattedMonth;

                  return (
                    <div
                      key={pm.id || idx}
                      className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-3 shadow-xs hover:border-sky-200 dark:hover:border-sky-900/50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase">
                              {methodLabel}
                            </span>
                            {pm.reference && (
                              <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-400 truncate">
                                Ref: {pm.reference}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400 block mt-0.5">
                            {dateStr}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white block">
                            KES {Number(pm.amount || 0).toLocaleString()}
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                            COMPLETED ✓
                          </span>
                        </div>

                        {pm.id && (
                          deleteConfirmId === pm.id ? (
                            <div className="flex items-center gap-1 animate-fade-in bg-rose-50 dark:bg-rose-950/60 p-1 rounded-xl border border-rose-200 dark:border-rose-900/50">
                              <button
                                type="button"
                                onClick={() => handleDeletePayment(pm.id)}
                                disabled={deletingPaymentId === pm.id}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold transition-all disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                              >
                                {deletingPaymentId === pm.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  'Delete'
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(null)}
                                className="px-1.5 py-1 text-[10px] font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(pm.id)}
                              title="Delete payment record"
                              className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors border border-transparent hover:border-rose-200 dark:hover:border-rose-900/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                <div className="w-9 h-9 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 mx-auto flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  No payments recorded.
                </p>
                {!showPaymentForm && tenantId && (
                  <button
                    type="button"
                    onClick={() => {
                      setInputAmount(netBalanceWithArrears > 0 ? netBalanceWithArrears : totalPayableWithArrears);
                      setShowPaymentForm(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    <span>Record Payment</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* MINIMAL INVOICE STATEMENT CONTAINER */}
        {activeTab === 'STATEMENT' && (
          <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-800/80 space-y-4 print:bg-white print:border-slate-300">
            {/* Statement Header */}
            <div className="flex items-start justify-between border-b border-slate-200/60 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-sky-600" />
                  {activePropName.toUpperCase()}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Unit {unitNumber} {unitType ? `• ${formatUnitTypeFull(unitType)}` : ''} • {displayTenant}
                </p>
              </div>

              <div className="text-right">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                  {formattedMonth}
                </span>
                <span className="text-[10px] text-slate-400 block font-mono mt-0.5">
                  INV-{year}-{unitNumber}
                </span>
              </div>
            </div>

            {/* Itemized Financial Breakdown */}
            <div className="space-y-4 text-xs">
              {/* 1. Current Month Charges */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase block">
                  Current Month ({formattedMonth})
                </span>

                <div className="space-y-1.5 text-slate-700 dark:text-slate-300">
                  {itemizedCharges.length > 0 ? (
                    itemizedCharges.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-center py-0.5">
                        <span className="text-slate-600 dark:text-slate-400">{item.label}</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          KES {item.amount.toLocaleString()}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-slate-600 dark:text-slate-400">Rent</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        KES {currentMonthBilledTotal.toLocaleString()}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-2 border-t border-slate-200/50 dark:border-slate-800/60 font-semibold text-slate-900 dark:text-white">
                    <span className="text-slate-500 dark:text-slate-400">Total Billed ({formattedMonth})</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      KES {currentMonthBilledTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. Arrears Section */}
              <div className="pt-3 border-t border-slate-200/60 dark:border-slate-800 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase">
                    Arrears
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    KES {previousArrears.toLocaleString()}
                  </span>
                </div>

                {previousArrears > 0 && priorMonths && priorMonths.length > 0 ? (
                  <div className="space-y-1.5 text-[11px]">
                    {priorMonths.map((pm) => {
                      const yr = pm.period ? pm.period.split('-')[0] : year;
                      const isPartialPrior = pm.paid && pm.paid > 0 && pm.billed && pm.billed > pm.paid;

                      const waterB = pm.bills?.find((b) => b.bill_type === 'WATER');
                      const garbageB = pm.bills?.find((b) => b.bill_type === 'GARBAGE');
                      const rentB = pm.bills?.find((b) => b.bill_type === 'RENT');

                      const waterA = waterB ? Number(waterB.amount) || 0 : 0;
                      const garbageA = garbageB ? Number(garbageB.amount) || 0 : (garbageAmount || 300);
                      let rentA = rentB ? Number(rentB.amount) || 0 : Math.max(0, pm.balance - waterA);

                      if (rentB && !garbageB && rentA > garbageA) {
                        rentA = rentA - garbageA;
                      }

                      const itemizedParts: Array<{ label: string; amount: number }> = [];
                      if (!isPartialPrior) {
                        if (rentA > 0) itemizedParts.push({ label: 'Rent', amount: rentA });
                        if (garbageA > 0 && (pm.balance >= garbageA || rentA > 0)) itemizedParts.push({ label: 'Garbage', amount: garbageA });
                        if (waterA > 0) itemizedParts.push({ label: 'Water', amount: waterA });
                      }

                      return (
                        <div key={pm.period} className="space-y-0.5 py-1 border-b border-slate-200/40 dark:border-slate-800/40 last:border-0">
                          <div className="flex justify-between items-center text-slate-700 dark:text-slate-300">
                            <span>{pm.monthName} {yr} Arrears</span>
                            <span className="font-semibold text-slate-900 dark:text-white">KES {pm.balance.toLocaleString()}</span>
                          </div>
                          {isPartialPrior && (
                            <div className="text-[11px] text-slate-400 italic">
                              Paid KES {(pm.paid ?? 0).toLocaleString()} of KES {(pm.billed ?? 0).toLocaleString()} billed
                            </div>
                          )}
                          {!isPartialPrior && itemizedParts.length > 0 && (
                            <div className="pl-2 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {itemizedParts.map((part, pIdx) => (
                                <div key={pIdx} className="flex justify-between items-center">
                                  <span>• {part.label}</span>
                                  <span className="font-medium text-slate-700 dark:text-slate-300">
                                    KES {part.amount.toLocaleString()}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : previousArrears > 0 ? (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex justify-between items-center">
                    <span>Prior Unpaid Arrears Balance</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">KES {previousArrears.toLocaleString()}</span>
                  </div>
                ) : null}
              </div>

              {/* 3. Carry Forward Credit Section */}
              <div className="pt-2.5 border-t border-slate-200/60 dark:border-slate-800 flex justify-between items-center">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase">
                  Carry Forward Credit
                </span>
                <span
                  className={`font-semibold ${
                    carriedCredit > 0 || creditApplied > 0 || overpaidCredit > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500 font-normal'
                  }`}
                >
                  {carriedCredit > 0 && creditApplied > 0
                    ? `+KES ${carriedCredit.toLocaleString()} (${creditApplied.toLocaleString()} applied)`
                    : carriedCredit > 0
                    ? `+KES ${carriedCredit.toLocaleString()}`
                    : creditApplied > 0
                    ? `-KES ${creditApplied.toLocaleString()} (Applied)`
                    : overpaidCredit > 0
                    ? `+KES ${overpaidCredit.toLocaleString()}`
                    : 'KES 0'}
                </span>
              </div>

              {/* 4. TOTAL DUE Modern Pill Box */}
              <div className="pt-2">
                <div className="p-3.5 rounded-xl bg-sky-500/10 dark:bg-sky-500/15 border border-sky-500/20 flex items-center justify-between">
                  <span className="font-bold text-sky-700 dark:text-sky-300 text-xs tracking-wider uppercase">
                    TOTAL DUE
                  </span>
                  <span className="text-xl font-extrabold text-sky-600 dark:text-sky-400">
                    KES {totalPayableWithArrears.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* 5. Payment Instructions Section */}
              {paymentMethods && paymentMethods.length > 0 && (
                <div className="pt-3 border-t border-slate-200/60 dark:border-slate-800 space-y-2">
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase block">
                    Payment Channels / Instructions
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {paymentMethods.map((pm) => {
                      let acct = pm.accountNumber;
                      if (acct && (acct.toLowerCase().includes('unit no') || acct.toLowerCase().includes('e.g.'))) {
                        acct = `Unit ${unitNumber}`;
                      } else if (!acct && pm.category === 'MPESA_PAYBILL') {
                        acct = `Unit ${unitNumber}`;
                      }

                      return (
                        <div
                          key={pm.id}
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {pm.name}
                            </span>
                            {pm.isDefault && (
                              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                Primary
                              </span>
                            )}
                          </div>

                          {pm.bankName && (
                            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <span>Bank:</span>
                              <span className="font-medium text-slate-800 dark:text-slate-200">{pm.bankName}</span>
                            </div>
                          )}

                          {pm.businessNumber && (
                            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <span>
                                {pm.category === 'BANK'
                                  ? 'Paybill:'
                                  : pm.category === 'MPESA_PAYBILL'
                                  ? 'Paybill:'
                                  : pm.category === 'MPESA_TILL'
                                  ? 'Till:'
                                  : 'Number:'}
                              </span>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {pm.businessNumber}
                              </span>
                            </div>
                          )}

                          {acct && (
                            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <span>{pm.category === 'BANK' ? 'Account:' : 'Account Ref:'}</span>
                              <span className="font-medium text-slate-900 dark:text-white">{acct}</span>
                            </div>
                          )}

                          {pm.accountName && (
                            <div className="flex justify-between text-[11px] text-slate-400 dark:text-slate-500">
                              <span>Payee:</span>
                              <span className="truncate max-w-[140px]">{pm.accountName}</span>
                            </div>
                          )}

                          {pm.instructions && (
                            <div className="pt-0.5 text-[10px] text-slate-400 dark:text-slate-500 italic">
                              {pm.instructions}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* DISPATCH ACTION BUTTONS (Available when viewing statement tab) */}
        {activeTab === 'STATEMENT' && (
          <div className="space-y-3 print:hidden">
            {/* WhatsApp & SMS Recipient Phone Bar */}
            <div className="p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/50 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Recipient Phone (WhatsApp & SMS):
                  </span>
                </div>
                {formattedWhatsappNumber ? (
                  <span className="text-[11px] font-mono font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/80 px-2.5 py-0.5 rounded-lg shrink-0">
                    wa.me/{formattedWhatsappNumber}
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/80 px-2.5 py-0.5 rounded-lg shrink-0">
                    No Number Set
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="Enter tenant phone (e.g. 0708012026 or +254708012026)"
                  className="w-full px-3 py-1.5 text-xs font-semibold rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
                />
              </div>
            </div>

            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              Dispatch Statement via:
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* WhatsApp */}
              <a
                href={whatsappUrl}
                target={formattedWhatsappNumber ? "_blank" : "_self"}
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!formattedWhatsappNumber) {
                    e.preventDefault();
                    alert('Please enter a valid recipient phone number before dispatching to WhatsApp.');
                  }
                }}
                className={`flex items-center justify-center gap-1.5 p-2.5 rounded-xl text-white text-xs font-semibold shadow-sm transition-all cursor-pointer text-center active:scale-95 ${
                  formattedWhatsappNumber
                    ? 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                    : 'bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-75'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>

              {/* SMS */}
              <a
                href={smsUrl}
                className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer text-center active:scale-95"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>SMS</span>
              </a>

              {/* Email */}
              <a
                href={mailtoUrl}
                className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer text-center active:scale-95"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email</span>
              </a>

              {/* Print / PDF */}
              <button
                type="button"
                onClick={handlePrint}
                className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-all cursor-pointer text-center active:scale-95"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyText}
              className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-4 h-4 text-slate-400" />}
              <span>{copied ? 'Invoice Text Copied to Clipboard!' : 'Copy Formatted Text Statement'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
