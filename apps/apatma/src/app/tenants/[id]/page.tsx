'use client';

import React, { useState, useEffect, useCallback, use } from 'react';
import Link from 'next/link';
import {
  Building,
  Phone,
  MessageSquare,
  DollarSign,
  RefreshCw,
  Edit3,
  ChevronDown,
  Droplets,
  Trash2,
  Zap,
  ShieldCheck,
  Receipt,
  CreditCard,
  Plus,
  FileText,
  Trash,
  Calendar,
  Sliders,
  Sun,
  Moon,
  Check,
} from 'lucide-react';
import { DynamicButton } from '../../../components/DynamicButton';
import { supabase } from '../../../lib/supabase';
import { Tenant, Unit, Property } from '../../../types/database';
import {
  getTenantYearLedger,
  updateMonthRecord,
  createBillItem,
  updateBillItem,
  deleteBillItem,
  isMonthBeforeMoveIn,
  MonthData,
  MonthBill,
  TenantYearLedger,
} from '../../../lib/ledgerService';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  getAppSettings,
  getDefaultRentForUnitType,
  getEffectiveUtilities,
} from '../../../lib/settingsService';
import { ToastContainer, ToastMessage } from '../../../components/Toast';
import { formatUnitType, formatWhatsAppNumber } from '../../../lib/formatters';
import { InvoiceDispatchModal } from '../../../components/InvoiceDispatchModal';
import { useTheme } from '../../../context/ThemeContext';
import { Navbar } from '../../../components/Navbar';
import { YearSelector } from '../../../components/YearSelector';
import { ExportShareMenu } from '../../../components/ExportShareMenu';
import { ExportReportOptions } from '../../../lib/exportService';
import { AppButton } from '../../../components/AppButton';
import { EditActionButton } from '../../../components/ActionButtons';

interface PageProps {
  params: Promise<{ id: string }>;
}

function formatCurrency(val: number) {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
    maximumFractionDigits: 0,
  }).format(val || 0);
}

