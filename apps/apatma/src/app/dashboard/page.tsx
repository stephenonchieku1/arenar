'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';
import {
  Building2,
  Calendar,
  Download,
  Copy,
  Search,
  Check,
  CheckSquare,
  Square,
  Phone,
  RefreshCw,
  Send,
  Users,
  Receipt,
  AlertCircle,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  Filter,
  LayoutGrid,
  List,
  ArrowUpDown,
  PieChart,
  ChevronDown,
  ChevronUp,
  Layers,
  Sparkles,
  CheckCircle2,
  Clock,
  X,
  Play,
  SkipForward,
  FileSpreadsheet,
  Sliders,
  Sun,
  Moon,
  CreditCard,
  Wallet,
} from 'lucide-react';
import {
  getAllUnitsYearLedger,
  UnitYearLedgerRow,
  MonthData,
  MonthBill,
  MONTH_NAMES,
  isMonthBeforeMoveIn,
  generateStatementTextMessage,
  generateInvoiceDataForRow as generateInvoiceDataService,
} from '../../lib/ledgerService';
import { getAppSettings, getDefaultRentForUnitType, getEffectiveUtilities, CustomUtility, AppSettings, DEFAULT_SETTINGS } from '../../lib/settingsService';
import { formatUnitTypeFull, formatWhatsAppNumber, formatCurrency } from '../../lib/formatters';
import { sortFloorsAscending, compareUnitsOrRowsByFloor, resolveUnitFloor } from '../../lib/floorService';
import { useTheme } from '../../context/ThemeContext';
import { InvoiceDispatchModal } from '../../components/InvoiceDispatchModal';
import { YearSelector } from '../../components/YearSelector';
import { MonthSelector } from '../../components/MonthSelector';
import { ExportShareMenu } from '../../components/ExportShareMenu';
import { SearchInput } from '../../components/SearchInput';
import { ExportReportOptions } from '../../lib/exportService';
import { WhatsAppIcon, TextSmsIcon, GmailIcon } from '../../components/icons/BrandIcons';
import { Navbar } from '../../components/Navbar';
import { Tenant, Unit } from '../../types/database';
import { useData } from '../../context/DataContext';
import { NumberTicker } from '../../components/magicui/NumberTicker';
import { AppButton } from '../../components/AppButton';

