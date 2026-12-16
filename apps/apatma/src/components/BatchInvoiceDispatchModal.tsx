'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Printer,
  MessageSquare,
  Phone,
  Mail,
  Check,
  Copy,
  Building2,
  Receipt,
  Users,
  AlertCircle,
  CheckSquare,
  Square,
  Sparkles,
} from 'lucide-react';
import { SearchInput } from './SearchInput';
import { UnitYearLedgerRow, MonthBill, MONTH_NAMES, generateStatementTextMessage } from '../lib/ledgerService';
import { formatUnitTypeFull, formatWhatsAppNumber } from '../lib/formatters';
import { AppSettings, getEffectiveUtilities } from '../lib/settingsService';
import { supabase } from '../lib/supabase';
import { WhatsAppIcon, TextSmsIcon, GmailIcon } from './icons/BrandIcons';

interface BatchInvoiceDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  rows: UnitYearLedgerRow[];
  year: number;
  initialMonthIndex?: number;
  appSettings: AppSettings;
  propertyName?: string;
}

export const BatchInvoiceDispatchModal: React.FC<BatchInvoiceDispatchModalProps> = ({
  isOpen,
  onClose,
  rows,
  year,
  initialMonthIndex = new Date().getMonth(),
  appSettings,
  propertyName,
}) => {
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(initialMonthIndex);
  const [activePropName, setActivePropName] = useState<string>(propertyName || 'My Property');

  useEffect(() => {
    const now = new Date();
    const isFuture = year > now.getFullYear() || (year === now.getFullYear() && initialMonthIndex > now.getMonth());
    if (isFuture) {
      setSelectedMonthIndex(now.getMonth());
    } else {
      setSelectedMonthIndex(initialMonthIndex);
    }
  }, [initialMonthIndex, year]);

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
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<string>>(() => {
    // Select occupied units with tenants by default
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.tenantId && r.tenantName) set.add(r.unitId);
    });
    return set;
  });
  const [copiedBatch, setCopiedBatch] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');

  const activeMonthName = MONTH_NAMES[selectedMonthIndex];
  const activePeriod = `${year}-${String(selectedMonthIndex + 1).padStart(2, '0')}`;

  // Auto-populate selected units when modal opens or rows update
  React.useEffect(() => {
    if (isOpen && rows.length > 0) {
      const set = new Set<string>();
      rows.forEach((r) => {
        if (r.tenantId && r.tenantName) set.add(r.unitId);
      });
      setSelectedUnitIds(set);
    }
  }, [isOpen, rows]);

  // Filter occupied units
  const occupiedRows = useMemo(() => {
    return rows.filter((r) => Boolean(r.tenantName));
  }, [rows]);

  const filteredRows = useMemo(() => {
    if (!searchFilter.trim()) return occupiedRows;
    const q = searchFilter.toLowerCase();
    return occupiedRows.filter(
      (r) =>
        r.unitNumber.toLowerCase().includes(q) ||
        (r.tenantName && r.tenantName.toLowerCase().includes(q))
    );
  }, [occupiedRows, searchFilter]);

  if (!isOpen) return null;

  const toggleSelectAll = () => {
    if (selectedUnitIds.size === occupiedRows.length) {
      setSelectedUnitIds(new Set());
    } else {
      const set = new Set<string>();
      occupiedRows.forEach((r) => set.add(r.unitId));
      setSelectedUnitIds(set);
    }
  };

  const toggleSelectUnit = (unitId: string) => {
    setSelectedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  };

  // Helper to generate full invoice text for a specific unit row & month
  const generateInvoiceDataForRow = (row: UnitYearLedgerRow) => {
    const month = row.months[selectedMonthIndex] || row.months[0];
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIndex = now.getMonth();
    const isFutureMonth = year > currentYear || (year === currentYear && selectedMonthIndex > currentMonthIndex);

    // Deduplicate current month water bills
    let seenWater = false;
    const cleanBills: MonthBill[] = [];
    for (const b of month.bills || []) {
      if (b.bill_type === 'WATER') {
        if (seenWater) continue;
        seenWater = true;
      }
      cleanBills.push(b);
    }
    const hasActualBills = cleanBills.some((b) => {
      const amt = Number(b.amount) || 0;
      const currR = Number(b.current_reading) || 0;
      const cons = Number(b.consumption) || 0;
      return amt > 0 || currR > 0 || cons > 0;
    });

    const priorMonths = row.months.filter(
      (m) => m.monthIndex < selectedMonthIndex && m.balance > 0
    );
    const previousArrears = (isFutureMonth && !hasActualBills)
      ? 0
      : priorMonths.reduce((acc, m) => acc + m.balance, 0);

    const waterBill = cleanBills.find((b) => b.bill_type === 'WATER');
    const garbageBill = cleanBills.find((b) => b.bill_type === 'GARBAGE');
    const rentBill = cleanBills.find((b) => b.bill_type === 'RENT');
    const otherBills = cleanBills.filter(
      (b) => !['RENT', 'GARBAGE', 'WATER'].includes(b.bill_type)
    );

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
      : Number(row.garbageAmount) || appSettings.defaultGarbageFee || 200;

    const allUtils = getEffectiveUtilities(appSettings);
    const customItems: Array<{ bill_type: string; label: string; amount: number; description?: string }> = [];
    let customFixedSum = 0;

    allUtils.forEach((u) => {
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
          description: explicitBill.description || `${u.name} fee`,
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

    const unmatchedOtherBills = otherBills.filter((b) => {
      return !allUtils.some(
        (u) =>
          b.bill_type.toLowerCase() === u.name.toLowerCase() ||
          b.description?.toLowerCase().includes(u.name.toLowerCase())
      );
    });

    const otherBillsSum = unmatchedOtherBills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);

    let rentAmt = Number(row.rentAmount) > 0
      ? Number(row.rentAmount)
      : (rentBill ? Number(rentBill.amount) || 0 : Math.max(0, month.billed - garbageAmt - waterAmt - customFixedSum - otherBillsSum));

    const itemizedCurrent: Array<{ bill_type: string; label: string; amount: number; description?: string }> = [];

    if (rentAmt > 0 || rentBill) {
      itemizedCurrent.push({
        bill_type: 'RENT',
        label: 'Rent',
        amount: rentAmt,
        description: rentBill?.description || 'Rent',
      });
    }

    if (garbageAmt > 0 || garbageBill) {
      itemizedCurrent.push({
        bill_type: 'GARBAGE',
        label: 'Garbage Bill',
        amount: garbageAmt,
        description: garbageBill?.description || 'Garbage Bill',
      });
    }

    if (waterAmt > 0 || waterBill) {
      itemizedCurrent.push({
        bill_type: 'WATER',
        label: 'Water Consumption',
        amount: waterAmt,
        description:
          waterBill?.description ||
          (waterAmt === 0 ? 'No water consumption logged' : 'Metered water consumption bill'),
      });
    }

    customItems.forEach((ci) => {
      itemizedCurrent.push(ci);
    });

    unmatchedOtherBills.forEach((b) => {
      itemizedCurrent.push({
        bill_type: b.bill_type,
        label: b.bill_type,
        amount: Number(b.amount) || 0,
        description: b.description || undefined,
      });
    });

    const totalPayableWithArrears = month.billed + previousArrears;
    const netBalanceWithArrears = Math.max(0, totalPayableWithArrears - month.paid);
    const isPaid = netBalanceWithArrears === 0 && totalPayableWithArrears > 0;
    const isPartial = netBalanceWithArrears > 0 && month.paid > 0;

    // Prior arrears formatted text lines
    const priorArrearsText =
      priorMonths.length > 0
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

    const textMessage = generateStatementTextMessage({
      propertyName: activePropName,
      monthName: activeMonthName,
      year,
      unitNumber: row.unitNumber,
      unitType: row.unitType,
      tenantName: row.tenantName,
      itemizedCharges: itemizedCurrent,
      currentMonthBilled: month.billed,
      previousArrears,
      priorArrearsBreakdownText: priorArrearsText,
      creditApplied: month.creditApplied || 0,
      overpaidCredit: month.overpaid || 0,
      carriedCredit: month.carriedCredit || 0,
      totalPayable: totalPayableWithArrears,
      totalPaid: month.paid,
      remainingBalance: netBalanceWithArrears,
      isPaid,
      isPartial,
      paymentMethods: appSettings?.paymentMethods,
      tenantId: row.tenantId,
      unitId: row.unitId,
      propertyId: (month.bills?.[0] as any)?.property_id,
      monthsData: row.months,
    });

    const cleanPhone = formatWhatsAppNumber(row.tenantPhone || row.tenantWhatsapp);
    const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(textMessage)}` : '#';
    const smsUrl = cleanPhone ? `sms:${cleanPhone}?body=${encodeURIComponent(textMessage)}` : '#';
    const emailSubject = `${activePropName} Monthly Rent & Billing Statement - Unit ${row.unitNumber} (${activeMonthName} ${year})`;
    const mailtoUrl = `mailto:${row.tenantEmail || ''}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(textMessage)}`;

    return {
      row,
      month,
      priorMonths,
      previousArrears,
      itemizedCurrent,
      totalPayableWithArrears,
      netBalanceWithArrears,
      isPaid,
      isPartial,
      textMessage,
      whatsappUrl,
      smsUrl,
      mailtoUrl,
    };
  };

  const selectedData = occupiedRows
    .filter((r) => selectedUnitIds.has(r.unitId))
    .map((r) => generateInvoiceDataForRow(r));

  const totalSelectedBilled = selectedData.reduce((sum, d) => sum + d.month.billed, 0);
  const totalSelectedArrears = selectedData.reduce((sum, d) => sum + d.previousArrears, 0);
  const totalSelectedPayable = selectedData.reduce((sum, d) => sum + d.totalPayableWithArrears, 0);

  const handleCopyAllStatements = () => {
    const fullText = selectedData
      .map(
        (d, idx) =>
          `========================================\nINVOICE ${idx + 1} OF ${selectedData.length} — UNIT ${d.row.unitNumber}\n========================================\n${d.textMessage}`
      )
      .join('\n\n');

    navigator.clipboard.writeText(fullText);
    setCopiedBatch(true);
    setTimeout(() => setCopiedBatch(false), 2500);
  };

  const handlePrintAllSelected = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md animate-fade-in print:p-0 print:bg-white"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 shadow-2xl print:shadow-none print:border-none print:w-full print:max-w-none print:overflow-visible">
        {/* MODAL HEADER (Hidden when printing) */}
        <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-4 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-md">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Batch Monthly Invoice Dispatcher</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                  {activeMonthName} {year}
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Dispatch monthly statements to all resident tenants or generate a consolidated PDF
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* CONTROLS BAR: Month Selector, Search, Stats (Hidden when printing) */}
        <div className="space-y-3 print:hidden">
          {/* Billing Month Selector Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-none">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0 mr-1">
              Select Month:
            </span>
            {MONTH_NAMES.map((m, idx) => {
              const now = new Date();
              const isFuture = year > now.getFullYear() || (year === now.getFullYear() && idx > now.getMonth());
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => !isFuture && setSelectedMonthIndex(idx)}
                  disabled={isFuture}
                  title={isFuture ? 'Coming months cannot be generated or dispatched in advance' : `${m} ${year}`}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all shrink-0 ${
                    isFuture
                      ? 'border-slate-200 dark:border-slate-800 text-slate-300 dark:text-slate-600 bg-slate-50 dark:bg-slate-900/30 cursor-not-allowed opacity-40'
                      : selectedMonthIndex === idx
                      ? 'bg-sky-600 text-white border-sky-600 shadow-md cursor-pointer'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                  }`}
                >
                  {m} {year}
                </button>
              );
            })}
          </div>

          {/* Quick Metrics Bar */}
          <div className="p-4 rounded-2xl bg-slate-900 text-white border border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center shadow-lg">
            <div>
              <span className="text-[10px] text-slate-400 block font-bold uppercase">Selected Tenants</span>
              <strong className="text-sm font-black text-white flex items-center justify-center gap-1">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                {selectedUnitIds.size} of {occupiedRows.length}
              </strong>
            </div>

            <div>
              <span className="text-[10px] text-slate-400 block font-bold uppercase">Month Billed</span>
              <strong className="text-sm font-black text-white">
                KES {totalSelectedBilled.toLocaleString()}
              </strong>
            </div>

            <div>
              <span className="text-[10px] text-amber-400 block font-bold uppercase">Prior Arrears</span>
              <strong className="text-sm font-black text-amber-400">
                KES {totalSelectedArrears.toLocaleString()}
              </strong>
            </div>

            <div>
              <span className="text-[10px] text-emerald-400 block font-bold uppercase">Total Payable</span>
              <strong className="text-sm font-black text-emerald-400">
                KES {totalSelectedPayable.toLocaleString()}
              </strong>
            </div>
          </div>

          {/* Action Tools & Filter: Search on Left, All Buttons on Right */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            {/* Left: Search Box */}
            <SearchInput
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              wrapperClassName="w-full sm:w-56 shrink-0"
            />

            {/* Right: Select All, Print & Copy Action Buttons */}
            <div className="flex items-center gap-2 flex-wrap justify-end">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {selectedUnitIds.size === occupiedRows.length ? (
                  <CheckSquare className="w-4 h-4 text-sky-500" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                <span>Select All ({occupiedRows.length})</span>
              </button>
              <button
                type="button"
                onClick={handlePrintAllSelected}
                disabled={selectedUnitIds.size === 0}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4 text-sky-400" />
                <span>Print Selected ({selectedUnitIds.size})</span>
              </button>

              <button
                type="button"
                onClick={handleCopyAllStatements}
                disabled={selectedUnitIds.size === 0}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer disabled:opacity-50"
              >
                {copiedBatch ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                <span>{copiedBatch ? 'Copied Batch Text!' : 'Copy Batch Statements'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* TENANTS DISPATCH QUEUE LIST (Screen View) */}
        <div className="space-y-3 print:hidden max-h-[420px] overflow-y-auto pr-1">
          {filteredRows.map((row) => {
            const isSelected = selectedUnitIds.has(row.unitId);
            const data = generateInvoiceDataForRow(row);

            return (
              <div
                key={row.unitId}
                className={`p-4 rounded-2xl border transition-all ${
                  isSelected
                    ? 'bg-slate-50 dark:bg-slate-950 border-sky-500/40 shadow-sm'
                    : 'bg-white/40 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-60'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleSelectUnit(row.unitId)}
                      className="cursor-pointer text-sky-500"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-5 h-5 text-sky-500" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400" />
                      )}
                    </button>

                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="text-sm font-bold text-slate-900 dark:text-white">
                          Unit {row.unitNumber}
                        </strong>
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          ({row.tenantName})
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                            data.isPaid
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              : data.isPartial
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                              : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {data.isPaid ? 'PAID' : data.isPartial ? 'PARTIAL' : 'UNPAID'}
                        </span>
                      </div>

                      {/* Financial breakdown preview */}
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                        <span>Month Billed: <strong>KES {data.month.billed.toLocaleString()}</strong></span>
                        <span>•</span>
                        {data.previousArrears > 0 && (
                          <>
                            <span className="text-amber-600 dark:text-amber-400">
                              Prior Arrears: <strong>KES {data.previousArrears.toLocaleString()}</strong>
                            </span>
                            <span>•</span>
                          </>
                        )}
                        <span className="text-slate-900 dark:text-white font-extrabold">
                          Total Payable: KES {data.totalPayableWithArrears.toLocaleString()}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Individual Dispatch Actions */}
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <a
                      href={data.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                      title="Send WhatsApp Invoice to Tenant"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>

                    <a
                      href={data.smsUrl}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                      title="Send SMS Invoice to Tenant"
                    >
                      <TextSmsIcon className="w-3.5 h-3.5" />
                      <span>SMS</span>
                    </a>

                    <a
                      href={data.mailtoUrl}
                      onClick={(e) => {
                        if (!data.row.tenantEmail) {
                          e.preventDefault();
                          alert(`No email address recorded for ${data.row.tenantName || data.row.unitNumber}`);
                        }
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                      title="Send Gmail Invoice to Tenant"
                    >
                      <GmailIcon className="w-3.5 h-3.5" />
                      <span>Gmail</span>
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* PRINT-ONLY CONSOLIDATED MULTI-PAGE PDF LAYOUT */}
        <div className="hidden print:block space-y-8">
          {selectedData.map((data, pageIdx) => (
            <div
              key={data.row.unitId}
              className="p-8 bg-white border border-slate-300 rounded-2xl space-y-6 page-break-after-always"
              style={{ pageBreakAfter: 'always', breakAfter: 'page' }}
            >
              {/* Printable Invoice Header */}
              <div className="flex items-start justify-between border-b border-slate-300 pb-4">
                <div>
                  <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                    {activePropName.toUpperCase()}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Official Resident Monthly Billing Statement
                  </p>
                </div>

                <div className="text-right">
                  <span className="text-sm font-bold text-slate-900 block">
                    {activeMonthName} {year}
                  </span>
                  <span className="text-xs text-slate-400 block font-mono">
                    INV-{year}-{data.row.unitNumber}
                  </span>
                </div>
              </div>

              {/* Resident & Unit Info */}
              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">
                    Unit Details
                  </span>
                  <strong className="text-slate-900 font-bold text-base block">
                    Unit {data.row.unitNumber}
                  </strong>
                  {data.row.unitType && (
                    <p className="text-xs text-slate-600">{formatUnitTypeFull(data.row.unitType)}</p>
                  )}
                  <p className="text-xs text-slate-500 font-semibold">{data.row.floorNumber}</p>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">
                    Resident Tenant
                  </span>
                  <strong className="text-slate-900 font-bold text-base block">
                    {data.row.tenantName}
                  </strong>
                  {data.row.tenantPhone && (
                    <p className="text-xs text-slate-600 font-mono">{data.row.tenantPhone}</p>
                  )}
                  {data.row.tenantEmail && <p className="text-xs text-slate-500">{data.row.tenantEmail}</p>}
                </div>
              </div>

              {/* Monthly Charges Itemization Table */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 uppercase block">
                  Current Month Itemized Charges ({activeMonthName} {year}):
                </span>

                <table className="w-full text-xs border-separate border-spacing-0 border border-slate-300">
                  <thead className="sticky top-0 z-10 shadow-xs">
                    <tr className="bg-slate-100 text-slate-700 font-bold text-left border-b border-slate-300">
                      <th className="sticky top-0 z-10 bg-slate-100 py-2.5 px-3 border-r border-b border-slate-300">Charge Description</th>
                      <th className="sticky top-0 z-10 bg-slate-100 py-2.5 px-3 border-b border-slate-300 text-right">Amount (KES)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.itemizedCurrent.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-3 border-r border-slate-200">
                          <strong className="font-bold text-slate-900 block">{item.bill_type} ({item.label})</strong>
                          {item.description && (
                            <span className="text-[11px] text-slate-500 block">{item.description}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">
                          KES {item.amount.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Previous Arrears Breakdown */}
              {data.previousArrears > 0 && (
                <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-amber-200 pb-2">
                    <span className="font-bold text-amber-900">
                      Previous Unpaid Arrears Breakdown:
                    </span>
                    <strong className="font-extrabold text-amber-900 text-sm">
                      KES {data.previousArrears.toLocaleString()}
                    </strong>
                  </div>

                  {data.priorMonths.length > 0 ? (
                    <div className="divide-y divide-amber-200 pt-1">
                      {data.priorMonths.map((pm) => {
                        const yr = pm.period ? pm.period.split('-')[0] : year;
                        const mLabel = `${pm.monthName} ${yr}`;

                        const wB = pm.bills?.find((b) => b.bill_type === 'WATER');
                        const gB = pm.bills?.find((b) => b.bill_type === 'GARBAGE');
                        const rB = pm.bills?.find((b) => b.bill_type === 'RENT');

                        const wA = wB ? Number(wB.amount) || 0 : 0;
                        const gA = gB ? Number(gB.amount) || 0 : Number(data.row.garbageAmount) || 200;
                        let rA = rB ? Number(rB.amount) || 0 : Math.max(0, pm.balance - wA);
                        if (rB && !gB && rA > gA) rA = rA - gA;

                        const parts: string[] = [];
                        if (rA > 0) parts.push(`Rent: KES ${rA.toLocaleString()}`);
                        if (gA > 0 && (pm.balance >= gA || rA > 0)) parts.push(`Garbage: KES ${gA.toLocaleString()}`);
                        if (wA > 0) parts.push(`Water: KES ${wA.toLocaleString()}`);

                        return (
                          <div key={pm.period} className="py-2 flex items-center justify-between">
                            <div>
                              <strong className="font-bold text-slate-900 block">• {mLabel} Arrears</strong>
                              <span className="text-[11px] text-amber-900 block font-medium">
                                Breakdown: {parts.join(' • ')}
                              </span>
                            </div>
                            <span className="font-extrabold text-amber-900">
                              KES {pm.balance.toLocaleString()}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-800">
                      Uncollected arrears carried forward from prior billing periods.
                    </p>
                  )}
                </div>
              )}

              {/* Financial Totals Summary */}
              <div className="p-4 rounded-xl bg-slate-900 text-white grid grid-cols-4 gap-2 text-center text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block uppercase font-semibold">Current Billed</span>
                  <strong className="font-black text-sm text-white">KES {data.month.billed.toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-amber-400 block uppercase font-semibold">Prior Arrears</span>
                  <strong className="font-black text-sm text-amber-400">KES {data.previousArrears.toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-emerald-400 block uppercase font-semibold">Total Paid</span>
                  <strong className="font-black text-sm text-emerald-400">KES {data.month.paid.toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-300 block uppercase font-semibold">Net Arrears Due</span>
                  <strong className="font-black text-sm text-amber-400">KES {data.netBalanceWithArrears.toLocaleString()}</strong>
                </div>
              </div>

              {/* Payment Instructions */}
              {appSettings?.paymentMethods && appSettings.paymentMethods.length > 0 && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-2">
                  <strong className="font-bold text-slate-900 block uppercase text-[11px]">Payment Channels & Instructions:</strong>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {appSettings.paymentMethods.map((pm) => {
                      let acct = pm.accountNumber;
                      if (acct && (acct.toLowerCase().includes('unit no') || acct.toLowerCase().includes('e.g.'))) {
                        acct = `Unit ${data.row.unitNumber}`;
                      } else if (!acct && pm.category === 'MPESA_PAYBILL') {
                        acct = `Unit ${data.row.unitNumber}`;
                      }

                      return (
                        <div key={pm.id} className="p-2 rounded-lg bg-white border border-slate-200 text-xs space-y-0.5">
                          <div className="flex justify-between font-bold text-slate-900">
                            <span>{pm.name}</span>
                            {pm.isDefault && <span className="text-[10px] text-emerald-600 font-semibold">Primary</span>}
                          </div>
                          {pm.bankName && (
                            <div className="flex justify-between text-[11px] text-slate-600">
                              <span>Bank:</span>
                              <span className="font-semibold">{pm.bankName}</span>
                            </div>
                          )}
                          {pm.businessNumber && (
                            <div className="flex justify-between text-[11px] text-slate-600">
                              <span>
                                {pm.category === 'BANK'
                                  ? 'Paybill:'
                                  : pm.category === 'MPESA_PAYBILL'
                                  ? 'Paybill:'
                                  : pm.category === 'MPESA_TILL'
                                  ? 'Till:'
                                  : 'Number:'}
                              </span>
                              <span className="font-mono font-bold text-slate-900">{pm.businessNumber}</span>
                            </div>
                          )}
                          {acct && (
                            <div className="flex justify-between text-[11px] text-slate-600">
                              <span>{pm.category === 'BANK' ? 'Account:' : 'Account Ref:'}</span>
                              <span className="font-semibold text-slate-900">{acct}</span>
                            </div>
                          )}
                          {pm.accountName && (
                            <div className="flex justify-between text-[11px] text-slate-500">
                              <span>Payee:</span>
                              <span>{pm.accountName}</span>
                            </div>
                          )}
                          {pm.instructions && (
                            <div className="text-[10px] text-slate-500 italic pt-0.5">{pm.instructions}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-slate-500 text-[10px] pt-1">Thank you for your prompt payment!</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
