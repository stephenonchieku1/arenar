'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calendar,
  Search,
  RefreshCw,
  Loader2,
  Receipt,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  MessageSquare,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Download,
  Send,
  Sliders,
  Sun,
  Moon,
} from 'lucide-react';
import {
  getAllUnitsYearLedger,
  UnitYearLedgerRow,
  MonthData,
  MONTH_NAMES,
  isMonthBeforeMoveIn,
} from '../../lib/ledgerService';
import { getAppSettings, AppSettings, DEFAULT_SETTINGS, getEffectiveUtilities } from '../../lib/settingsService';
import { InvoiceDispatchModal } from '../../components/InvoiceDispatchModal';
import { BatchInvoiceDispatchModal } from '../../components/BatchInvoiceDispatchModal';
import { sortFloorsAscending } from '../../lib/floorService';
import { formatUnitType } from '../../lib/formatters';
import { getStoredActivePropertyId } from '../../lib/propertyService';
import { supabase } from '../../lib/supabase';
import { useTheme } from '../../context/ThemeContext';
import { Navbar } from '../../components/Navbar';
import { YearSelector } from '../../components/YearSelector';
import { ExportShareMenu } from '../../components/ExportShareMenu';
import { SearchInput } from '../../components/SearchInput';
import { ExportReportOptions } from '../../lib/exportService';
import { useData } from '../../context/DataContext';