export default function DashboardPage() {
  const { isDark, toggleTheme } = useTheme();
  const {
    units,
    tenants,
    ledgerRows: rows,
    appSettings,
    loading,
    isRefreshing,
    year,
    setYear,
    refreshData,
    displayUnits,
    displayTenants,
    activePropertyName: propertyName,
  } = useData();

  const [mounted, setMounted] = useState<boolean>(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(new Date().getMonth());
  const [selectedPaymentRow, setSelectedPaymentRow] = useState<UnitYearLedgerRow | null>(null);
  // View Mode: 'table' or 'grid'
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');

  // Filtering & Search
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | 'PARTIAL' | 'PAID'>('ALL');
  const [floorFilter, setFloorFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'unit' | 'tenant' | 'amount' | 'status'>('unit');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [isFilterSortOpen, setIsFilterSortOpen] = useState<boolean>(false);
  const filterSortRef = useRef<HTMLDivElement>(null);
  const [isStatusFilterDropdownOpen, setIsStatusFilterDropdownOpen] = useState<boolean>(false);
  const statusFilterDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (filterSortRef.current && !filterSortRef.current.contains(event.target as Node)) {
        setIsFilterSortOpen(false);
      }
      if (statusFilterDropdownRef.current && !statusFilterDropdownRef.current.contains(event.target as Node)) {
        setIsStatusFilterDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsFilterSortOpen(false);
        setIsStatusFilterDropdownOpen(false);
      }
    }
    if (isFilterSortOpen || isStatusFilterDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFilterSortOpen, isStatusFilterDropdownOpen]);

  // Copy States & Expanded Rows
  const [copiedBatch, setCopiedBatch] = useState<boolean>(false);
  const [copiedTenantId, setCopiedTenantId] = useState<string | null>(null);
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null);

  // Bulk Dispatch Modal & Queue State
  const [isBulkModalOpen, setIsBulkModalOpen] = useState<boolean>(false);
  const [bulkChannel, setBulkChannel] = useState<'whatsapp' | 'sms' | 'email'>('whatsapp');
  const [bulkQueueIndex, setBulkQueueIndex] = useState<number>(0);
  const [dispatchedUnitIds, setDispatchedUnitIds] = useState<Set<string>>(new Set());

  const activeMonthName = MONTH_NAMES[selectedMonthIndex];

  // Instant Progressive Ledger Rows:
  // 1. Uses fully hydrated ledgerRows if available
  // 2. Synthesizes instant placeholder rows from displayUnits & displayTenants if ledgerRows is still loading
  // This guarantees zero-blank screen when navigating to Dashboard!
  const effectiveRows = useMemo<UnitYearLedgerRow[]>(() => {
    if (rows && rows.length > 0) return rows;
    if (displayUnits && displayUnits.length > 0) {
      return displayUnits.map((u) => {
        const tenant = displayTenants.find((t) => t.unit_id === u.id);
        const defaultRent = getDefaultRentForUnitType(u.unit_type, appSettings);
        const effectiveRent = Number(u.rent_amount) > 0 ? Number(u.rent_amount) : defaultRent;
        const effectiveGarbage = Number(u.garbage_amount) > 0 ? Number(u.garbage_amount) : (appSettings.defaultGarbageFee || 200);

        const dummyMonths: MonthData[] = Array.from({ length: 12 }).map((_, mIdx) => ({
          monthIndex: mIdx,
          monthName: MONTH_NAMES[mIdx],
          period: `${year}-${String(mIdx + 1).padStart(2, '0')}`,
          billed: effectiveRent + effectiveGarbage,
          paid: 0,
          balance: effectiveRent + effectiveGarbage,
          status: 'UNPAID',
          isOccupied: Boolean(tenant),
          billIds: [],
          paymentIds: [],
          bills: [],
          payments: [],
        }));

        return {
          unitId: u.id,
          unitNumber: u.unit_number,
          unitType: u.unit_type || 'STANDARD',
          floorNumber: resolveUnitFloor(u),
          unitStatus: tenant ? 'OCCUPIED' : (u.status || 'VACANT'),
          tenantId: tenant?.id || null,
          tenantName: tenant?.name || null,
          tenantPhone: tenant?.phone || null,
          tenantWhatsapp: tenant?.whatsapp_number || tenant?.phone || null,
          tenantEmail: tenant?.email || null,
          tenantMoveInDate: tenant?.move_in_date || tenant?.created_at || null,
          rentAmount: effectiveRent,
          garbageAmount: effectiveGarbage,
          months: dummyMonths,
          totalBilled: (effectiveRent + effectiveGarbage) * 12,
          totalPaid: 0,
          totalBalance: (effectiveRent + effectiveGarbage) * 12,
        };
      });
    }
    return [];
  }, [rows, displayUnits, displayTenants, year, appSettings]);

  // Selected Units for Batch Operations — initialized immediately to all occupied units
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<string>>(() => {
    const occupiedSet = new Set<string>();
    const list = rows.length > 0 ? rows : displayUnits;
    list.forEach((r: any) => {
      const isOccupied = r.tenantId && r.tenantName ? true : displayTenants.some((t) => t.unit_id === (r.unitId || r.id));
      if (isOccupied) occupiedSet.add(r.unitId || r.id);
    });
    return occupiedSet;
  });

  // Automatically select occupied units when effectiveRows load or change
  useEffect(() => {
    if (effectiveRows && effectiveRows.length > 0) {
      setSelectedUnitIds((prev) => {
        if (prev.size > 0) return prev;
        const occupiedSet = new Set<string>();
        effectiveRows.forEach((r) => {
          if (r.tenantId && r.tenantName) occupiedSet.add(r.unitId);
        });
        return occupiedSet;
      });
    }
  }, [effectiveRows]);

  // Extract Available Floors across all building units
  const availableFloors = useMemo(() => {
    const floorsSet = new Set<string>();
    effectiveRows.forEach((r) => {
      if (r.floorNumber) floorsSet.add(r.floorNumber);
    });

    if (appSettings.buildingFloors) {
      appSettings.buildingFloors.forEach((f) => floorsSet.add(f));
    }

    return sortFloorsAscending(Array.from(floorsSet));
  }, [effectiveRows, appSettings]);

  // Memoized Invoice & Charges Generation for Current Month and Year (unified with ledgerService)
  const generateInvoiceDataForRow = useCallback(
    (row: UnitYearLedgerRow) => {
      return generateInvoiceDataService(
        row,
        selectedMonthIndex,
        year,
        propertyName,
        appSettings
      );
    },
    [selectedMonthIndex, year, propertyName, appSettings]
  );

  // Filter & Sort Rows
  const filteredRows = useMemo(() => {
    const filtered = effectiveRows.filter((r) => {
      // Search filter
      const q = searchFilter.toLowerCase().trim();
      const matchesSearch =
        !q ||
        r.unitNumber.toLowerCase().includes(q) ||
        (r.tenantName && r.tenantName.toLowerCase().includes(q));

      if (!matchesSearch) return false;

      // Floor filter
      if (floorFilter !== 'ALL' && r.floorNumber !== floorFilter) {
        return false;
      }

      // Status filter
      if (statusFilter === 'ALL') return true;
      const data = generateInvoiceDataForRow(r);

      if (statusFilter === 'PAID') return data.isPaid;
      if (statusFilter === 'PARTIAL') return data.isPartial;
      if (statusFilter === 'UNPAID') return !data.isPaid && !data.isPartial && data.totalPayableWithArrears > 0;

      return true;
    });

    // Sorting
    return [...filtered].sort((a, b) => {
      const dataA = generateInvoiceDataForRow(a);
      const dataB = generateInvoiceDataForRow(b);

      let comp = 0;
      if (sortBy === 'unit') {
        comp = compareUnitsOrRowsByFloor(a.floorNumber, a.unitNumber, b.floorNumber, b.unitNumber);
      } else if (sortBy === 'tenant') {
        comp = (a.tenantName || 'ZZZ').localeCompare(b.tenantName || 'ZZZ');
      } else if (sortBy === 'amount') {
        comp = dataA.totalPayableWithArrears - dataB.totalPayableWithArrears;
      } else if (sortBy === 'status') {
        const score = (d: typeof dataA) => (d.isPaid ? 3 : d.isPartial ? 2 : 1);
        comp = score(dataA) - score(dataB);
      }
      return sortAsc ? comp : -comp;
    });
  }, [effectiveRows, searchFilter, floorFilter, statusFilter, sortBy, sortAsc, generateInvoiceDataForRow]);

  // Active Configured Utilities
  const activeUtilities = useMemo(() => getEffectiveUtilities(appSettings), [appSettings]);

  // Dynamic Table Totals across filtered rows
  const tableTotals = useMemo(() => {
    let totalRent = 0;
    let totalBilled = 0;
    let totalArrears = 0;
    let totalCreditApplied = 0;
    let totalCarriedCredit = 0;
    let totalPayable = 0;
    let paidCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;
    const utilTotals: Record<string, number> = {};

    activeUtilities.forEach((u) => {
      utilTotals[u.id] = 0;
    });

    filteredRows.forEach((row) => {
      const data = generateInvoiceDataForRow(row);
      totalRent += data.rentAmt || 0;
      totalBilled += data.monthBilledActual || 0;
      totalArrears += data.previousArrears || 0;
      totalCreditApplied += data.creditApplied || 0;
      totalCarriedCredit += data.carriedCredit || 0;
      totalPayable += data.totalPayableWithArrears || 0;

      if (data.isPaid) paidCount++;
      else if (data.isPartial) partialCount++;
      else if (data.totalPayableWithArrears > 0) unpaidCount++;

      activeUtilities.forEach((u) => {
        utilTotals[u.id] = (utilTotals[u.id] || 0) + (data.utilityAmounts[u.id] || 0);
      });
    });

    return {
      totalRent,
      totalBilled,
      totalArrears,
      totalCreditApplied,
      totalCarriedCredit,
      totalPayable,
      paidCount,
      partialCount,
      unpaidCount,
      utilTotals,
    };
  }, [filteredRows, generateInvoiceDataForRow, activeUtilities]);

  // Select / Deselect All
  const toggleSelectAll = () => {
    if (selectedUnitIds.size === filteredRows.length) {
      setSelectedUnitIds(new Set());
    } else {
      const newSet = new Set<string>();
      filteredRows.forEach((r) => newSet.add(r.unitId));
      setSelectedUnitIds(newSet);
    }
  };

  const toggleSelectUnit = (unitId: string) => {
    const next = new Set(selectedUnitIds);
    if (next.has(unitId)) next.delete(unitId);
    else next.add(unitId);
    setSelectedUnitIds(next);
  };

  // Selected Invoices Data (defaults to all occupied units so KPIs and totals are never 0 on navigation)
  const selectedData = useMemo(() => {
    const targetRows =
      selectedUnitIds.size > 0
        ? effectiveRows.filter((r) => selectedUnitIds.has(r.unitId))
        : effectiveRows.filter((r) => r.tenantId && r.tenantName);

    return targetRows.map((r) => generateInvoiceDataForRow(r));
  }, [effectiveRows, selectedUnitIds, generateInvoiceDataForRow]);

  // Aggregate Insights & Progress Calculations
  const metrics = useMemo(() => {
    const currentBilled = selectedData.reduce((sum, d) => sum + d.monthBilledActual, 0);
    const arrearsBilled = selectedData.reduce((sum, d) => sum + d.previousArrears, 0);
    const grandTotal = selectedData.reduce((sum, d) => sum + d.totalPayableWithArrears, 0);
    const totalPaid = selectedData.reduce((sum, d) => sum + d.month.paid, 0);
    const collectionRate = grandTotal > 0 ? Math.round((totalPaid / grandTotal) * 100) : 0;

    const paidCount = selectedData.filter((d) => d.isPaid).length;
    const partialCount = selectedData.filter((d) => d.isPartial).length;
    const unpaidCount = selectedData.filter((d) => !d.isPaid && !d.isPartial).length;

    return {
      currentBilled,
      arrearsBilled,
      grandTotal,
      totalPaid,
      collectionRate,
      paidCount,
      partialCount,
      unpaidCount,
    };
  }, [selectedData]);

  // Universal Export & Share Configuration for Monthly Bills & Rent Roll
  const monthlyBillsExportOptions = useMemo<ExportReportOptions<any>>(() => {
    const customUtilCols = activeUtilities
      .filter(
        (u) =>
          u.id !== 'util_garbage' &&
          u.id !== 'util_water' &&
          !u.name.toLowerCase().includes('garbage') &&
          !u.name.toLowerCase().includes('water')
      )
      .map((u) => ({
        header: `${u.name} (KES)`,
        accessor: (d: any) =>
          formatCurrency(d.utilityAmounts[u.id] || (u.type === 'fixed' ? u.rate : 0)),
        align: 'right' as const,
      }));

    return {
      title: `${activeMonthName} ${year} Monthly Bills & Rent Roll`,
      subtitle: `Property Invoicing Statement & Rent Register`,
      filename: `Monthly_Bills_${propertyName ? propertyName.replace(/\s+/g, '_') : 'All'}_${activeMonthName}_${year}`,
      propertyName: propertyName || 'Apatma Heights',
      dateRange: `${activeMonthName} ${year}`,
      summaryCards: [
        {
          label: `Total Billed (${activeMonthName})`,
          value: formatCurrency(metrics.currentBilled),
          highlight: true,
        },
        { label: 'Total Collected', value: formatCurrency(metrics.totalPaid) },
        { label: 'Total Payable', value: formatCurrency(metrics.grandTotal) },
        {
          label: 'Collection Rate',
          value: `${metrics.collectionRate}% (${metrics.paidCount} of ${selectedData.length} Units Paid)`,
        },
      ],
      columns: [
        { header: 'Unit', accessor: (d: any) => (d.row.unitNumber || '').replace(/^unit\s+/i, ''), align: 'left', width: '60px' },
        { header: 'Tenant Name', accessor: (d: any) => d.row.tenantName || 'VACANT', align: 'left', width: '130px' },
        { header: 'Phone', accessor: (d: any) => d.row.tenantPhone || '-', align: 'left', width: '100px' },
        { header: 'Type', accessor: (d: any) => formatUnitTypeFull(d.row.unitType), align: 'left', width: '85px' },
        { header: 'Rent (KES)', accessor: (d: any) => formatCurrency(d.rentAmt), align: 'right', width: '90px' },
        { header: 'Garbage (KES)', accessor: (d: any) => formatCurrency(d.garbageAmt), align: 'right', width: '85px' },
        { header: 'Water (KES)', accessor: (d: any) => formatCurrency(d.waterAmt), align: 'right', width: '85px' },
        {
          header: 'Units Consumed',
          accessor: (d: any) => {
            if (!d.waterBill) return '-';
            const cons =
              d.waterBill.consumption !== undefined && d.waterBill.consumption !== null
                ? Number(d.waterBill.consumption)
                : d.waterBill.current_reading !== undefined && d.waterBill.previous_reading !== undefined
                  ? Math.max(0, Number(d.waterBill.current_reading) - Number(d.waterBill.previous_reading))
                  : 0;
            return `${cons} units`;
          },
          align: 'right',
          width: '85px',
        },
        ...customUtilCols,
        {
          header: 'Billed This Mo',
          accessor: (d: any) => formatCurrency(d.monthBilledActual),
          align: 'right',
          width: '95px',
        },
        {
          header: 'Prior Arrears',
          accessor: (d: any) => formatCurrency(d.previousArrears),
          align: 'right',
          width: '90px',
        },
        {
          header: 'Total Payable',
          accessor: (d: any) => formatCurrency(d.totalPayableWithArrears),
          align: 'right',
          width: '95px',
        },
        {
          header: 'Paid (KES)',
          accessor: (d: any) => formatCurrency(d.month.paid),
          align: 'right',
          width: '90px',
        },
        {
          header: 'Balance (KES)',
          accessor: (d: any) => formatCurrency(d.netBalanceWithArrears),
          align: 'right',
          width: '95px',
        },
        {
          header: 'Status',
          accessor: (d: any) =>
            d.isPaid
              ? 'PAID'
              : d.isPartial
                ? 'PARTIAL'
                : d.totalPayableWithArrears === 0
                  ? 'NO BILL'
                  : 'UNPAID',
          align: 'center',
          width: '80px',
        },
      ],
      data: selectedData,
      orientation: 'landscape',
    };
  }, [selectedData, activeMonthName, year, propertyName, metrics, activeUtilities]);

  // Copy Single Statement
  const handleCopySingleStatement = (row: UnitYearLedgerRow) => {
    const data = generateInvoiceDataForRow(row);
    navigator.clipboard.writeText(data.textMessage);
    setCopiedTenantId(row.tenantId);
    setTimeout(() => setCopiedTenantId(null), 2500);
  };

  // Copy Batch Statements
  const handleCopyBatchStatements = () => {
    if (selectedData.length === 0) return;
    const combined = selectedData.map((d) => d.textMessage).join('\n\n\n');
    navigator.clipboard.writeText(combined);
    setCopiedBatch(true);
    setTimeout(() => setCopiedBatch(false), 3000);
  };

  // Export CSV Function
  const handleExportCSV = () => {
    if (selectedData.length === 0) return;

    const headers = [
      'Unit Number',
      'Tenant Name',
      'Tenant Phone',
      'Tenant Email',
      'Billing Month',
      'Year',
      'House Rent (KES)',
      'Garbage Fee (KES)',
      'Water Bill (KES)',
      'Units Consumed',
      'Current Month Billed (KES)',
      'Prior Arrears (KES)',
      'Total Amount Payable (KES)',
      'Total Amount Paid (KES)',
      'Net Outstanding Arrears (KES)',
      'Payment Status',
    ];

    const csvRows = [headers.join(',')];

    selectedData.forEach((d) => {
      const cons = d.waterBill
        ? d.waterBill.consumption !== undefined && d.waterBill.consumption !== null
          ? Number(d.waterBill.consumption)
          : d.waterBill.current_reading !== undefined && d.waterBill.previous_reading !== undefined
            ? Math.max(0, Number(d.waterBill.current_reading) - Number(d.waterBill.previous_reading))
            : 0
        : 0;
      const unitsConsumed = d.waterBill ? `${cons} units` : '-';

      const rowValues = [
        `"${d.row.unitNumber}"`,
        `"${(d.row.tenantName || 'N/A').replace(/"/g, '""')}"`,
        `"${d.row.tenantPhone || 'N/A'}"`,
        `"${d.row.tenantEmail || 'N/A'}"`,
        `"${activeMonthName}"`,
        `"${year}"`,
        d.rentAmt,
        d.garbageAmt,
        d.waterAmt,
        `"${unitsConsumed}"`,
        d.monthBilledActual,
        d.previousArrears,
        d.totalPayableWithArrears,
        d.month.paid,
        d.netBalanceWithArrears,
        `"${d.isPaid ? 'PAID' : d.isPartial ? 'PARTIALLY PAID' : d.totalPayableWithArrears === 0 ? 'NO BILL' : 'UNPAID'}"`,
      ];

      csvRows.push(rowValues.join(','));
    });

    const csvString = csvRows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Monthly_Bills_${activeMonthName}_${year}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Bulk Dispatch Handler (Step-Through Queue)
  const activeQueueItem = selectedData[bulkQueueIndex] || null;

  const handleOpenBulkModal = () => {
    setBulkQueueIndex(0);
    setIsBulkModalOpen(true);
  };

  const handleSendCurrentQueueItem = () => {
    if (!activeQueueItem) return;

    if (bulkChannel === 'whatsapp') {
      window.open(activeQueueItem.whatsappUrl, '_blank');
    } else if (bulkChannel === 'sms') {
      window.location.href = activeQueueItem.smsUrl;
    } else if (bulkChannel === 'email') {
      window.location.href = activeQueueItem.mailtoUrl;
    }

    setDispatchedUnitIds((prev) => new Set(prev).add(activeQueueItem.row.unitId));

    if (bulkQueueIndex < selectedData.length - 1) {
      setBulkQueueIndex((prev) => prev + 1);
    }
  };

  const handleSkipCurrentQueueItem = () => {
    if (bulkQueueIndex < selectedData.length - 1) {
      setBulkQueueIndex((prev) => prev + 1);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#f8fafc] dark:bg-[#070b14] text-slate-900 dark:text-slate-100 font-sans selection:bg-sky-500 selection:text-white transition-colors">
      {/* Top Main Navigation Bar */}
      <Navbar
        onRefresh={() => refreshData(true)}
        loading={isRefreshing}
      />

      {/* Main Dashboard Layout Container */}
      <div className="flex-1 flex flex-col pb-24">

        {/* Main Dashboard Body */}
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Executive Billing Overview Section */}
          <div className="space-y-3.5 sm:space-y-4">
            {/* Executive Header Banner Card */}
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {/* Visual Anchor: Grey Calendar Icon */}
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                </div>

                <h1 className="text-lg sm:text-xl md:text-2xl font-black tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                  <span className="text-sky-600 dark:text-sky-400">{activeMonthName} {year}</span> Billing Overview
                </h1>
              </div>

              {/* Month & Year Selectors */}
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
                <MonthSelector
                  monthIndex={selectedMonthIndex}
                  onChange={setSelectedMonthIndex}
                  size="sm"
                />
                <YearSelector year={year} onChange={setYear} size="sm" />
              </div>
            </div>

            {/* Individual KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
              {/* Card 1: Current Month Invoiced */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {activeMonthName} Invoiced
                    </span>
                    <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-100 dark:border-sky-900/60 flex items-center justify-center shrink-0">
                      <Receipt className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums mt-1">
                    <NumberTicker value={metrics.currentBilled} prefix="KSh " duration={1000} />
                  </div>
                </div>
                <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    New charges logged this month
                  </span>
                </div>
              </div>

              {/* Card 2: Prior Arrears */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Prior Arrears
                    </span>
                    <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-900/60 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums mt-1">
                    <NumberTicker value={metrics.arrearsBilled} prefix="KSh " duration={1000} />
                  </div>
                </div>
                <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500" suppressHydrationWarning>
                    {mounted && metrics.arrearsBilled > 0 ? 'Unpaid balance from past months' : 'No prior arrears'}
                  </span>
                </div>
              </div>

              {/* Card 3: Grand Total Due */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200/60 dark:border-indigo-900/40 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-800 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Grand Total Due
                    </span>
                    <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/60 flex items-center justify-center shrink-0">
                      <Wallet className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums mt-1">
                    <NumberTicker value={metrics.grandTotal} prefix="KSh " duration={1000} />
                  </div>
                </div>
                <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    Current billed + prior balance
                  </span>
                </div>
              </div>

              {/* Card 4: Collection Progress / Total Collected */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Collection Progress
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/60 tabular-nums">
                        <NumberTicker value={metrics.collectionRate} suffix="%" duration={1000} />
                      </span>
                      <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/60 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">
                      <NumberTicker value={metrics.totalPaid} prefix="KSh " duration={1000} />
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums truncate flex items-baseline gap-0.5">
                      <span>/</span>
                      <NumberTicker value={metrics.grandTotal} prefix="KSh " duration={1000} />
                    </span>
                  </div>
                  {/* Progress Bar */}
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, metrics.collectionRate)}%` }}
                    />
                  </div>
                </div>
                <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  <span><NumberTicker value={metrics.paidCount} duration={800} /> Paid</span>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span><NumberTicker value={metrics.partialCount} duration={800} /> Partial</span>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span><NumberTicker value={metrics.unpaidCount} duration={800} /> Pending</span>
                </div>
              </div>
            </div>
          </div>

          {/* Filtering & Search Toolbar */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3.5">
            {/* Top Bar: Search, Floor, Sort & Primary Action Buttons */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Left: Search Bar Only */}
              <div className="w-full sm:w-auto">
                <SearchInput
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  wrapperClassName="w-full sm:w-72 shrink-0"
                />
              </div>

              {/* Right: Sort, Floor Filter, Bulk Send, View Switcher & Export */}
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end shrink-0">
                {/* Condensed Filter & Sort Dropdown */}
                <div className="relative shrink-0" ref={filterSortRef}>
                  <button
                    type="button"
                    onClick={() => setIsFilterSortOpen((prev) => !prev)}
                    className="px-3.5 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer active:scale-95"
                    title="Filter by floor and sort records"
                    aria-expanded={isFilterSortOpen}
                  >
                    <Sliders className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
                    <span>
                      {floorFilter !== 'ALL' ? `Floor: ${floorFilter}` : 'Filter & Sort'}
                    </span>
                    {(floorFilter !== 'ALL' || sortBy !== 'unit' || !sortAsc) && (
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${isFilterSortOpen ? 'rotate-180' : ''
                        }`}
                    />
                  </button>

                  {isFilterSortOpen && (
                    <div className="absolute top-full right-0 mt-2 w-64 p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150 space-y-3">
                      {/* Sort By Section */}
                      <div>
                        <div className="px-1.5 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <ArrowUpDown className="w-3 h-3 text-slate-400" />
                            <span>Sort By</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setSortAsc((prev) => !prev)}
                            className="text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:underline uppercase cursor-pointer"
                          >
                            {sortAsc ? 'Ascending ↑' : 'Descending ↓'}
                          </button>
                        </div>
                        <div className="space-y-0.5">
                          {[
                            { id: 'unit', label: 'Unit #' },
                            { id: 'tenant', label: 'Tenant Name' },
                            { id: 'amount', label: 'Amount Due' },
                            { id: 'status', label: 'Payment Status' },
                          ].map((item) => {
                            const isSelected = sortBy === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSortBy(item.id as any)}
                                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${isSelected
                                    ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                                  }`}
                              >
                                <span>{item.label}</span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Floor Filter Section (if floors available) */}
                      {availableFloors.length > 0 && (
                        <>
                          <div className="border-t border-slate-100 dark:border-slate-800" />
                          <div>
                            <div className="px-1.5 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                              <Layers className="w-3 h-3 text-slate-400" />
                              <span>Floor Filter</span>
                            </div>
                            <div className="space-y-0.5 max-h-36 overflow-y-auto">
                              {['ALL', ...availableFloors].map((f) => {
                                const isSelected = floorFilter === f;
                                return (
                                  <button
                                    key={f}
                                    type="button"
                                    onClick={() => setFloorFilter(f)}
                                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${isSelected
                                        ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                                      }`}
                                  >
                                    <span>{f === 'ALL' ? 'All Floors' : f}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}

                      {/* Reset option if active */}
                      {(floorFilter !== 'ALL' || sortBy !== 'unit' || !sortAsc) && (
                        <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setFloorFilter('ALL');
                              setSortBy('unit');
                              setSortAsc(true);
                              setIsFilterSortOpen(false);
                            }}
                            className="w-full text-center py-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer uppercase tracking-wider"
                          >
                            Reset Filter & Sort
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Bulk Dispatch Button */}
                <AppButton
                  variant="dark"
                  onClick={handleOpenBulkModal}
                  disabled={selectedData.length === 0}
                  icon={<Send className="w-3.5 h-3.5 text-white" />}
                  title={selectedData.length === 0 ? 'No tenants selected' : `Bulk send to ${selectedData.length} tenants`}
                >
                  Bulk Send
                </AppButton>

                {/* View Mode Switcher (Export Attached Toggle) */}
                <div className="flex items-center bg-white dark:bg-slate-900/90 p-1 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 text-xs shrink-0 shadow-2xs gap-1">
                  <button
                    onClick={() => setViewMode('table')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 ${viewMode === 'table'
                        ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                        : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                      }`}
                    title="Compact Table View"
                  >
                    <List className="w-3.5 h-3.5 shrink-0" />
                    <span>Table</span>
                  </button>
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 ${viewMode === 'grid'
                        ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                        : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                      }`}
                    title="Card Grid View"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                    <span>Grid</span>
                  </button>
                </div>

                {/* Universal Export & Share Dropdown Menu */}
                <ExportShareMenu
                  options={monthlyBillsExportOptions}
                  label="EXPORT"
                  variant="outline"
                  size="sm"
                />
              </div>
            </div>

            {/* Bottom Row: Selection & Status Filters */}
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex-wrap">
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  onClick={toggleSelectAll}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-xs font-bold uppercase tracking-wider text-[#586c87] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer active:scale-95"
                >
                  {selectedUnitIds.size === filteredRows.length && filteredRows.length > 0 ? (
                    <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Square className="w-4 h-4 text-[#586c87] dark:text-slate-400" />
                  )}
                  <span suppressHydrationWarning>
                    {mounted && selectedUnitIds.size === filteredRows.length && filteredRows.length > 0
                      ? 'Deselect All'
                      : 'Select All'}
                  </span>
                </button>

                {/* Condensed Payment Status Filter */}
                <div className="relative shrink-0" ref={statusFilterDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsStatusFilterDropdownOpen((prev) => !prev)}
                    className="px-3 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer active:scale-95"
                    title="Filter by payment status"
                    aria-expanded={isStatusFilterDropdownOpen}
                  >
                    <Filter className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
                    <span suppressHydrationWarning>
                      Status: {
                        statusFilter === 'ALL'
                          ? (mounted ? `All (${effectiveRows.length})` : 'All')
                          : statusFilter === 'UNPAID'
                            ? 'Unpaid'
                            : statusFilter === 'PARTIAL'
                              ? 'Partial'
                              : 'Paid'
                      }
                    </span>
                    {statusFilter !== 'ALL' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${isStatusFilterDropdownOpen ? 'rotate-180' : ''
                        }`}
                    />
                  </button>

                  {isStatusFilterDropdownOpen && (
                    <div className="absolute bottom-full left-0 mb-2 w-52 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                      <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Payment Status
                      </div>
                      <div className="space-y-0.5">
                        {[
                          { id: 'ALL', label: mounted ? `All (${effectiveRows.length})` : 'All' },
                          { id: 'UNPAID', label: 'Unpaid' },
                          { id: 'PARTIAL', label: 'Partial' },
                          { id: 'PAID', label: 'Paid' },
                        ].map((item) => {
                          const isSelected = statusFilter === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setStatusFilter(item.id as any);
                                setIsStatusFilterDropdownOpen(false);
                              }}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${isSelected
                                  ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                                }`}
                            >
                              <span>{item.label}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Selection Status Badge */}
              <div suppressHydrationWarning className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {mounted ? `${selectedData.length} of ${filteredRows.length} unit${filteredRows.length === 1 ? '' : 's'} selected` : ''}
              </div>
            </div>
          </div>

          {/* HIGH-DENSITY RECORD DISPLAY (TABLE OR GRID) */}
          {!mounted || ((loading || isRefreshing) && effectiveRows.length === 0) ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-xs">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="animate-pulse flex items-center justify-between p-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-32" />
                      <div className="h-2.5 bg-slate-200 dark:bg-slate-800 rounded w-20" />
                    </div>
                  </div>
                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-24" />
                  <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded-xl w-20" />
                </div>
              ))}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="py-20 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3" suppressHydrationWarning>
              <Building2 className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white" suppressHydrationWarning>
                {effectiveRows.length === 0 ? 'No Units Registered' : 'No Matching Tenant Records'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto" suppressHydrationWarning>
                {effectiveRows.length === 0
                  ? 'No units were found for this property. Add units in the Units tab to begin managing collections.'
                  : `No occupied units match your current search, floor, or status filters for ${activeMonthName} ${year}.`}
              </p>
            </div>
          ) : viewMode === 'table' ? (
            /* COMPACT TABLE VIEW */
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="overflow-x-auto max-h-[calc(100vh-140px)] min-h-[420px] overflow-y-auto">
                <table className="w-full text-left text-xs border-separate border-spacing-0">
                  <thead className="sticky top-0 z-20 shadow-xs">
                    <tr className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-extrabold uppercase tracking-wider text-[10px]">
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-2 w-10 text-center border-b border-r border-slate-200 dark:border-slate-700 font-extrabold text-[10px] text-slate-500 uppercase tracking-wider">
                        #
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-3 w-10 text-center border-b border-r border-slate-200 dark:border-slate-700">
                        <button onClick={toggleSelectAll} className="cursor-pointer">
                          {selectedUnitIds.size === filteredRows.length && filteredRows.length > 0 ? (
                            <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-3 w-16 border-b border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">Unit</th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-4 border-b border-r border-slate-200 dark:border-slate-700">Tenant Name</th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-3 text-right border-b border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">Rent</th>
                      {activeUtilities.map((util) => (
                        <th
                          key={util.id}
                          className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-3 text-right border-b border-r border-slate-200 dark:border-slate-700 whitespace-nowrap"
                          title={`${util.name} (${util.type === 'fixed' ? `KSh ${util.rate.toLocaleString()} Fixed` : 'Metred Rate'})`}
                        >
                          {util.name}
                        </th>
                      ))}
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-3 text-right border-b border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">Month Billed</th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-3 text-right border-b border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">Prior Arrears</th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-3 text-right border-b border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">Carry Forward</th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-4 text-right border-b border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">Total Payable</th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-3 text-center border-b border-r border-slate-200 dark:border-slate-700">Payment</th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 py-3 px-4 text-right border-b border-slate-200 dark:border-slate-700">Quick Dispatch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredRows.map((row, idx) => {
                      const data = generateInvoiceDataForRow(row);
                      const isSelected = selectedUnitIds.has(row.unitId);
                      const isExpanded = expandedUnitId === row.unitId;
                      const isDispatched = dispatchedUnitIds.has(row.unitId);

                      return (
                        <React.Fragment key={row.unitId}>
                          <tr
                            className={`transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50 ${isSelected ? 'bg-sky-50/40 dark:bg-sky-950/20' : ''
                              }`}
                          >
                            <td className="py-3 px-2 text-center border-r border-b border-slate-200/80 dark:border-slate-800 font-mono text-xs font-bold text-slate-400 dark:text-slate-500 select-none w-10">
                              {idx + 1}
                            </td>

                            <td className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-800 w-10">
                              <button
                                onClick={() => toggleSelectUnit(row.unitId)}
                                className="cursor-pointer text-slate-400 hover:text-sky-600 transition-colors"
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                                ) : (
                                  <Square className="w-4 h-4 text-slate-300 dark:text-slate-600" />
                                )}
                              </button>
                            </td>

                            <td className="py-3 px-3 font-extrabold text-slate-900 dark:text-white border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap w-16">
                              <span>{(row.unitNumber || '').replace(/^unit\s+/i, '')}</span>
                            </td>

                            <td className="py-3 px-4 font-bold text-sky-700 dark:text-sky-400 border-r border-b border-slate-200/80 dark:border-slate-800">
                              <button
                                onClick={() =>
                                  setExpandedUnitId(isExpanded ? null : row.unitId)
                                }
                                className="hover:underline flex items-center gap-1 cursor-pointer text-left"
                              >
                                <span className="font-bold uppercase">{row.tenantName || 'Vacant / Unallocated'}</span>
                                {isDispatched && (
                                  <span className="px-1.5 py-0.2 text-[9px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold rounded">
                                    Sent ✓
                                  </span>
                                )}
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                )}
                              </button>
                            </td>

                            <td className="py-3 px-3 text-right font-medium text-slate-700 dark:text-slate-300 border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap font-mono">
                              KSh {data.rentAmt.toLocaleString()}
                            </td>

                            {activeUtilities.map((util) => {
                              const isWater = util.id === 'util_water' || util.name.toLowerCase().includes('water');
                              const amt = data.utilityAmounts[util.id] || 0;

                              if (isWater && data.isWaterBillMissing) {
                                return (
                                  <td
                                    key={util.id}
                                    className="py-3 px-3 text-right border-r border-b border-slate-200/80 dark:border-slate-800 bg-sky-500/10 dark:bg-sky-500/20 whitespace-nowrap"
                                  >
                                    <span className="inline-flex items-center justify-end gap-1 text-[11px] font-extrabold text-sky-700 dark:text-sky-300">
                                      <span>KSh 0</span>
                                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 uppercase">
                                        Pending
                                      </span>
                                    </span>
                                  </td>
                                );
                              }

                              return (
                                <td
                                  key={util.id}
                                  className="py-3 px-3 text-right font-medium text-slate-700 dark:text-slate-300 border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap font-mono"
                                >
                                  KSh {amt.toLocaleString()}
                                </td>
                              );
                            })}

                            <td className="py-3 px-3 text-right font-extrabold text-slate-900 dark:text-white border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap font-mono">
                              KSh {data.monthBilledActual.toLocaleString()}
                            </td>

                            <td className="py-3 px-3 text-right font-bold text-amber-700 dark:text-amber-400 border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap font-mono">
                              {data.previousArrears > 0 ? (
                                `KSh ${data.previousArrears.toLocaleString()}`
                              ) : (
                                <span className="text-slate-400 font-normal">KES 0</span>
                              )}
                            </td>

                            <td className="py-3 px-3 text-right font-bold border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap font-mono">
                              {data.carriedCredit > 0 ? (
                                <div
                                  className="flex flex-col items-end"
                                  title={`Remaining credit: KSh ${data.carriedCredit.toLocaleString()}${data.creditApplied > 0 ? ` (KSh ${data.creditApplied.toLocaleString()} applied this month)` : ''
                                    }`}
                                >
                                  <span className="text-emerald-700 dark:text-emerald-400 font-black">+KSh {data.carriedCredit.toLocaleString()}</span>
                                  {data.creditApplied > 0 ? (
                                    <span className="text-[10px] text-emerald-600 dark:text-emerald-500 font-semibold">
                                      ({data.creditApplied.toLocaleString()} applied)
                                    </span>
                                  ) : data.overpaidCredit > 0 ? (
                                    <span className="text-[10px] text-emerald-600 dark:text-emerald-500 font-normal">Overpayment</span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 font-normal">Prepaid Credit</span>
                                  )}
                                </div>
                              ) : data.creditApplied > 0 ? (
                                <div
                                  className="flex flex-col items-end"
                                  title={`Credit applied: KSh ${data.creditApplied.toLocaleString()} (Remaining: KES 0)`}
                                >
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">-KSh {data.creditApplied.toLocaleString()}</span>
                                  <span className="text-[10px] text-slate-400 font-normal">Fully Applied</span>
                                </div>
                              ) : data.overpaidCredit > 0 ? (
                                <div className="flex flex-col items-end">
                                  <span className="text-emerald-700 dark:text-emerald-400 font-black">+KSh {data.overpaidCredit.toLocaleString()}</span>
                                  <span className="text-[10px] text-emerald-600 dark:text-emerald-500 font-normal">Overpayment</span>
                                </div>
                              ) : (
                                <span className="text-slate-400 font-normal">KES 0</span>
                              )}
                            </td>

                            <td className="py-3 px-4 text-right font-black text-slate-900 dark:text-white text-sm border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap font-mono">
                              KSh {data.totalPayableWithArrears.toLocaleString()}
                            </td>

                            <td className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (row.tenantId) {
                                    setSelectedPaymentRow(row);
                                  }
                                }}
                                disabled={!row.tenantId}
                                className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border uppercase tracking-wider transition-all cursor-pointer inline-flex items-center justify-center gap-1 shadow-2xs ${data.isPaid
                                    ? 'border-emerald-400 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100'
                                    : data.isPartial
                                      ? 'border-amber-400 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100'
                                      : data.totalPayableWithArrears === 0
                                        ? 'border-slate-200 dark:border-slate-700 text-slate-500 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100'
                                        : 'border-sky-400 text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100'
                                  } ${!row.tenantId ? 'opacity-50 cursor-not-allowed' : ''}`}
                                title={row.tenantId ? `Update payment for Unit ${row.unitNumber}` : 'Vacant Unit'}
                              >
                                <CreditCard className="w-3 h-3 shrink-0" />
                                <span>
                                  {data.isPaid
                                    ? 'PAID ✓'
                                    : data.isPartial
                                      ? 'PARTIAL'
                                      : data.totalPayableWithArrears === 0
                                        ? 'NO BILL'
                                        : 'UPDATE PAYMENT'}
                                </span>
                              </button>
                            </td>

                            <td className="py-3 px-4 text-right border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => handleCopySingleStatement(row)}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                                  title="Copy Statement Text"
                                >
                                  {copiedTenantId === row.tenantId ? (
                                    <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                                  )}
                                </button>

                                {/* WhatsApp Dispatch */}
                                <a
                                  href={data.whatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => {
                                    if (data.whatsappUrl === '#' || (!row.tenantPhone && !row.tenantWhatsapp)) {
                                      e.preventDefault();
                                      alert(`No phone number recorded for ${row.tenantName || row.unitNumber}`);
                                    }
                                  }}
                                  className={`p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer shadow-2xs flex items-center justify-center active:scale-95 ${!row.tenantPhone && !row.tenantWhatsapp ? 'opacity-40 hover:opacity-75' : ''
                                    }`}
                                  title={
                                    row.tenantWhatsapp || row.tenantPhone
                                      ? `Send WhatsApp invoice to ${row.tenantName || 'Tenant'} (${row.tenantWhatsapp || row.tenantPhone})`
                                      : `No phone number recorded for ${row.tenantName || row.unitNumber}`
                                  }
                                  aria-label="Send via WhatsApp"
                                >
                                  <WhatsAppIcon className="w-3.5 h-3.5" />
                                </a>

                                {/* Text / SMS Dispatch */}
                                <a
                                  href={data.smsUrl}
                                  onClick={(e) => {
                                    if (data.smsUrl === '#' || (!row.tenantPhone && !row.tenantWhatsapp)) {
                                      e.preventDefault();
                                      alert(`No phone number recorded for ${row.tenantName || row.unitNumber}`);
                                    }
                                  }}
                                  className={`p-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-all cursor-pointer shadow-2xs flex items-center justify-center active:scale-95 ${!row.tenantPhone && !row.tenantWhatsapp ? 'opacity-40 hover:opacity-75' : ''
                                    }`}
                                  title={
                                    row.tenantPhone || row.tenantWhatsapp
                                      ? `Send Text/SMS invoice to ${row.tenantName || 'Tenant'} (${row.tenantPhone || row.tenantWhatsapp})`
                                      : `No phone number recorded for ${row.tenantName || row.unitNumber}`
                                  }
                                  aria-label="Send via Text (SMS)"
                                >
                                  <TextSmsIcon className="w-3.5 h-3.5" />
                                </a>

                                {/* Gmail Dispatch */}
                                <a
                                  href={data.mailtoUrl}
                                  onClick={(e) => {
                                    if (!row.tenantEmail) {
                                      e.preventDefault();
                                      alert(`No email address recorded for ${row.tenantName || row.unitNumber}`);
                                    }
                                  }}
                                  className={`p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition-all cursor-pointer shadow-2xs flex items-center justify-center active:scale-95 ${!row.tenantEmail ? 'opacity-40 hover:opacity-75' : ''
                                    }`}
                                  title={
                                    row.tenantEmail
                                      ? `Send Gmail invoice to ${row.tenantName || 'Tenant'} (${row.tenantEmail})`
                                      : `No email address recorded for ${row.tenantName || row.unitNumber}`
                                  }
                                  aria-label="Send via Gmail"
                                >
                                  <GmailIcon className="w-3.5 h-3.5" />
                                </a>
                              </div>
                            </td>
                          </tr>

                          {/* Expandable Inline Detail Drawer */}
                          {isExpanded && (
                            <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700">
                              <td colSpan={10 + activeUtilities.length} className="p-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                  <div className="space-y-2 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs">
                                    <div className="font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-1 flex justify-between">
                                      <span>Statement Text ({row.tenantName})</span>
                                      <span className="text-sky-600 dark:text-sky-400">Unit {row.unitNumber}</span>
                                    </div>
                                    <pre className="text-[11px] font-mono text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 p-2.5 rounded-lg overflow-x-auto whitespace-pre-wrap max-h-48 border border-slate-200/80 dark:border-slate-700">
                                      {data.textMessage}
                                    </pre>
                                  </div>

                                  <div className="space-y-2 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs">
                                    <div className="font-bold text-sky-600 dark:text-sky-400 border-b border-slate-100 dark:border-slate-800 pb-1">
                                      Prior Arrears Breakdown
                                    </div>
                                    {data.priorMonths.length > 0 ? (
                                      <div className="space-y-1">
                                        {data.priorMonths.map((pm) => (
                                          <div
                                            key={pm.monthName}
                                            className="flex justify-between items-center bg-slate-50 dark:bg-slate-800 p-2 rounded-lg border border-slate-100 dark:border-slate-700"
                                          >
                                            <span className="text-slate-800 dark:text-slate-200 font-semibold">
                                              {pm.monthName} {year}
                                            </span>
                                            <span className="font-bold text-slate-900 dark:text-white">
                                              KSh {pm.balance.toLocaleString()}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <p className="text-slate-500 italic">No prior arrears recorded.</p>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>

                  {/* STICKY TOTALS FOOTER ROW */}
                  <tfoot className="sticky bottom-0 z-20 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-md shadow-md border-t-2 border-slate-300 dark:border-slate-700 font-bold text-[11px]">
                    <tr className="text-slate-900 dark:text-white">
                      <td className="py-3 px-2 border-r border-slate-200 dark:border-slate-700 text-center font-extrabold text-slate-500 text-[10px]">
                        #
                      </td>
                      <td className="py-3 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-extrabold text-slate-500">
                        Σ
                      </td>
                      <td colSpan={2} className="py-3 px-3 border-r border-slate-200 dark:border-slate-700 font-extrabold tracking-wide uppercase">
                        Totals ({filteredRows.length} {filteredRows.length === 1 ? 'Unit' : 'Units'})
                      </td>
                      <td className="py-3 px-3 text-right border-r border-slate-200 dark:border-slate-700 font-extrabold text-slate-900 dark:text-white whitespace-nowrap font-mono">
                        KSh {tableTotals.totalRent.toLocaleString()}
                      </td>
                      {activeUtilities.map((util) => (
                        <td
                          key={util.id}
                          className="py-3 px-3 text-right border-r border-slate-200 dark:border-slate-700 font-extrabold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                        >
                          KSh {(tableTotals.utilTotals[util.id] || 0).toLocaleString()}
                        </td>
                      ))}
                      <td className="py-3 px-3 text-right border-r border-slate-200 dark:border-slate-700 font-black text-slate-900 dark:text-white whitespace-nowrap">
                        KSh {tableTotals.totalBilled.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right border-r border-slate-200 dark:border-slate-700 font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                        KSh {tableTotals.totalArrears.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right border-r border-slate-200 dark:border-slate-700 font-bold whitespace-nowrap">
                        {tableTotals.totalCarriedCredit > 0 ? (
                          <div className="flex flex-col items-end">
                            <span className="text-emerald-700 dark:text-emerald-400 font-black">+KSh {tableTotals.totalCarriedCredit.toLocaleString()}</span>
                            {tableTotals.totalCreditApplied > 0 && (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-500 font-semibold">({tableTotals.totalCreditApplied.toLocaleString()} applied)</span>
                            )}
                          </div>
                        ) : tableTotals.totalCreditApplied > 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">-KSh {tableTotals.totalCreditApplied.toLocaleString()}</span>
                        ) : (
                          <span className="text-slate-400 font-normal">KES 0</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right border-r border-slate-200 dark:border-slate-700 font-black text-sm text-sky-700 dark:text-sky-300 whitespace-nowrap">
                        KSh {tableTotals.totalPayable.toLocaleString()}
                      </td>
                      <td colSpan={2} className="py-3 px-3 text-center text-[10px] text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                        {tableTotals.paidCount} Paid • {tableTotals.partialCount} Partial • {tableTotals.unpaidCount} Pending
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            /* CARD GRID VIEW */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
              {filteredRows.map((row) => {
                const data = generateInvoiceDataForRow(row);
                const isSelected = selectedUnitIds.has(row.unitId);

                return (
                  <div
                    key={row.unitId}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border transition-all duration-200 p-4 sm:p-5 space-y-4 shadow-xs relative flex flex-col justify-between ${isSelected
                        ? 'border-sky-500 ring-2 ring-sky-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700 hover:shadow-md'
                      }`}
                  >
                    <div className="space-y-4">
                      {/* Header Row */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <button
                            onClick={() => toggleSelectUnit(row.unitId)}
                            className="mt-0.5 text-slate-400 hover:text-sky-600 transition-colors cursor-pointer"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                            )}
                          </button>

                          <div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-extrabold text-base text-slate-900 dark:text-white">
                                Unit {row.unitNumber}
                              </span>
                              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                - {formatUnitTypeFull(row.unitType)}
                              </span>
                            </div>
                            <div className="text-xs font-bold text-sky-700 dark:text-sky-400 uppercase">
                              {row.tenantName || 'Vacant / Unallocated'}
                            </div>
                          </div>
                        </div>

                        {/* Status Tag */}
                        <span
                          className={`px-2.5 py-0.5 text-[10px] font-bold rounded-md border uppercase tracking-wider shrink-0 ${data.isPaid
                              ? 'border-sky-600 text-sky-600 dark:text-sky-400 bg-white dark:bg-slate-900'
                              : data.isPartial
                                ? 'border-slate-800 dark:border-slate-400 text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800'
                                : data.totalPayableWithArrears === 0
                                  ? 'border-slate-200 dark:border-slate-700 text-slate-400 bg-slate-50 dark:bg-slate-800'
                                  : 'border-slate-400 text-slate-900 dark:text-white bg-white dark:bg-slate-900'
                            }`}
                        >
                          {data.isPaid
                            ? 'PAID ✓'
                            : data.isPartial
                              ? 'PARTIAL'
                              : data.totalPayableWithArrears === 0
                                ? 'NO BILL'
                                : 'UNPAID'}
                        </span>
                      </div>

                      {/* Unified Border Container */}
                      <div className="bg-slate-50/80 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-700/80 space-y-3 text-xs">
                        {/* Current Month Breakdown */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between items-center pb-1 border-b border-slate-200/60 dark:border-slate-700">
                            <span className="font-bold text-sky-700 dark:text-sky-400 underline decoration-sky-400 decoration-2 underline-offset-4">
                              Current Month ({activeMonthName})
                            </span>
                            <span className="text-slate-900 dark:text-white font-extrabold text-xs">
                              KSh {data.monthBilledActual.toLocaleString()}
                            </span>
                          </div>

                          <div className="space-y-1 pt-0.5 text-slate-700 dark:text-slate-300">
                            {data.itemizedCurrent.map((item) => {
                              const isMissingWater = item.bill_type === 'WATER' && data.isWaterBillMissing;
                              return (
                                <div
                                  key={item.bill_type}
                                  className={`flex justify-between items-center transition-colors ${isMissingWater
                                      ? 'bg-sky-500/10 dark:bg-sky-500/20 px-2 py-1 rounded-lg border border-sky-400/30'
                                      : ''
                                    }`}
                                >
                                  <span
                                    className={
                                      isMissingWater
                                        ? 'font-bold text-sky-800 dark:text-sky-300'
                                        : 'font-medium text-slate-600 dark:text-slate-400'
                                    }
                                  >
                                    {item.label}:
                                  </span>
                                  <span
                                    className={
                                      isMissingWater
                                        ? 'font-extrabold text-sky-800 dark:text-sky-300'
                                        : 'font-bold text-slate-900 dark:text-white'
                                    }
                                  >
                                    KSh {item.amount.toLocaleString()}
                                  </span>
                                </div>
                              );
                            })}

                            {data.itemizedCurrent.length === 0 && (
                              <p className="text-[11px] text-slate-400 italic">
                                {data.isFutureMonth
                                  ? 'Future month - no billing records logged.'
                                  : 'No billed charges for this period.'}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Prior Arrears Section */}
                        {data.previousArrears > 0 && (
                          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 space-y-1.5">
                            <div className="flex justify-between items-center pb-1 border-b border-slate-200/60 dark:border-slate-700">
                              <span className="font-bold text-sky-700 dark:text-sky-400 underline decoration-sky-400 decoration-2 underline-offset-4">
                                Prior Arrears:
                              </span>
                              <span className="font-black text-slate-900 dark:text-white">
                                KSh {data.previousArrears.toLocaleString()}
                              </span>
                            </div>

                            {data.priorMonths.length > 0 && (
                              <div className="space-y-1 pt-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                                {data.priorMonths.map((m) => (
                                  <div key={m.monthName} className="flex justify-between items-center">
                                    <span className="text-slate-600 dark:text-slate-400">{m.monthName} {year}</span>
                                    <span className="font-bold text-slate-900 dark:text-white">
                                      KSh {m.balance.toLocaleString()}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Carry Forward Credit Section */}
                        {(data.carriedCredit > 0 || data.creditApplied > 0 || data.overpaidCredit > 0) && (
                          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 flex justify-between items-center text-xs">
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">Carry Forward:</span>
                            <span className="font-extrabold text-emerald-700 dark:text-emerald-400">
                              {data.carriedCredit > 0 && data.creditApplied > 0
                                ? `+KSh ${data.carriedCredit.toLocaleString()} (${data.creditApplied.toLocaleString()} applied)`
                                : data.carriedCredit > 0
                                  ? `+KSh ${data.carriedCredit.toLocaleString()}`
                                  : data.creditApplied > 0
                                    ? `-KSh ${data.creditApplied.toLocaleString()} (Applied)`
                                    : `+KSh ${data.overpaidCredit.toLocaleString()}`}
                            </span>
                          </div>
                        )}

                        {/* Dedicated Total Due Row */}
                        <div className="pt-2.5 border-t border-slate-200/90 dark:border-slate-700 flex items-center justify-between">
                          <span className="font-extrabold text-sky-700 dark:text-sky-400 text-xs tracking-wider uppercase underline decoration-sky-400 decoration-2 underline-offset-4">
                            TOTAL DUE
                          </span>
                          <span className="text-xl font-black text-slate-900 dark:text-white">
                            KSh {data.totalPayableWithArrears.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons Row */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-3">
                      <button
                        onClick={() => handleCopySingleStatement(row)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Copy Statement Text"
                      >
                        {copiedTenantId === row.tenantId ? (
                          <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>Copy</span>
                      </button>

                      <a
                        href={data.whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                        title="Send WhatsApp Invoice"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>

                      <a
                        href={data.smsUrl}
                        className="px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                        title="Send Direct SMS"
                      >
                        <TextSmsIcon className="w-3.5 h-3.5" />
                        <span>SMS</span>
                      </a>

                      <a
                        href={data.mailtoUrl}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                        title="Send Gmail Invoice"
                      >
                        <GmailIcon className="w-3.5 h-3.5" />
                        <span>Gmail</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* BULK DISPATCH QUEUE MODAL */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-slate-900 to-indigo-950 p-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Automated Bulk Dispatcher</h3>
                  <p className="text-xs text-slate-300">
                    Step through {selectedData.length} selected tenants via WhatsApp, SMS, or Email
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsBulkModalOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Channel Tabs */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Dispatch Channel:
              </span>
              <div className="flex items-center bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs text-xs font-bold">
                <button
                  onClick={() => setBulkChannel('whatsapp')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${bulkChannel === 'whatsapp'
                      ? 'bg-emerald-500 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <WhatsAppIcon className="w-3.5 h-3.5" />
                  <span>WhatsApp Queue</span>
                </button>

                <button
                  onClick={() => setBulkChannel('sms')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${bulkChannel === 'sms'
                      ? 'bg-sky-500 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <TextSmsIcon className="w-3.5 h-3.5" />
                  <span>SMS Queue</span>
                </button>

                <button
                  onClick={() => setBulkChannel('email')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${bulkChannel === 'email'
                      ? 'bg-rose-500 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <GmailIcon className="w-3.5 h-3.5" />
                  <span>Gmail Queue</span>
                </button>
              </div>
            </div>

            {/* Active Queue Item Card */}
            {activeQueueItem ? (
              <div className="p-6 space-y-5">
                {/* Queue Progress Indicator */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      Sending Queue Progress: Tenant {bulkQueueIndex + 1} of {selectedData.length}
                    </span>
                    <span className="font-extrabold text-sky-600 dark:text-sky-400">
                      {Math.round(((bulkQueueIndex + 1) / selectedData.length) * 100)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200 dark:border-slate-700">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-indigo-600 transition-all duration-300"
                      style={{
                        width: `${((bulkQueueIndex + 1) / selectedData.length) * 100}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Tenant Target Details */}
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Current Recipient</div>
                      <div className="text-lg font-black text-slate-900 dark:text-white">{activeQueueItem.row.tenantName}</div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 font-semibold">
                        Unit {activeQueueItem.row.unitNumber} - {formatUnitTypeFull(activeQueueItem.row.unitType)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Total Amount Due</div>
                      <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                        KSh {activeQueueItem.totalPayableWithArrears.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs border-t border-slate-200/80 dark:border-slate-700 pt-2 text-slate-600 dark:text-slate-400">
                    <div>Phone: <strong className="text-slate-900 dark:text-white">{activeQueueItem.row.tenantPhone || 'N/A'}</strong></div>
                    <div>Email: <strong className="text-slate-900 dark:text-white">{activeQueueItem.row.tenantEmail || 'N/A'}</strong></div>
                  </div>
                </div>

                {/* Message Body Preview */}
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                    Message Body Preview:
                  </div>
                  <pre className="text-xs font-mono text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 p-3 rounded-xl max-h-36 overflow-y-auto whitespace-pre-wrap border border-slate-200 dark:border-slate-700">
                    {activeQueueItem.textMessage}
                  </pre>
                </div>

                {/* Queue Control Buttons */}
                <div className="flex items-center justify-between gap-3 pt-2">
                  <button
                    onClick={handleSkipCurrentQueueItem}
                    disabled={bulkQueueIndex >= selectedData.length - 1}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <SkipForward className="w-4 h-4" />
                    <span>Skip Tenant</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleCopyBatchStatements}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Copy All Text</span>
                    </button>

                    <button
                      onClick={handleSendCurrentQueueItem}
                      className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer ${bulkChannel === 'whatsapp'
                          ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                          : bulkChannel === 'sms'
                            ? 'bg-sky-600 hover:bg-sky-700 shadow-sky-600/20'
                            : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
                        }`}
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>
                        Send via {bulkChannel === 'email' ? 'GMAIL' : bulkChannel.toUpperCase()} ({bulkQueueIndex + 1}/{selectedData.length})
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Bulk Queue Completed!</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All {selectedData.length} tenant billing statements have been processed.
                </p>
                <button
                  onClick={() => setIsBulkModalOpen(false)}
                  className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white font-bold text-xs cursor-pointer"
                >
                  Close Dispatcher
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SINGLE PAYMENT UPDATE MODAL */}
      {selectedPaymentRow && (() => {
        const data = generateInvoiceDataForRow(selectedPaymentRow);
        const periodStr = `${year}-${String(selectedMonthIndex + 1).padStart(2, '0')}`;
        return (
          <InvoiceDispatchModal
            isOpen={Boolean(selectedPaymentRow)}
            onClose={() => setSelectedPaymentRow(null)}
            unitNumber={selectedPaymentRow.unitNumber}
            unitType={selectedPaymentRow.unitType}
            tenantId={selectedPaymentRow.tenantId}
            unitId={selectedPaymentRow.unitId}
            period={periodStr}
            tenantName={selectedPaymentRow.tenantName}
            tenantPhone={selectedPaymentRow.tenantPhone}
            tenantEmail={selectedPaymentRow.tenantEmail}
            tenantWhatsapp={selectedPaymentRow.tenantWhatsapp}
            monthName={activeMonthName}
            year={year}
            billedAmount={data.monthBilledActual}
            paidAmount={data.month.paid}
            balanceAmount={data.netBalanceWithArrears}
            previousArrears={data.previousArrears}
            rentAmount={selectedPaymentRow.rentAmount}
            garbageAmount={selectedPaymentRow.garbageAmount}
            creditApplied={data.creditApplied}
            overpaidCredit={data.overpaidCredit}
            carriedCredit={data.carriedCredit}
            bills={data.month.bills as any}
            payments={data.month.payments}
            monthsData={selectedPaymentRow.months}
            onPaymentRecorded={() => {
              refreshData(true);
              setSelectedPaymentRow(null);
            }}
          />
        );
      })()}
    </div>
  );
}