export default function TenantDetailPage({ params }: PageProps) {
  const { isDark, toggleTheme } = useTheme();
  const resolvedParams = use(params);
  const tenantId = resolvedParams.id;

  const [year, setYear] = useState<number>(2026);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [property, setProperty] = useState<Property | null>(null);
  const [ledger, setLedger] = useState<TenantYearLedger | null>(null);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Current billing period (e.g. '2026-09')
  const currentPeriod = React.useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }, []);

  // Expanded dropdown state for each month: { '2026-01': true, ... }
  const [expandedPeriods, setExpandedPeriods] = useState<Record<string, boolean>>({});

  // Quick edit single month modal state
  const [activeEditMonth, setActiveEditMonth] = useState<MonthData | null>(null);
  const [modalPaid, setModalPaid] = useState<number>(0);
  const [modalBalance, setModalBalance] = useState<number>(0);

  // Invoice Dispatch Modal state
  const [activeInvoiceMonth, setActiveInvoiceMonth] = useState<MonthData | null>(null);

  // Helper to calculate exact financial totals for a month (using explicit DB bills or default fallbacks)
  // NOTE: Does NOT apply credit rollover — credit is computed in uiCreditRollover memo below.
  const calculateMonthFinancials = useCallback(
    (m: MonthData) => {
      const defaultRent = unit?.rent_amount || getDefaultRentForUnitType(unit?.unit_type, appSettings);
      const defaultGarbage = Number(unit?.garbage_amount) || appSettings.defaultGarbageFee;
      const defaultWaterRate = appSettings.defaultWaterRate;

      const rawBills = m.bills && m.bills.length > 0 ? m.bills : [];
      const deduplicatedBills: typeof rawBills = [];
      let seenWater = false;
      for (const b of rawBills) {
        if (b.bill_type === 'WATER') {
          if (seenWater) continue;
          seenWater = true;
        }
        // Normalize RENT bill to always dynamically use unit attached base rent
        let amt = Number(b.amount) || 0;
        if (b.bill_type === 'RENT' && defaultRent > 0) {
          amt = defaultRent;
        }
        // Auto-calculate WATER bill amount if meter readings exist
        if (b.bill_type === 'WATER') {
          if (b.current_reading !== undefined && b.current_reading !== null && b.previous_reading !== undefined && b.previous_reading !== null) {
            const prevR = Number(b.previous_reading) || 0;
            const currR = Number(b.current_reading) || 0;
            const rRate = Number(b.rate) || defaultWaterRate;
            amt = Math.max(0, currR - prevR) * rRate;
          }
        }
        deduplicatedBills.push({ ...b, amount: amt });
      }

      // Preserve default fallback cards for RENT, GARBAGE, and WATER if they are not explicitly in DB
      const hasRent = deduplicatedBills.some((b) => b.bill_type === 'RENT');
      const hasGarbage = deduplicatedBills.some((b) => b.bill_type === 'GARBAGE');
      const hasWater = deduplicatedBills.some((b) => b.bill_type === 'WATER');

      const finalBills: Array<{
        id?: string;
        bill_type: string;
        description?: string | null;
        amount: number;
        isDefaultFallback?: boolean;
        previous_reading?: number | null;
        current_reading?: number | null;
        consumption?: number | null;
        rate?: number | null;
      }> = [...deduplicatedBills];

      const isBeforeMoveIn = isMonthBeforeMoveIn(tenant?.move_in_date || tenant?.created_at, year, m.monthIndex);

      if (m.period <= currentPeriod && !isBeforeMoveIn) {
        if (!hasRent && defaultRent > 0) {
          finalBills.push({
            bill_type: 'RENT',
            description: `Monthly Base Rent (Default: ${formatCurrency(defaultRent)})`,
            amount: defaultRent,
            isDefaultFallback: true,
          });
        }
        if (!hasGarbage && defaultGarbage > 0) {
          finalBills.push({
            bill_type: 'GARBAGE',
            description: `Garbage Collection & Sanitation (Default: ${formatCurrency(defaultGarbage)})`,
            amount: defaultGarbage,
            isDefaultFallback: true,
          });
        }
        if (!hasWater) {
          finalBills.push({
            bill_type: 'WATER',
            description: `Water Consumption (Default Rate: ${formatCurrency(defaultWaterRate)}/unit)`,
            amount: 0,
            rate: defaultWaterRate,
            isDefaultFallback: true,
          });
        }

        // Include any configured custom utilities not explicitly in DB
        const effectiveUtils = getEffectiveUtilities(appSettings);
        effectiveUtils.forEach((u) => {
          const isGarbage = u.id === 'util_garbage' || u.name.toLowerCase().includes('garbage');
          const isWater = u.id === 'util_water' || u.name.toLowerCase().includes('water');
          if (isGarbage || isWater) return;

          const exists = deduplicatedBills.some(
            (b) =>
              b.bill_type.toLowerCase() === u.name.toLowerCase() ||
              b.description?.toLowerCase().includes(u.name.toLowerCase())
          );

          if (!exists) {
            finalBills.push({
              bill_type: u.name.toUpperCase().replace(/[^A-Z0-9]/g, '_'),
              description: `${u.name} (Default: ${formatCurrency(u.rate)}${u.type === 'metered' ? '/unit' : ''})`,
              amount: u.type === 'fixed' ? u.rate : 0,
              rate: u.type === 'metered' ? u.rate : null,
              isDefaultFallback: true,
            });
          }
        });
      }

      // Sort cards: RENT (1), GARBAGE (2), WATER (3), then other custom items
      const typeOrder: Record<string, number> = { RENT: 1, GARBAGE: 2, WATER: 3 };
      finalBills.sort((a, b) => (typeOrder[a.bill_type] || 99) - (typeOrder[b.bill_type] || 99));

      const displayBills = isBeforeMoveIn ? deduplicatedBills.filter((b: any) => !b.isDefaultFallback) : finalBills;
      const billed = displayBills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);
      const cashPaid = m.payments && m.payments.length > 0
        ? m.payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0)
        : Number(m.paid) || 0;

      return { displayBills, billed, cashPaid, isBeforeMoveIn };
    },
    [unit, appSettings, currentPeriod, tenant, year]
  );

  /**
   * Re-computes the entire credit rollover chain using the UI's billed amounts
   * (which include default garbage/water fallbacks). This keeps the credit values
   * perfectly consistent with what the UI shows — unlike the DB ledger which only
   * sums raw DB bill rows and misses default-fallback amounts.
   */
  const uiCreditRollover = React.useMemo(() => {
    const map: Record<
      string,
      {
        priorArrears: number;
        creditApplied: number;
        overpaid: number;
        carriedCredit: number;
        balance: number;
        totalDue: number;
      }
    > = {};
    if (!ledger) return map;

    let runningCredit = 0;
    let runningArrears = 0;

    for (const m of ledger.months) {
      const isBeforeMoveIn = isMonthBeforeMoveIn(tenant?.move_in_date || tenant?.created_at, year, m.monthIndex);
      if (isBeforeMoveIn) {
        map[m.period] = {
          priorArrears: 0,
          creditApplied: 0,
          overpaid: 0,
          carriedCredit: 0,
          balance: 0,
          totalDue: 0,
        };
        continue;
      }

      const { billed, cashPaid } = calculateMonthFinancials(m);

      const priorArrears = runningArrears;
      const creditFromPrev = runningCredit;

      // Total obligation for this month = prior arrears + current month billed
      const totalObligation = priorArrears + billed;

      // Effective payment available = cash paid this month + credit carried from previous months
      const effectivePayment = cashPaid + creditFromPrev;

      let balance = 0;
      let overpaid = 0;
      let creditApplied = 0;

      if (effectivePayment >= totalObligation) {
        // Paid in full (or overpaid)
        balance = 0;
        overpaid = effectivePayment - totalObligation;
        creditApplied = Math.min(billed, creditFromPrev);
        runningCredit = overpaid;
        runningArrears = 0;
      } else {
        // Partial or no payment
        balance = totalObligation - effectivePayment;
        overpaid = 0;
        creditApplied = Math.min(billed, creditFromPrev);
        runningCredit = 0;
        runningArrears = balance;
      }

      const totalDue = Math.max(0, totalObligation - creditFromPrev);

      map[m.period] = {
        priorArrears,
        creditApplied,
        overpaid,
        carriedCredit: runningCredit,
        balance,
        totalDue,
      };
    }
    return map;
  }, [ledger, calculateMonthFinancials, tenant, year]);

  const activePreviousArrears = React.useMemo(() => {
    if (!activeInvoiceMonth || !ledger) return 0;
    return ledger.months
      .filter(
        (m) =>
          m.monthIndex < activeInvoiceMonth.monthIndex &&
          !isMonthBeforeMoveIn(tenant?.move_in_date || tenant?.created_at, year, m.monthIndex)
      )
      .reduce((sum, m) => sum + (uiCreditRollover[m.period]?.balance ?? 0), 0);
  }, [activeInvoiceMonth, ledger, uiCreditRollover, tenant, year]);

  const activePriorMonths = React.useMemo(() => {
    if (!activeInvoiceMonth || !ledger) return [];
    return ledger.months
      .filter((m) => {
        if (m.monthIndex >= activeInvoiceMonth.monthIndex) return false;
        if (isMonthBeforeMoveIn(tenant?.move_in_date || tenant?.created_at, year, m.monthIndex)) return false;
        return (uiCreditRollover[m.period]?.balance ?? 0) > 0;
      })
      .map((m) => {
        const fin = calculateMonthFinancials(m);
        const uiCredit = uiCreditRollover[m.period] || { creditApplied: 0, balance: 0 };
        return {
          monthIndex: m.monthIndex,
          monthName: m.monthName,
          period: m.period,
          balance: uiCredit.balance,
          billed: fin.billed,
          paid: fin.cashPaid,
          bills: fin.displayBills as any,
        };
      });
  }, [activeInvoiceMonth, ledger, calculateMonthFinancials, uiCreditRollover]);

  // Add Itemized Bill Modal state
  const [activeAddBillMonth, setActiveAddBillMonth] = useState<MonthData | null>(null);
  const [billTypeInput, setBillTypeInput] = useState<string>('WATER');
  const [billAmountInput, setBillAmountInput] = useState<number>(0);
  const [billDescInput, setBillDescInput] = useState<string>('');
  const [prevReadingInput, setPrevReadingInput] = useState<string>('');
  const [currReadingInput, setCurrReadingInput] = useState<string>('');
  const [rateInput, setRateInput] = useState<string>('');

  // Edit Itemized Bill Modal state
  interface ActiveEditBillState {
    billId?: string | null;
    period: string;
    monthName: string;
    billType: string;
    amount: number;
    description: string;
    previousReading: string;
    currentReading: string;
    rate: string;
  }
  const [activeEditBill, setActiveEditBill] = useState<ActiveEditBillState | null>(null);

  const addToast = (type: 'success' | 'error' | 'info', title: string, message?: string) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    setToasts((prev) => [...prev, { id, type, title, message }]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const togglePeriodExpand = (period: string) => {
    setExpandedPeriods((prev) => ({
      ...prev,
      [period]: !prev[period],
    }));
  };

  // Load app settings
  useEffect(() => {
    getAppSettings().then((s) => setAppSettings(s));
  }, []);

  // 1. Fetch Tenant & Unit info
  const loadTenantData = useCallback(async () => {
    try {
      const { data: tData, error: tErr } = await supabase
        .from('tenants')
        .select('*')
        .eq('id', tenantId)
        .single();

      if (tErr || !tData) throw tErr || new Error('Tenant not found');
      setTenant(tData);

      if (tData.unit_id) {
        const { data: uData } = await supabase
          .from('units')
          .select('*, properties(*)')
          .eq('id', tData.unit_id)
          .single();

        if (uData) {
          setUnit(uData);
          if (uData.properties) setProperty(uData.properties);
        }
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      console.error('Error loading tenant data:', err);
      addToast('error', 'Failed to load tenant', e.message);
    }
  }, [tenantId]);

  // 2. Fetch Ledger for the selected year
  const loadLedger = useCallback(async () => {
    try {
      const data = await getTenantYearLedger(tenantId, year);
      setLedger(data);
    } catch (err: unknown) {
      const e = err as { message?: string };
      console.error('Error loading year ledger:', err);
      addToast('error', 'Error loading ledger', e.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId, year]);

  useEffect(() => {
    loadTenantData();
  }, [loadTenantData]);

  useEffect(() => {
    loadLedger();

    const handleSync = () => {
      loadLedger();
    };

    window.addEventListener('apatma_ledger_updated', handleSync);
    window.addEventListener('storage', handleSync);

    const channel = supabase
      .channel(`tenant_${tenantId}_realtime`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, handleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bills' }, handleSync)
      .subscribe();

    return () => {
      window.removeEventListener('apatma_ledger_updated', handleSync);
      window.removeEventListener('storage', handleSync);
      supabase.removeChannel(channel);
    };
  }, [loadLedger, tenantId]);

  // Quick single-month edit modal submit
  const handleSingleMonthSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !activeEditMonth) return;

    setSaving(true);
    try {
      await updateMonthRecord({
        tenantId: tenant.id,
        unitId: tenant.unit_id,
        organizationId: tenant.organization_id,
        propertyId: property?.id || unit?.property_id,
        period: activeEditMonth.period,
        paid: modalPaid,
        balance: modalBalance,
      });

      addToast(
        'success',
        `${activeEditMonth.monthName} ${year} Updated`,
        `Paid: KES ${modalPaid.toLocaleString()}, Arrears: KES ${modalBalance.toLocaleString()}`
      );
      setActiveEditMonth(null);
      await loadLedger();
    } catch (err: unknown) {
      const e = err as { message?: string };
      addToast('error', 'Update Failed', e.message);
    } finally {
      setSaving(false);
    }
  };

  // Add Custom Bill Item submit
  const handleAddBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !activeAddBillMonth) return;

    setSaving(true);
    try {
      await createBillItem({
        tenantId: tenant.id,
        unitId: tenant.unit_id,
        organizationId: tenant.organization_id,
        propertyId: property?.id || unit?.property_id,
        period: activeAddBillMonth.period,
        billType: billTypeInput,
        amount: billAmountInput,
        description: billDescInput || undefined,
        previousReading: prevReadingInput ? parseFloat(prevReadingInput) : undefined,
        currentReading: currReadingInput ? parseFloat(currReadingInput) : undefined,
        rate: rateInput ? parseFloat(rateInput) : undefined,
      });

      addToast(
        'success',
        `${billTypeInput} Bill Added`,
        `${billTypeInput} bill of KES ${billAmountInput.toLocaleString()} added for ${activeAddBillMonth.monthName} ${year}.`
      );
      setExpandedPeriods((prev) => ({ ...prev, [activeAddBillMonth.period]: true }));
      setActiveAddBillMonth(null);
      await loadLedger();
    } catch (err: unknown) {
      const e = err as { message?: string };
      addToast('error', 'Failed to add bill', e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBill = async (billId: string, period: string, typeName: string) => {
    try {
      await deleteBillItem(billId);
      addToast('info', 'Bill Removed', `${typeName} bill item deleted.`);
      await loadLedger();
    } catch (err: unknown) {
      const e = err as { message?: string };
      addToast('error', 'Failed to delete bill', e.message);
    }
  };

  const openEditBillModal = (
    m: MonthData,
    bill: {
      id?: string;
      bill_type: string;
      description?: string | null;
      amount: number;
      previous_reading?: number | null;
      current_reading?: number | null;
      rate?: number | null;
    }
  ) => {
    setActiveEditBill({
      billId: bill.id,
      period: m.period,
      monthName: m.monthName,
      billType: bill.bill_type,
      amount: bill.amount,
      description: bill.description || '',
      previousReading: bill.previous_reading !== undefined && bill.previous_reading !== null ? String(bill.previous_reading) : '',
      currentReading: bill.current_reading !== undefined && bill.current_reading !== null ? String(bill.current_reading) : '',
      rate: bill.rate !== undefined && bill.rate !== null ? String(bill.rate) : String(appSettings.defaultWaterRate || 150),
    });
  };

  const handleEditBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !activeEditBill) return;

    setSaving(true);
    try {
      await updateBillItem({
        billId: activeEditBill.billId,
        tenantId: tenant.id,
        unitId: tenant.unit_id,
        organizationId: tenant.organization_id,
        propertyId: property?.id || unit?.property_id,
        period: activeEditBill.period,
        billType: activeEditBill.billType,
        amount: activeEditBill.amount,
        description: activeEditBill.description || undefined,
        previousReading: activeEditBill.previousReading ? parseFloat(activeEditBill.previousReading) : undefined,
        currentReading: activeEditBill.currentReading ? parseFloat(activeEditBill.currentReading) : undefined,
        rate: activeEditBill.rate ? parseFloat(activeEditBill.rate) : undefined,
      });

      addToast(
        'success',
        `${activeEditBill.billType} Bill Updated`,
        `${activeEditBill.billType} bill updated to KES ${activeEditBill.amount.toLocaleString()} for ${activeEditBill.monthName} ${year}.`
      );
      setExpandedPeriods((prev) => ({ ...prev, [activeEditBill.period]: true }));
      setActiveEditBill(null);
      await loadLedger();
    } catch (err: unknown) {
      const e = err as { message?: string };
      addToast('error', 'Update Failed', e.message);
    } finally {
      setSaving(false);
    }
  };

  const openSingleMonthModal = (m: MonthData) => {
    const fin = calculateMonthFinancials(m);
    const uiCredit = uiCreditRollover[m.period] || { balance: 0 };
    setActiveEditMonth(m);
    setModalPaid(fin.cashPaid);
    setModalBalance(uiCredit.balance);
  };

  const openAddBillModal = (m: MonthData) => {
    setActiveAddBillMonth(m);
    setBillTypeInput('WATER');
    setRateInput(String(appSettings.defaultWaterRate || 150));
    setBillAmountInput(0);
    setBillDescInput('');
    setPrevReadingInput('');
    setCurrReadingInput('');
  };

  const getBillMeta = (type: string) => {
    const blackBadge = 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold';
    switch (type.toUpperCase()) {
      case 'RENT':
        return {
          label: 'Rent',
          icon: Building,
          badgeBg: blackBadge,
          iconBg: 'bg-gradient-to-br from-sky-500 to-indigo-600 text-white',
        };
      case 'WATER':
        return {
          label: 'Water Bill',
          icon: Droplets,
          badgeBg: blackBadge,
          iconBg: 'bg-gradient-to-br from-cyan-500 to-blue-600 text-white',
        };
      case 'GARBAGE':
        return {
          label: 'Garbage Fee',
          icon: Trash2,
          badgeBg: blackBadge,
          iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white',
        };
      case 'ELECTRICITY':
        return {
          label: 'Electricity',
          icon: Zap,
          badgeBg: blackBadge,
          iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white',
        };
      case 'SERVICE_CHARGE':
        return {
          label: 'Service Charge',
          icon: ShieldCheck,
          badgeBg: blackBadge,
          iconBg: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white',
        };
      default:
        return {
          label: type,
          icon: Receipt,
          badgeBg: blackBadge,
          iconBg: 'bg-slate-700 text-white',
        };
    }
  };

  // Calculate live dynamic totals based on ledger state
  const liveTotals = React.useMemo(() => {
    let billed = 0;
    let paid = 0;
    if (ledger?.months) {
      ledger.months.forEach((m) => {
        const fin = calculateMonthFinancials(m);
        paid += fin.cashPaid;
        billed += fin.billed;
      });
    }

    // Current total arrears is the net balance of the latest month in sequence (or total billed - total paid)
    const lastMonth = ledger?.months?.[ledger.months.length - 1];
    const balance = lastMonth && uiCreditRollover[lastMonth.period]
      ? uiCreditRollover[lastMonth.period].balance
      : Math.max(0, billed - paid);

    return { billed, paid, balance };
  }, [ledger, calculateMonthFinancials, uiCreditRollover]);

  // Universal Export & Share Options for Tenant Individual 12-Month Statement
  const tenantLedgerExportOptions: ExportReportOptions = React.useMemo(() => {
    const months = ledger?.months || [];
    const reportData = months.map((m) => {
      const isPrior = isMonthBeforeMoveIn(tenant?.move_in_date || tenant?.created_at, year, m.monthIndex);
      if (isPrior) {
        return {
          month: `${m.monthName} ${year}`,
          rent: 0,
          garbage: 0,
          water: 0,
          utilities: 0,
          billed: 0,
          credit_applied: 0,
          paid: 0,
          balance: 0,
          status: 'Prior to Tenancy',
        };
      }

      const { displayBills, billed, cashPaid } = calculateMonthFinancials(m);
      const rentBill = displayBills.find((b) => b.bill_type === 'RENT')?.amount || 0;
      const garbageBill = displayBills.find((b) => b.bill_type === 'GARBAGE')?.amount || 0;
      const waterBill = displayBills.find((b) => b.bill_type === 'WATER')?.amount || 0;
      const otherBills = displayBills
        .filter((b) => !['RENT', 'GARBAGE', 'WATER'].includes(b.bill_type))
        .reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

      const roll = uiCreditRollover[m.period] || { creditApplied: 0, balance: Math.max(0, billed - cashPaid) };
      const netBal = roll.balance;

      let status = 'Settled';
      if (netBal > 0) {
        status = `Arrears (${formatCurrency(netBal)})`;
      } else if (cashPaid > billed) {
        status = 'Overpaid';
      }

      return {
        month: `${m.monthName} ${year}`,
        rent: rentBill,
        garbage: garbageBill,
        water: waterBill,
        utilities: otherBills,
        billed: billed,
        credit_applied: roll.creditApplied || 0,
        paid: cashPaid,
        balance: netBal,
        status: status,
      };
    });

    return {
      title: `${tenant?.name || 'Tenant'} - Annual Statement (${year})`,
      subtitle: `House ${unit?.unit_number || 'N/A'} • ${property?.name || 'Property'} • Generated ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`,
      filename: `${(tenant?.name || 'tenant').toLowerCase().replace(/\s+/g, '_')}_statement_${year}`,
      summaryMetrics: [
        { label: 'Total Billed', value: formatCurrency(liveTotals.billed) },
        { label: 'Total Paid', value: formatCurrency(liveTotals.paid) },
        { label: 'Net Arrears', value: formatCurrency(liveTotals.balance) },
        { label: 'Security Deposit', value: formatCurrency(Number(tenant?.deposit) || 0) },
      ],
      columns: [
        { header: 'Month', key: 'month', align: 'left' },
        { header: 'Rent', key: 'rent', align: 'right', format: 'currency' },
        { header: 'Garbage', key: 'garbage', align: 'right', format: 'currency' },
        { header: 'Water', key: 'water', align: 'right', format: 'currency' },
        { header: 'Other Utilities', key: 'utilities', align: 'right', format: 'currency' },
        { header: 'Total Billed', key: 'billed', align: 'right', format: 'currency' },
        { header: 'Credit Applied', key: 'credit_applied', align: 'right', format: 'currency' },
        { header: 'Total Paid', key: 'paid', align: 'right', format: 'currency' },
        { header: 'Balance Due', key: 'balance', align: 'right', format: 'currency' },
        { header: 'Status', key: 'status', align: 'center' },
      ],
      data: reportData,
    };
  }, [ledger, tenant, unit, property, year, liveTotals, calculateMonthFinancials, uiCreditRollover]);

  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-50/60 dark:bg-[#070b14]">
      {/* Top Navbar */}
      <Navbar
        badge={
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-black text-slate-900 dark:text-white text-xs sm:text-sm md:text-base truncate uppercase tracking-tight max-w-[120px] xs:max-w-[160px] sm:max-w-[220px]">
              {tenant?.name || 'Tenant Statement'}
            </span>
            {unit && (
              <div className="hidden md:flex items-center gap-1.5 shrink-0 flex-wrap">
                <span className="px-2 py-0.5 text-xs font-black bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 rounded-md border border-sky-200 dark:border-sky-800 shadow-2xs uppercase">
                  House {unit.unit_number}
                </span>
                {unit.unit_type && (
                  <span className="px-2 py-0.5 text-xs font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-md border border-slate-200 dark:border-slate-700 shadow-2xs uppercase">
                    {formatUnitType(unit.unit_type)}
                  </span>
                )}
              </div>
            )}
          </div>
        }
        actions={
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Year Selector */}
            <YearSelector year={year} onChange={setYear} size="sm" />

            {/* Export & Share Menu */}
            <ExportShareMenu options={tenantLedgerExportOptions} label="EXPORT" />

            {/* Units */}
            <Link
              href="/units"
              className="hidden sm:flex p-2 sm:p-2.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-[#586c87] dark:text-slate-200 shadow-2xs transition-all cursor-pointer shrink-0 items-center justify-center active:scale-95"
              title="Configure Units & Pricing"
            >
              <Sliders className="w-4 h-4 text-[#586c87] dark:text-slate-200" />
            </Link>
          </div>
        }
        onRefresh={loadLedger}
        loading={loading}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5 flex flex-col">
        {/* Tenant Profile Banner */}
        <div className="glass-panel p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row items-start md:landing justify-between gap-4 sm:gap-6">
          <div className="flex items-center gap-4 min-w-0 w-full md:w-auto">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-lg sm:text-xl shadow-lg shadow-sky-500/20 shrink-0">
              {tenant?.name
                ? tenant.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .substring(0, 2)
                    .toUpperCase()
                : 'TN'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold uppercase text-slate-900 dark:text-white truncate">
                  {tenant?.name || 'Loading...'}
                </h1>
                <span
                  className="text-xs px-2.5 py-0.5 rounded-xl font-bold border bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 shrink-0 shadow-2xs"
                >
                  {tenant?.status || 'ACTIVE'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                {unit && (
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                    <Building className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span className="truncate">House {unit.unit_number} {unit.unit_type ? `(${formatUnitType(unit.unit_type)})` : ''} {property ? `• ${property.name}` : ''}</span>
                  </span>
                )}
                {tenant?.phone && (
                  <a
                    href={`tel:${tenant.phone}`}
                    className="flex items-center gap-1 hover:text-sky-500 transition-colors shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {tenant.phone}
                  </a>
                )}
                {(tenant?.whatsapp_number || tenant?.phone) && (
                  <a
                    href={`https://wa.me/${formatWhatsAppNumber(tenant.whatsapp_number || tenant.phone)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full md:w-auto shrink-0">
            <div className="bg-white/90 dark:bg-slate-800/90 p-3.5 px-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 text-center min-w-[150px] sm:min-w-[165px] shadow-xs">
              <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider whitespace-nowrap">
                Total Paid ({year})
              </p>
              <p className="text-base sm:text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5 whitespace-nowrap">
                {formatCurrency(liveTotals.paid)}
              </p>
            </div>

            <div className="bg-white/90 dark:bg-slate-800/90 p-3.5 px-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 text-center min-w-[150px] sm:min-w-[165px] shadow-xs">
              <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider whitespace-nowrap">
                Arrears Due
              </p>
              <p
                className={`text-base sm:text-lg font-black mt-0.5 whitespace-nowrap ${
                  liveTotals.balance > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
                }`}
              >
                {formatCurrency(liveTotals.balance)}
              </p>
            </div>

            <div className="bg-white/90 dark:bg-slate-800/90 p-3.5 px-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 text-center min-w-[150px] sm:min-w-[165px] shadow-xs">
              <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider whitespace-nowrap flex items-center justify-center gap-1">
                <ShieldCheck className="w-3 h-3 text-sky-500" />
                <span>Security Deposit</span>
              </p>
              <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5 whitespace-nowrap">
                {formatCurrency(Number(ledger?.securityDepositPaid) || Number(tenant?.deposit) || 0)}
              </p>
              {Number(tenant?.deposit) > 0 && (
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 block mt-0.5">
                  Required: {formatCurrency(Number(tenant?.deposit))}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* MONTHLY DETAILED BREAKDOWN (Card List with Dropdown Expansion) */}
        {/* ------------------------------------------------------------- */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800/80 gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center text-white shadow-md shadow-sky-500/20">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                  Monthly Breakdown & Payment Records
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Click any month card to expand and view itemized bills for Rent, Garbage, and Water.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <ExportShareMenu options={tenantLedgerExportOptions} label="EXPORT" />
            </div>
          </div>

          <div className="space-y-3.5">
            {ledger?.months.map((m) => {
              const { displayBills, billed, cashPaid } = calculateMonthFinancials(m);
              const isExpanded = !!expandedPeriods[m.period];

              // Credit values from UI rollover (consistent with UI billed including defaults)
              const uiCredit = uiCreditRollover[m.period] || {
                priorArrears: 0,
                creditApplied: 0,
                overpaid: 0,
                carriedCredit: 0,
                balance: 0,
                totalDue: 0,
              };
              const priorArrears = uiCredit.priorArrears;
              const creditFromPrev = uiCredit.creditApplied;     // credit FROM previous months applied to this month
              const overpaidThisMonth = uiCredit.overpaid;       // excess FROM this month going TO next month
              const totalDue = uiCredit.totalDue;
              const netBalance = uiCredit.balance;

              // Compute badgeText using UI credit-adjusted values
              let badgeText = 'CLEAR';
              if (billed > 0) {
                if (uiCredit.balance <= 0 && (cashPaid > 0 || creditFromPrev > 0)) {
                  badgeText = 'PAID IN FULL';
                } else if ((cashPaid > 0 || creditFromPrev > 0) && uiCredit.balance > 0) {
                  badgeText = 'PARTIALLY PAID';
                } else {
                  badgeText = 'UNPAID';
                }
              }

              return (
                <div
                  key={m.period}
                  className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                    isExpanded
                      ? 'border-sky-500 dark:border-sky-500 bg-white dark:bg-slate-900 shadow-md ring-1 ring-sky-500/20'
                      : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs'
                  }`}
                >
                  {/* Month Card Header */}
                  <div
                    onClick={() => togglePeriodExpand(m.period)}
                    className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer select-none transition-colors ${
                      isExpanded
                        ? 'bg-sky-50/40 dark:bg-sky-950/20'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {/* Left: Date Badge + Status Pill + Summary Text */}
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 dark:from-slate-800 dark:to-slate-900 text-white flex flex-col items-center justify-center font-black shrink-0 border border-slate-700/50 shadow-sm">
                        <span className="text-[9px] text-sky-400 uppercase tracking-widest font-extrabold leading-none mb-0.5">
                          {year}
                        </span>
                        <span className="text-xs font-black text-white uppercase tracking-tight">
                          {m.monthName}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        {badgeText !== 'CLEAR' && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[10px] font-black tracking-wider uppercase px-2.5 py-0.5 rounded-full border shadow-xs ${
                                badgeText === 'PAID IN FULL'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                                  : badgeText === 'PARTIALLY PAID'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                              }`}
                            >
                              {badgeText}
                            </span>
                          </div>
                        )}
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                          Billed: <strong className="text-slate-900 dark:text-white font-bold">{formatCurrency(billed)}</strong>
                          {netBalance > 0 ? (
                            <> • Balance: <span className="text-rose-600 dark:text-rose-400 font-bold">{formatCurrency(netBalance)}</span></>
                          ) : cashPaid > 0 ? (
                            <> • Paid: <span className="text-emerald-600 dark:text-emerald-400 font-bold">{formatCurrency(cashPaid)}</span></>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    {/* Right: Actions Group (Invoice, Edit, Chevron) */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {/* Invoice Button */}
                      <AppButton
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveInvoiceMonth(m);
                        }}
                        icon={<Receipt className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />}
                        title="Generate & Dispatch Invoice Statement"
                      >
                        Invoice
                      </AppButton>

                      {/* Edit Button (Kept in dedicated ActionButton style) */}
                      <EditActionButton
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openSingleMonthModal(m);
                        }}
                        title="Edit Month Bills & Payments"
                      />

                      {/* Dropdown Chevron Arrow */}
                      <div className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                        <ChevronDown
                          className={`w-5 h-5 transition-transform duration-300 ${
                            isExpanded ? 'rotate-180 text-sky-500' : ''
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Dropdown Expansion Panel */}
                  {isExpanded && (
                    <div className="bg-slate-50/80 dark:bg-slate-950/70 p-5 sm:p-6 border-t border-slate-200 dark:border-slate-800 space-y-5 animate-fade-in">
                      {/* Financial Summary Banner */}
                      <div className={`grid gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs ${
                        (creditFromPrev > 0 || overpaidThisMonth > 0) ? 'grid-cols-2 sm:grid-cols-6' : 'grid-cols-2 sm:grid-cols-5'
                      }`}>
                        <div>
                          <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
                            {m.monthName} Bill
                          </p>
                          <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white mt-0.5">
                            {formatCurrency(billed)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
                            Prior Arrears
                          </p>
                          <p className={`text-xs sm:text-sm font-black mt-0.5 ${priorArrears > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                            {formatCurrency(priorArrears)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
                            Total Due
                          </p>
                          <p className={`text-xs sm:text-sm font-black mt-0.5 ${totalDue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                            {formatCurrency(totalDue)}
                          </p>
                        </div>
                        {/* Credit from PREVIOUS months applied to reduce THIS month */}
                        {creditFromPrev > 0 && (
                          <div className="bg-emerald-50/60 dark:bg-emerald-950/30 rounded-xl p-2 -m-1">
                            <p className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400 tracking-wider">
                              Credit Applied
                            </p>
                            <p className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                              -{formatCurrency(creditFromPrev)}
                            </p>
                            <p className="text-[9px] text-emerald-500 font-semibold mt-0.5">from prev month</p>
                          </div>
                        )}
                        {/* Overpayment FROM this month carried TO next month */}
                        {overpaidThisMonth > 0 && (
                          <div className="bg-teal-50/60 dark:bg-teal-950/30 rounded-xl p-2 -m-1">
                            <p className="text-[10px] uppercase font-bold text-teal-600 dark:text-teal-400 tracking-wider">
                              Carried Fwd
                            </p>
                            <p className="text-xs sm:text-sm font-black text-teal-600 dark:text-teal-400 mt-0.5">
                              +{formatCurrency(overpaidThisMonth)}
                            </p>
                            <p className="text-[9px] text-teal-500 font-semibold mt-0.5">→ next month</p>
                          </div>
                        )}
                        <div>
                          <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
                            Payment Received
                          </p>
                          <p className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {formatCurrency(cashPaid)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
                            Net Balance
                          </p>
                          <p className={`text-xs sm:text-sm font-black mt-0.5 ${netBalance > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            {formatCurrency(netBalance)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center gap-2.5">
                          <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-500">
                            <FileText className="w-4 h-4" />
                          </div>
                          <h5 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                            Monthly Bill Breakdown ({m.monthName} {year})
                          </h5>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Total Billed: <strong className="text-slate-900 dark:text-white font-black text-sm">{formatCurrency(billed)}</strong>
                          </span>
                          <AppButton
                            variant="dark"
                            onClick={() => openAddBillModal(m)}
                            icon={<Plus className="w-3.5 h-3.5 text-white" />}
                          >
                            Add Bill Item
                          </AppButton>
                        </div>
                      </div>

                      {/* Itemized Cards Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {displayBills.map((b, idx) => {
                          const meta = getBillMeta(b.bill_type);
                          const IconComp = meta.icon;

                          return (
                            <div
                              key={b.id || `bill-${b.bill_type}-${idx}`}
                              className="bg-white dark:bg-slate-900 p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3 relative group hover:border-sky-300 dark:hover:border-sky-600 transition-all"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3">
                                  <div
                                    className={`w-10 h-10 rounded-xl ${meta.iconBg} flex items-center justify-center shadow-xs shrink-0`}
                                  >
                                    <IconComp className="w-5 h-5" />
                                  </div>
                                  <div>
                                    <h6 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wide">
                                      {meta.label}
                                    </h6>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 opacity-90 group-hover:opacity-100 transition-opacity">
                                  <button
                                    onClick={() => openEditBillModal(m, b)}
                                    className="text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 p-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/40 transition-colors"
                                    title="Edit this bill item"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {b.id && !(b as any).isDefaultFallback && (
                                    <button
                                      onClick={() => handleDeleteBill(b.id!, m.period, meta.label)}
                                      className="text-slate-400 hover:text-rose-500 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                      title="Delete this bill"
                                    >
                                      <Trash className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Details / Meter Readings */}
                              <div className="text-xs space-y-1.5">
                                {b.description && (
                                  <p className="text-slate-500 dark:text-slate-400 font-medium leading-tight">
                                    {b.description}
                                  </p>
                                )}
                                {(b.previous_reading !== undefined && b.previous_reading !== null) ||
                                (b.current_reading !== undefined && b.current_reading !== null) ? (
                                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                                    <span className="font-bold text-slate-400 uppercase tracking-wider text-[9px] block mb-0.5">
                                      Meter Readings
                                    </span>
                                    <span className="font-bold text-slate-900 dark:text-white">
                                      {b.previous_reading ?? 0} → {b.current_reading ?? 0}
                                    </span>
                                    {b.consumption !== undefined && b.consumption !== null && (
                                      <span className="text-sky-600 dark:text-sky-400 font-extrabold ml-1">
                                        ({b.consumption} units @ KES {b.rate ?? 0}/unit)
                                      </span>
                                    )}
                                  </div>
                                ) : null}
                              </div>

                              <div className="pt-2.5 border-t-2 border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                  Amount Billed
                                </span>
                                <span className="text-sm font-black text-slate-900 dark:text-white">
                                  {formatCurrency(Number(b.amount) || 0)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Payment Records Section for this month */}
                      {m.payments && m.payments.length > 0 && (
                        <div className="pt-4 border-t-2 border-slate-200/70 dark:border-slate-800 space-y-3">
                          <div className="flex items-center gap-2">
                            <CreditCard className="w-4 h-4 text-emerald-500" />
                            <h6 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                              Payments Received ({m.payments.length})
                            </h6>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {m.payments.map((p) => (
                              <div
                                key={p.id}
                                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs shadow-xs"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                                      {formatCurrency(p.amount)}
                                    </span>
                                    <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 rounded-md border border-emerald-300 dark:border-emerald-700">
                                      {p.payment_method}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-400 font-medium">
                                    {p.reference ? `Ref: ${p.reference} • ` : ''}
                                    {p.payment_date ? new Date(p.payment_date).toLocaleDateString() : ''}
                                  </p>
                                </div>
                                <span className="text-[10px] font-black text-white bg-slate-900 dark:bg-slate-800 dark:text-slate-100 px-2.5 py-1 rounded-lg border border-slate-900 dark:border-slate-700 uppercase tracking-wider">
                                  COMPLETED
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* ------------------------------------------------------------- */}
      {/* QUICK SINGLE-MONTH EDIT MODAL */}
      {/* ------------------------------------------------------------- */}
      {activeEditMonth && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveEditMonth(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Update {activeEditMonth.monthName} {year} Record
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Adjust the amount paid and remaining arrears for {tenant?.name}.
            </p>
            {/* Credit banners in modal */}
            {(() => {
              const fin = calculateMonthFinancials(activeEditMonth);
              const uiCreditModal = uiCreditRollover[activeEditMonth.period] || { creditApplied: 0, overpaid: 0 };
              const creditFromPrevModal = uiCreditModal.creditApplied;
              const overpaidModal = uiCreditModal.overpaid;
              return (
                <>
                  {creditFromPrevModal > 0 && (
                    <div className="mt-3 flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/60 rounded-xl px-3 py-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Credit from Prev Month</span>
                      <span className="ml-auto text-xs font-black text-emerald-700 dark:text-emerald-300">-{formatCurrency(creditFromPrevModal)}</span>
                    </div>
                  )}
                  {overpaidModal > 0 && (
                    <div className="mt-3 flex items-center gap-2 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-700/60 rounded-xl px-3 py-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400">Overpaid → Carried Fwd</span>
                      <span className="ml-auto text-xs font-black text-teal-700 dark:text-teal-300">+{formatCurrency(overpaidModal)}</span>
                    </div>
                  )}
                </>
              );
            })()}

            <form onSubmit={handleSingleMonthSave} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Amount Paid (KES)
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-emerald-500 absolute left-3.5 top-3" />
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={modalPaid}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setModalPaid(val);
                      if (activeEditMonth) {
                        const fin = calculateMonthFinancials(activeEditMonth);
                        const creditAmt = uiCreditRollover[activeEditMonth.period]?.creditApplied ?? 0;
                        setModalBalance(Math.max(0, fin.billed - val - creditAmt));
                      }
                    }}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Remaining Arrears Due (KES)
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-rose-500 absolute left-3.5 top-3" />
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={modalBalance}
                    onChange={(e) => setModalBalance(parseFloat(e.target.value) || 0)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Month Bill:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {formatCurrency(calculateMonthFinancials(activeEditMonth).billed)}
                  </span>
                </div>
                {(uiCreditRollover[activeEditMonth.period]?.creditApplied ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-emerald-600 dark:text-emerald-400">Carried Fwd:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      -{formatCurrency(uiCreditRollover[activeEditMonth.period]?.creditApplied ?? 0)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-1.5">
                  <span className="text-slate-700 dark:text-slate-300 font-semibold">Net Due:</span>
                  <span className="font-black text-slate-900 dark:text-white">
                    {formatCurrency(Math.max(0, calculateMonthFinancials(activeEditMonth).billed - (uiCreditRollover[activeEditMonth.period]?.creditApplied ?? 0)))}
                  </span>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveEditMonth(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white text-xs font-semibold shadow-md shadow-sky-500/20 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Updating...' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* ADD ITEMIZED BILL MODAL */}
      {/* ------------------------------------------------------------- */}
      {activeAddBillMonth && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveAddBillMonth(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Add Bill Item ({activeAddBillMonth.monthName} {year})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Add an itemized bill (e.g. Water, Garbage, Rent) for {tenant?.name}.
            </p>

            <form onSubmit={handleAddBillSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Bill Category / Type
                </label>
                <select
                  value={billTypeInput}
                  onChange={(e) => setBillTypeInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="WATER">Water Bill</option>
                  <option value="GARBAGE">Garbage Fee</option>
                  <option value="RENT">Base Rent</option>
                  <option value="ELECTRICITY">Electricity</option>
                  <option value="SERVICE_CHARGE">Service Charge</option>
                  <option value="OTHER">Other Bill</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Bill Amount (KES)
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-sky-500 absolute left-3.5 top-3" />
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={billAmountInput}
                    onChange={(e) => setBillAmountInput(parseFloat(e.target.value) || 0)}
                    placeholder="e.g. 500"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Description / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={billDescInput}
                  onChange={(e) => setBillDescInput(e.target.value)}
                  placeholder="e.g. September Water Meter Reading"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {/* Optional Meter readings if Water or Electricity */}
              {(billTypeInput === 'WATER' || billTypeInput === 'ELECTRICITY') && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700 space-y-3">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Meter Readings (Optional)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Previous</label>
                      <input
                        type="number"
                        value={prevReadingInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPrevReadingInput(val);
                          const p = parseFloat(val) || 0;
                          const c = parseFloat(currReadingInput) || 0;
                          const r = parseFloat(rateInput) || appSettings.defaultWaterRate || 200;
                          if (c >= p) setBillAmountInput((c - p) * r);
                        }}
                        placeholder="0"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Current</label>
                      <input
                        type="number"
                        value={currReadingInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCurrReadingInput(val);
                          const p = parseFloat(prevReadingInput) || 0;
                          const c = parseFloat(val) || 0;
                          const r = parseFloat(rateInput) || appSettings.defaultWaterRate || 200;
                          if (c >= p) setBillAmountInput((c - p) * r);
                        }}
                        placeholder="0"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                        Rate / Unit (KES)
                      </label>
                      <input
                        type="number"
                        value={rateInput || appSettings.defaultWaterRate || 200}
                        disabled
                        className="w-full px-2 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                        title="Water rate is dynamically configured in system Settings"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveAddBillMonth(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white text-xs font-semibold shadow-md shadow-sky-500/20 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Adding...' : 'Add Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* EDIT ITEMIZED BILL MODAL */}
      {/* ------------------------------------------------------------- */}
      {activeEditBill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveEditBill(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Edit {activeEditBill.billType} Bill ({activeEditBill.monthName} {year})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Update details or amount for this itemized bill for {tenant?.name}.
            </p>

            <form onSubmit={handleEditBillSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Bill Category / Type
                </label>
                <input
                  type="text"
                  value={activeEditBill.billType}
                  disabled
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Bill Amount (KES)
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-sky-500 absolute left-3.5 top-3" />
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={activeEditBill.amount}
                    onChange={(e) =>
                      setActiveEditBill((prev) =>
                        prev ? { ...prev, amount: parseFloat(e.target.value) || 0 } : null
                      )
                    }
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Description / Notes
                </label>
                <input
                  type="text"
                  value={activeEditBill.description}
                  onChange={(e) =>
                    setActiveEditBill((prev) => (prev ? { ...prev, description: e.target.value } : null))
                  }
                  placeholder="e.g. Base Rent or Water Meter Reading"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {/* Optional Meter readings if Water or Electricity */}
              {(activeEditBill.billType === 'WATER' || activeEditBill.billType === 'ELECTRICITY') && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700 space-y-3">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Meter Readings
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Previous</label>
                      <input
                        type="number"
                        value={activeEditBill.previousReading}
                        onChange={(e) => {
                          const val = e.target.value;
                          setActiveEditBill((prev) => {
                            if (!prev) return null;
                            const p = parseFloat(val) || 0;
                            const c = parseFloat(prev.currentReading) || 0;
                            const r = parseFloat(prev.rate) || appSettings.defaultWaterRate || 200;
                            const newAmt = c >= p ? (c - p) * r : prev.amount;
                            return { ...prev, previousReading: val, amount: newAmt };
                          });
                        }}
                        placeholder="0"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Current</label>
                      <input
                        type="number"
                        value={activeEditBill.currentReading}
                        onChange={(e) => {
                          const val = e.target.value;
                          setActiveEditBill((prev) => {
                            if (!prev) return null;
                            const p = parseFloat(prev.previousReading) || 0;
                            const c = parseFloat(val) || 0;
                            const r = parseFloat(prev.rate) || appSettings.defaultWaterRate || 200;
                            const newAmt = c >= p ? (c - p) * r : prev.amount;
                            return { ...prev, currentReading: val, amount: newAmt };
                          });
                        }}
                        placeholder="0"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                        Rate / Unit (KES)
                      </label>
                      <input
                        type="number"
                        value={activeEditBill.rate || appSettings.defaultWaterRate || 200}
                        disabled
                        className="w-full px-2 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                        title="Water rate is dynamically configured in system Settings"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveEditBill(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <DynamicButton
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={saving}
                  icon={<Check className="w-3.5 h-3.5" />}
                  className="!bg-gradient-to-r !from-sky-500 !to-blue-600 hover:!from-sky-600 hover:!to-blue-700 !border-sky-500 !text-white shadow-md shadow-sky-500/20"
                >
                  {saving ? 'Saving...' : 'Save Bill Item'}
                </DynamicButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INVOICE DISPATCH MODAL */}
      {activeInvoiceMonth && (() => {
        const fin = calculateMonthFinancials(activeInvoiceMonth);
        return (
          <InvoiceDispatchModal
            isOpen={Boolean(activeInvoiceMonth)}
            onClose={() => setActiveInvoiceMonth(null)}
            unitNumber={unit?.unit_number || 'Unassigned'}
            unitType={unit?.unit_type}
            tenantId={tenant?.id}
            unitId={tenant?.unit_id}
            period={activeInvoiceMonth.period}
            tenantName={tenant?.name}
            tenantPhone={tenant?.phone}
            tenantEmail={tenant?.email}
            tenantWhatsapp={tenant?.whatsapp_number}
            monthName={activeInvoiceMonth.monthName}
            year={year}
            billedAmount={fin.billed}
            paidAmount={fin.cashPaid}
            balanceAmount={uiCreditRollover[activeInvoiceMonth.period]?.balance ?? 0}
            previousArrears={activePreviousArrears}
            rentAmount={unit?.rent_amount}
            garbageAmount={unit?.garbage_amount}
            creditApplied={uiCreditRollover[activeInvoiceMonth.period]?.creditApplied}
            overpaidCredit={uiCreditRollover[activeInvoiceMonth.period]?.overpaid}
            carriedCredit={uiCreditRollover[activeInvoiceMonth.period]?.carriedCredit}
            priorMonths={activePriorMonths}
            bills={fin.displayBills as any}
            payments={activeInvoiceMonth.payments}
            monthsData={ledger?.months}
            onPaymentRecorded={loadLedger}
          />
        );
      })()}

      {/* Floating Notifications */}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}