export default function AnnualLedgerPage() {
  const { isDark, toggleTheme } = useTheme();
  const {
    ledgerRows: rows,
    appSettings,
    loading,
    year,
    setYear,
    refreshData,
    activePropertyId,
    activePropertyName,
  } = useData();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [floorFilter, setFloorFilter] = useState<string>('ALL');
  const [isFloorFilterOpen, setIsFloorFilterOpen] = useState<boolean>(false);
  const floorFilterRef = useRef<HTMLDivElement>(null);
  const [showBatchModal, setShowBatchModal] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (floorFilterRef.current && !floorFilterRef.current.contains(event.target as Node)) {
        setIsFloorFilterOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsFloorFilterOpen(false);
      }
    }
    if (isFloorFilterOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFloorFilterOpen]);

  // Selected Unit & Month for Invoice Dispatch Modal
  const [activeInvoice, setActiveInvoice] = useState<{
    row: UnitYearLedgerRow;
    month: MonthData;
  } | null>(null);

  // Filtered Rows
  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      const matchesSearch =
        r.unitNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.tenantName && r.tenantName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        r.floorNumber.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesFloor = floorFilter === 'ALL' || r.floorNumber.toLowerCase() === floorFilter.toLowerCase();
      return matchesSearch && matchesFloor;
    });
  }, [rows, searchQuery, floorFilter]);

  // Extract & Sort Available Floors
  const availableFloors = useMemo(() => {
    const floorsSet = new Set<string>();
    rows.forEach((r) => {
      if (r.floorNumber) floorsSet.add(r.floorNumber);
    });
    if (appSettings.buildingFloors) {
      appSettings.buildingFloors.forEach((f) => floorsSet.add(f));
    }
    return sortFloorsAscending(Array.from(floorsSet));
  }, [rows, appSettings]);

  // Annual Totals
  const annualTotals = useMemo(() => {
    const totalBilled = rows.reduce((sum, r) => sum + r.totalBilled, 0);
    const totalPaid = rows.reduce((sum, r) => sum + r.totalPaid, 0);
    const totalBalance = rows.reduce((sum, r) => sum + (Number(r.totalBalance) || 0), 0);
    const totalUnits = rows.length;
    const occupiedUnits = rows.filter((r) => r.unitStatus === 'OCCUPIED' || r.tenantName).length;

    return { totalBilled, totalPaid, totalBalance, totalUnits, occupiedUnits };
  }, [rows]);

  // Monthly Totals for the Footer Row (per-month sums across filtered units)
  const monthlyTotals = useMemo(() => {
    return MONTH_NAMES.map((monthName, monthIdx) => {
      let billed = 0;
      let paid = 0;
      let balance = 0;

      for (const row of filteredRows) {
        const m = row.months[monthIdx];
        if (m) {
          billed += Number(m.billed) || 0;
          paid += Number(m.paid) || 0;
          balance += Number(m.balance) || 0;
        }
      }

      return {
        monthIdx,
        monthName,
        billed,
        paid,
        balance,
      };
    });
  }, [filteredRows]);

  // Overall Footer Totals (Billed, Paid, Arrears for filtered units)
  const footerTotals = useMemo(() => {
    const totalBilled = filteredRows.reduce((sum, r) => sum + (Number(r.totalBilled) || 0), 0);
    const totalPaid = filteredRows.reduce((sum, r) => sum + (Number(r.totalPaid) || 0), 0);
    const totalBalance = filteredRows.reduce((sum, r) => sum + (Number(r.totalBalance) || 0), 0);
    return { totalBilled, totalPaid, totalBalance };
  }, [filteredRows]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  // Reusable Export & Share Report Configuration for Annual Ledger
  const annualLedgerExportOptions = useMemo<ExportReportOptions<UnitYearLedgerRow>>(() => {
    const monthColumns = MONTH_NAMES.map((mName, mIdx) => ({
      header: mName.substring(0, 3).toUpperCase(),
      accessor: (r: UnitYearLedgerRow) => {
        const m = r.months[mIdx];
        if (!m || (m.billed === 0 && m.paid === 0)) return '-';
        if (m.balance === 0 && m.paid > 0) return `Paid (${formatCurrency(m.paid)})`;
        if (m.balance > 0 && m.paid > 0) return `Part (${formatCurrency(m.paid)}/${formatCurrency(m.billed)})`;
        if (m.balance > 0) return `Due (${formatCurrency(m.balance)})`;
        return '-';
      },
      align: 'right' as const,
      width: '80px',
    }));

    return {
      title: `Annual Ledger Register ${year}`,
      subtitle: `Master 12-Month Jan – Dec Financial Register`,
      filename: `Annual_Ledger_${activePropertyId || 'All'}_${year}`,
      propertyName: activePropertyName || 'Apatma Heights',
      dateRange: `Year ${year} (Jan - Dec)`,
      summaryCards: [
        { label: `Annual Billed (${year})`, value: formatCurrency(annualTotals.totalBilled), highlight: true },
        { label: 'Payments Collected', value: formatCurrency(annualTotals.totalPaid) },
        { label: 'Outstanding Arrears', value: formatCurrency(annualTotals.totalBalance) },
        { label: 'Occupancy', value: `${annualTotals.occupiedUnits} of ${annualTotals.totalUnits} Units` },
      ],
      columns: [
        { header: 'Unit', accessor: (r) => `Unit ${r.unitNumber}`, align: 'left', width: '75px' },
        { header: 'Floor', accessor: (r) => r.floorNumber || 'Gnd', align: 'left', width: '80px' },
        { header: 'Tenant', accessor: (r) => r.tenantName || 'VACANT', align: 'left', width: '130px' },
        { header: 'Type', accessor: (r) => formatUnitType(r.unitType), align: 'left', width: '90px' },
        { header: 'Rent/mo', accessor: (r) => formatCurrency(Number(r.rentAmount)), align: 'right', width: '85px' },
        ...monthColumns,
        { header: 'Total Billed', accessor: (r) => formatCurrency(r.totalBilled), align: 'right', width: '95px' },
        { header: 'Total Paid', accessor: (r) => formatCurrency(r.totalPaid), align: 'right', width: '95px' },
        { header: 'Balance', accessor: (r) => formatCurrency(r.totalBalance), align: 'right', width: '95px' },
      ],
      data: filteredRows,
      orientation: 'landscape',
    };
  }, [filteredRows, year, activePropertyId, activePropertyName, annualTotals]);

  // Calculate previous arrears and month-by-month breakdown for active invoice
  const previousArrears = useMemo(() => {
    if (!activeInvoice) return 0;
    const currentMonthIdx = activeInvoice.month.monthIndex;
    return activeInvoice.row.months
      .filter(
        (m) =>
          m.monthIndex < currentMonthIdx &&
          !isMonthBeforeMoveIn(activeInvoice.row.tenantMoveInDate, year, m.monthIndex)
      )
      .reduce((sum, m) => sum + m.balance, 0);
  }, [activeInvoice, year]);

  const priorMonths = useMemo(() => {
    if (!activeInvoice) return [];
    const currentMonthIdx = activeInvoice.month.monthIndex;
    return activeInvoice.row.months
      .filter(
        (m) =>
          m.monthIndex < currentMonthIdx &&
          m.balance > 0 &&
          !isMonthBeforeMoveIn(activeInvoice.row.tenantMoveInDate, year, m.monthIndex)
      )
      .map((m) => ({
        monthIndex: m.monthIndex,
        monthName: m.monthName,
        period: m.period,
        balance: m.balance,
        billed: m.billed,
        paid: m.paid,
        bills: m.bills,
      }));
  }, [activeInvoice, year]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col font-sans">
      {/* TOP NAVBAR HEADER */}
      <Navbar
        pageTitle="Annual Ledger"
        pageIcon={Receipt}
        onRefresh={() => refreshData(true)}
        loading={mounted ? loading : false}
      >
        {/* Year Selector */}
        <YearSelector year={year} onChange={setYear} size="sm" />

        <Link
          href="/monthly-bills"
          className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-[#586c87] dark:text-slate-200 text-xs font-bold uppercase tracking-wider shadow-2xs transition-all cursor-pointer shrink-0 active:scale-95"
          title="Go to Monthly Bills Generator & Invoice Dispatcher"
        >
          <Send className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-200" />
          <span className="hidden md:inline">Monthly Bills</span>
        </Link>

        {/* Export & Share Dropdown Menu */}
        <ExportShareMenu
          options={annualLedgerExportOptions}
          label="EXPORT"
          variant="outline"
          size="sm"
        />

        <Link
          href="/units"
          className="hidden sm:flex p-2 sm:p-2.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-[#586c87] dark:text-slate-200 shadow-2xs transition-all cursor-pointer items-center justify-center active:scale-95 shrink-0"
          title="Configure Units & Default Pricing"
        >
          <Sliders className="w-4 h-4 text-[#586c87] dark:text-slate-200" />
        </Link>
      </Navbar>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 w-full px-3 sm:px-6 lg:px-8 py-3.5 sm:py-4 space-y-3 flex flex-col">
        {/* RESPONSIVE COMPACT KPI SUMMARY METRICS CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
          {/* Card 1: Billed Revenue */}
          <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                Annual Billed Revenue ({year})
              </span>
              <div className="w-6 h-6 rounded-lg bg-sky-50 dark:bg-sky-950/50 flex items-center justify-center shrink-0">
                <Building2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-1">
              <span
                className="text-lg sm:text-xl font-bold tracking-tight text-sky-700 dark:text-sky-400"
                suppressHydrationWarning
              >
                {formatCurrency(annualTotals.totalBilled)}
              </span>
              <span
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate"
                suppressHydrationWarning
              >
                {annualTotals.occupiedUnits} of {annualTotals.totalUnits} occupied
              </span>
            </div>
          </div>

          {/* Card 2: Payments Collected */}
          <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                Total Payments Collected
              </span>
              <div className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-1">
              <span
                className="text-lg sm:text-xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400"
                suppressHydrationWarning
              >
                {formatCurrency(annualTotals.totalPaid)}
              </span>
              <span
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate"
                suppressHydrationWarning
              >
                Jan – Dec receipts
              </span>
            </div>
          </div>

          {/* Card 3: Outstanding Arrears */}
          <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                Total Outstanding Arrears
              </span>
              <div className="w-6 h-6 rounded-lg bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center shrink-0">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-1">
              <span
                className={`text-lg sm:text-xl font-bold tracking-tight ${
                  annualTotals.totalBalance > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
                }`}
                suppressHydrationWarning
              >
                {formatCurrency(annualTotals.totalBalance)}
              </span>
              <span
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate"
                suppressHydrationWarning
              >
                Net uncollected arrears
              </span>
            </div>
          </div>
        </div>

        {/* RESPONSIVE SEARCH & FLOOR FILTER BAR */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-0.5">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            wrapperClassName="w-full sm:w-72"
          />

          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {/* Condensed Floor Filter */}
            <div className="relative shrink-0" ref={floorFilterRef} suppressHydrationWarning>
              <button
                type="button"
                onClick={() => setIsFloorFilterOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer active:scale-95"
                title="Filter Ledger by Floor"
                aria-expanded={isFloorFilterOpen}
              >
                <Layers className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
                <span>Floor: {floorFilter === 'ALL' ? 'All Floors' : floorFilter}</span>
                {floorFilter !== 'ALL' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
                    isFloorFilterOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isFloorFilterOpen && (
                <div className="absolute top-full right-0 mt-2 w-52 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Select Floor
                  </div>
                  <div className="space-y-0.5">
                    {(mounted ? ['ALL', ...availableFloors] : ['ALL']).map((fl) => {
                      const isSelected = floorFilter === fl;
                      return (
                        <button
                          key={fl}
                          type="button"
                          onClick={() => {
                            setFloorFilter(fl);
                            setIsFloorFilterOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <span>{fl === 'ALL' ? 'All Floors' : fl}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <ExportShareMenu
              options={annualLedgerExportOptions}
              label="EXPORT"
              variant="outline"
              size="xs"
              className="shrink-0"
            />
          </div>
        </div>

        {/* FULL-WIDTH MASTER 12-MONTH MATRIX TABLE */}
        {!mounted || (loading && rows.length === 0) ? (
          <div className="p-16 text-center glass-panel rounded-3xl border border-slate-200 dark:border-slate-800">
            <Loader2 className="w-8 h-8 animate-spin text-sky-500 mx-auto mb-3" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Loading 12-Month Annual Ledger for {year}...
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-16 text-center glass-panel rounded-3xl border border-slate-200 dark:border-slate-800">
            <Building2 className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No matching units found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Try adjusting your search criteria or floor filter above.
            </p>
          </div>
        ) : (
          <div className="glass-panel rounded-3xl border border-slate-200/80 dark:border-slate-800/80 shadow-xl overflow-hidden w-full">
            <div className="overflow-auto max-h-[calc(100vh-180px)] min-h-[460px] w-full">
              <table className="w-full text-left text-xs border-separate border-spacing-0 min-w-[1300px]">
                <thead className="sticky top-0 z-30 shadow-xs">
                  <tr className="bg-slate-100 dark:bg-slate-900 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-3 sticky top-0 left-0 z-40 bg-slate-100 dark:bg-slate-900 border-r border-b border-slate-200 dark:border-slate-800 w-[112px] min-w-[112px] max-w-[112px]">
                      Unit
                    </th>
                    <th className="py-3 px-3.5 sticky top-0 left-[112px] z-40 bg-slate-100 dark:bg-slate-900 border-r border-b border-slate-200 dark:border-slate-800 shadow-sm w-44 min-w-[176px] max-w-[176px]">
                      Tenant
                    </th>
                    {MONTH_NAMES.map((m) => (
                      <th key={m} className="sticky top-0 z-30 bg-slate-100 dark:bg-slate-900 py-3 px-2 text-center border-r border-b border-slate-200 dark:border-slate-800 min-w-[90px]">
                        {m}
                      </th>
                    ))}
                    <th className="sticky top-0 z-30 bg-slate-100 dark:bg-slate-900 py-3 px-3 text-right border-r border-b border-slate-200 dark:border-slate-800 min-w-[100px]">
                      Billed
                    </th>
                    <th className="sticky top-0 z-30 bg-slate-100 dark:bg-slate-900 py-3 px-3 text-right border-r border-b border-slate-200 dark:border-slate-800 min-w-[100px]">
                      Paid
                    </th>
                    <th className="sticky top-0 z-30 bg-slate-100 dark:bg-slate-900 py-3 px-3 text-right border-b border-slate-200 dark:border-slate-800 min-w-[110px]">
                      Arrears
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60 font-medium">
                  {filteredRows.map((row) => {
                    const isVacant = !row.tenantName;

                    return (
                      <tr
                        key={row.unitId}
                        className="hover:bg-sky-50/30 dark:hover:bg-slate-800/40 transition-colors group"
                      >
                        {/* Sticky Unit # */}
                        <td className="py-3 px-3 sticky left-0 z-10 bg-white dark:bg-slate-950 group-hover:bg-slate-50 dark:group-hover:bg-slate-900 border-r border-b border-slate-200/80 dark:border-slate-800/80 w-[112px] min-w-[112px] max-w-[112px]">
                          <div className="font-extrabold text-slate-900 dark:text-white">
                            {row.unitNumber}
                          </div>
                          <span className="text-[10px] text-slate-400 block truncate">
                            {row.floorNumber}
                          </span>
                        </td>

                        {/* Sticky Tenant Name */}
                        <td className="py-3 px-3.5 sticky left-[112px] z-10 bg-white dark:bg-slate-950 group-hover:bg-slate-50 dark:group-hover:bg-slate-900 border-r border-b border-slate-200/80 dark:border-slate-800/80 shadow-sm w-44 min-w-[176px] max-w-[176px]">
                          {row.tenantName ? (
                            <Link
                              href={`/tenants/${row.tenantId}`}
                              className="font-semibold text-slate-900 dark:text-white hover:text-sky-600 hover:underline block truncate"
                            >
                              {row.tenantName}
                            </Link>
                          ) : (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800">
                              VACANT
                            </span>
                          )}
                        </td>

                        {/* 12 MONTH COLUMNS (Jan - Dec) */}
                        {row.months.map((m) => {
                          const now = new Date();
                          const currentYear = now.getFullYear();
                          const currentMonthIndex = now.getMonth();
                          const isFutureMonth = (year > currentYear) || (year === currentYear && m.monthIndex > currentMonthIndex);
                          const isBeforeMoveIn = m.isBeforeMoveIn || isMonthBeforeMoveIn(row.tenantMoveInDate, year, m.monthIndex);
                          const isAfterMoveOut = Boolean(m.isAfterMoveOut);
                          const hasBilled = m.billed > 0;

                          return (
                            <td
                              key={m.period}
                              onClick={() => setActiveInvoice({ row, month: m })}
                              className="py-2.5 px-2 text-center border-r border-b border-slate-200/70 dark:border-slate-800/70 cursor-pointer hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors"
                              title={`Click to view/dispatch statement for ${m.monthName} ${year}`}
                            >
                              {isBeforeMoveIn || isAfterMoveOut ? (
                                <span className="font-bold text-slate-300 dark:text-slate-700 block text-xs" title={isBeforeMoveIn ? 'Before Tenant Move-In Date' : 'After Tenant Move-Out Date'}>
                                  —
                                </span>
                              ) : hasBilled ? (
                                <div className="space-y-0.5">
                                  <span className="font-bold text-slate-900 dark:text-white block text-[11px]">
                                    KES {m.billed.toLocaleString()}
                                  </span>
                                  <span
                                    className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border ${
                                      m.status === 'PAID'
                                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                                        : m.status === 'PARTIAL'
                                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                                    }`}
                                  >
                                    {m.status === 'PAID'
                                      ? 'PAID ✓'
                                      : m.status === 'PARTIAL'
                                      ? `ARR ${m.balance.toLocaleString()}`
                                      : 'UNPAID'}
                                  </span>
                                </div>
                               ) : m.isOccupied ? (
                                 <span className="font-bold text-slate-300 dark:text-slate-700 block text-xs">
                                   —
                                 </span>
                               ) : (
                                 <div className="space-y-0.5 py-0.5">
                                   <span className="font-medium text-slate-400 dark:text-slate-500 block text-[10px]">
                                     KES 00
                                   </span>
                                   <span className="text-[8px] font-bold px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 bg-slate-100/80 dark:bg-slate-900 inline-block uppercase tracking-wider">
                                     VACANT
                                   </span>
                                 </div>
                               )}
                            </td>
                          );
                        })}

                        {/* Summary: Billed */}
                        <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-white bg-slate-50/50 dark:bg-slate-900/40 border-r border-b border-slate-200/80 dark:border-slate-800/80">
                          {formatCurrency(row.totalBilled)}
                        </td>

                        {/* Summary: Paid */}
                        <td className="py-3 px-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 bg-slate-50/50 dark:bg-slate-900/40 border-r border-b border-slate-200/80 dark:border-slate-800/80">
                          {formatCurrency(row.totalPaid)}
                        </td>

                        {/* Summary: Net Balance */}
                        <td className="py-3 px-3 text-right font-black bg-slate-50/50 dark:bg-slate-900/40 border-b border-slate-200/80 dark:border-slate-800/80">
                          <span className={row.totalBalance > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}>
                            {formatCurrency(row.totalBalance)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* FOOTER TOTALS ROW (MONTHLY TOTALS) */}
                <tfoot className="sticky bottom-0 z-30 shadow-md">
                  <tr className="bg-slate-100 dark:bg-slate-900 font-bold border-t-2 border-slate-300 dark:border-slate-700">
                    {/* Sticky Unit # Total Label */}
                    <td className="py-3 px-3 sticky left-0 bottom-0 z-40 bg-slate-100 dark:bg-slate-900 border-r border-t-2 border-slate-300 dark:border-slate-700 w-[112px] min-w-[112px] max-w-[112px]">
                      <div className="font-black text-slate-900 dark:text-white uppercase tracking-wider text-xs">
                        TOTALS
                      </div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">
                        Monthly Sum
                      </span>
                    </td>

                    {/* Sticky Tenant Units Count */}
                    <td className="py-3 px-3.5 sticky left-[112px] bottom-0 z-40 bg-slate-100 dark:bg-slate-900 border-r border-t-2 border-slate-300 dark:border-slate-700 shadow-sm w-44 min-w-[176px] max-w-[176px]">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        {filteredRows.length} {filteredRows.length === 1 ? 'Unit' : 'Units'}
                      </span>
                    </td>

                    {/* 12 MONTH TOTALS (Jan - Dec) */}
                    {monthlyTotals.map((m) => (
                      <td
                        key={m.monthName}
                        className="py-3 px-2 text-center sticky bottom-0 z-30 bg-slate-100 dark:bg-slate-900 border-r border-t-2 border-slate-300 dark:border-slate-700 min-w-[90px]"
                      >
                        {m.billed > 0 ? (
                          <span
                            className="font-extrabold text-slate-900 dark:text-white block text-xs"
                            title={`Total for ${m.monthName}: ${formatCurrency(m.billed)}`}
                          >
                            KES {m.billed.toLocaleString()}
                          </span>
                        ) : (
                          <span className="font-bold text-slate-300 dark:text-slate-700 block text-xs">
                            —
                          </span>
                        )}
                      </td>
                    ))}

                    {/* Footer Summary: Billed */}
                    <td className="py-3 px-3 text-right sticky bottom-0 z-30 font-extrabold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-900 border-r border-t-2 border-slate-300 dark:border-slate-700 min-w-[100px]" suppressHydrationWarning>
                      {formatCurrency(footerTotals.totalBilled)}
                    </td>

                    {/* Footer Summary: Paid */}
                    <td className="py-3 px-3 text-right sticky bottom-0 z-30 font-black text-emerald-600 dark:text-emerald-400 bg-slate-100 dark:bg-slate-900 border-r border-t-2 border-slate-300 dark:border-slate-700 min-w-[100px]" suppressHydrationWarning>
                      {formatCurrency(footerTotals.totalPaid)}
                    </td>

                    {/* Footer Summary: Arrears */}
                    <td className="py-3 px-3 text-right sticky bottom-0 z-30 font-black bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 min-w-[110px]" suppressHydrationWarning>
                      <span className={footerTotals.totalBalance > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}>
                        {formatCurrency(footerTotals.totalBalance)}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* INVOICE DISPATCH MODAL */}
      {activeInvoice && (() => {
        const m = activeInvoice.month;
        const effectiveUtils = getEffectiveUtilities(appSettings);
        const customFixedSum = effectiveUtils
          .filter((u) => u.type === 'fixed' && u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
          .reduce((sum, u) => sum + u.rate, 0);
        const defaultGarbage = Number(activeInvoice.row.garbageAmount ?? appSettings.defaultGarbageFee ?? 300);
        const billed = m.billed > 0 ? m.billed : (activeInvoice.row.rentAmount || 0) + defaultGarbage + customFixedSum;
        return (
          <InvoiceDispatchModal
            isOpen={Boolean(activeInvoice)}
            onClose={() => setActiveInvoice(null)}
            unitNumber={activeInvoice.row.unitNumber}
            unitType={activeInvoice.row.unitType}
            tenantId={activeInvoice.row.tenantId}
            unitId={activeInvoice.row.unitId}
            period={m.period}
            tenantName={activeInvoice.row.tenantName}
            tenantPhone={activeInvoice.row.tenantPhone}
            tenantEmail={activeInvoice.row.tenantEmail}
            tenantWhatsapp={activeInvoice.row.tenantWhatsapp}
            monthName={m.monthName}
            year={year}
            billedAmount={billed}
            paidAmount={m.paid}
            balanceAmount={m.balance > 0 ? m.balance : Math.max(0, billed - m.paid)}
            previousArrears={previousArrears}
            rentAmount={activeInvoice.row.rentAmount}
            garbageAmount={activeInvoice.row.garbageAmount || defaultGarbage}
            creditApplied={m.creditApplied}
            overpaidCredit={m.overpaid}
            carriedCredit={m.carriedCredit}
            priorMonths={priorMonths}
            bills={m.bills}
            payments={m.payments}
            monthsData={activeInvoice.row.months}
            onPaymentRecorded={() => refreshData(true)}
            paymentMethods={appSettings?.paymentMethods}
          />
        );
      })()}

      {/* BATCH INVOICE DISPATCH MODAL */}
      {showBatchModal && (
        <BatchInvoiceDispatchModal
          isOpen={showBatchModal}
          onClose={() => setShowBatchModal(false)}
          rows={rows}
          year={year}
          appSettings={appSettings}
        />
      )}
    </div>
  );
}
