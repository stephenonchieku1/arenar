'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Receipt,
  Search,
  Calendar,
  Send,
  FileText,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Printer,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  MessageSquare,
  ChevronDown,
  Copy,
  Check,
  Phone,
  Mail,
  Play,
  SkipForward,
  Filter,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { formatCurrency, formatUnitTypeFull, formatWhatsAppNumber } from '../../lib/formatters';
import {
  MONTH_NAMES,
  UnitYearLedgerRow,
  MonthData,
  createBillItem,
  batchCreateBillItems,
  CreateBillItemInput,
  isMonthBeforeMoveIn,
  generateStatementTextMessage,
  generateInvoiceDataForRow,
  InvoiceDispatchData,
} from '../../lib/ledgerService';
import { getEffectiveUtilities, formatPaymentMethodsText } from '../../lib/settingsService';
import { getCurrentUserOrgId } from '../../lib/propertyService';
import { InvoiceDispatchModal } from '../../components/InvoiceDispatchModal';
import { BatchInvoiceDispatchModal } from '../../components/BatchInvoiceDispatchModal';
import { InvoiceSheetModal } from '../../components/InvoiceSheetModal';
import { AppButton } from '../../components/AppButton';
import { SearchInput } from '../../components/SearchInput';
import { WhatsAppIcon, TextSmsIcon, GmailIcon } from '../../components/icons/BrandIcons';

type InvoiceFilterStatus = 'all' | 'unpaid' | 'partial' | 'paid' | 'overdue';

interface ComputedInvoiceRow extends InvoiceDispatchData {
  status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'OVERDUE';
  billed: number;
  paid: number;
  balance: number;
  isOverdue: boolean;
  lineItemsSummary: string[];
}

export default function InvoicesPage() {
  const {
    ledgerRows,
    activePropertyId,
    activePropertyName,
    appSettings,
    year,
    setYear,
    refreshData,
    loading,
    units,
    tenants,
  } = useData();

  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();

  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(currentMonthIdx);
  const [filterStatus, setFilterStatus] = useState<InvoiceFilterStatus>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [mounted, setMounted] = useState<boolean>(false);
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState<boolean>(false);
  const monthPickerRef = useRef<HTMLDivElement>(null);
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState<boolean>(false);
  const filterDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Handle click outside and Escape key to close month picker and filter dropdowns
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (monthPickerRef.current && !monthPickerRef.current.contains(event.target as Node)) {
        setIsMonthPickerOpen(false);
      }
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target as Node)) {
        setIsFilterDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsMonthPickerOpen(false);
        setIsFilterDropdownOpen(false);
      }
    }
    if (isMonthPickerOpen || isFilterDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMonthPickerOpen, isFilterDropdownOpen]);

  const isFutureMonth = year > currentYear || (year === currentYear && selectedMonthIndex > currentMonthIdx);

  // Modals state
  const [activeInvoice, setActiveInvoice] = useState<{
    row: UnitYearLedgerRow;
    month: MonthData;
    initialTab?: 'PAYMENTS' | 'STATEMENT';
  } | null>(null);
  const [showBatchModal, setShowBatchModal] = useState<boolean>(false);
  const [showGenerateModal, setShowGenerateModal] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [generateResult, setGenerateResult] = useState<string | null>(null);

  const monthName = MONTH_NAMES[selectedMonthIndex];
  const period = `${year}-${String(selectedMonthIndex + 1).padStart(2, '0')}`;

  // Month navigation helpers
  const handlePrevMonth = () => {
    if (selectedMonthIndex === 0) {
      setSelectedMonthIndex(11);
      setYear((prev) => prev - 1);
    } else {
      setSelectedMonthIndex((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonthIndex === 11) {
      setSelectedMonthIndex(0);
      setYear((prev) => prev + 1);
    } else {
      setSelectedMonthIndex((prev) => prev + 1);
    }
  };

  // Compute invoices for the selected month across active occupied units
  const computedInvoices = useMemo<ComputedInvoiceRow[]>(() => {
    // Invoices for coming months should not be generated or computed
    if (isFutureMonth) {
      return [];
    }

    const dueDay = appSettings.rentDueDay || 5;
    const graceDays = appSettings.gracePeriodDays || 5;
    const invoicePrefix = appSettings.invoicePrefix || 'INV';
    const effectiveUtils = getEffectiveUtilities(appSettings);
    const customFixedSum = effectiveUtils
      .filter((u) => u.type === 'fixed' && u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
      .reduce((sum, u) => sum + u.rate, 0);

    const isCurrentOrPastMonth = year < currentYear || (year === currentYear && selectedMonthIndex <= currentMonthIdx);
    const currentDate = now.getDate();
    const isPastGracePeriod =
      isCurrentOrPastMonth &&
      (year < currentYear || selectedMonthIndex < currentMonthIdx || currentDate > dueDay + graceDays);

    let sourceRows: UnitYearLedgerRow[] = ledgerRows || [];

    // Fallback if ledgerRows is hydrating but units exist: construct dynamic rows from user's units and settings
    if (sourceRows.length === 0 && units && units.length > 0) {
      sourceRows = units.map((u) => {
        const tenant = tenants?.find((t) => t.unit_id === u.id);
        const rentSetting =
          appSettings.rentByUnitType?.[u.unit_type || ''] ??
          appSettings.rentByUnitType?.[(u.unit_type || '').toUpperCase()];
        const dynamicRent = Number(u.rent_amount) > 0 ? Number(u.rent_amount) : (rentSetting || 15000);
        const dynamicGarbage =
          Number(u.garbage_amount) > 0 ? Number(u.garbage_amount) : (appSettings.defaultGarbageFee || 200);

        return {
          unitId: u.id,
          unitNumber: u.unit_number,
          floorNumber: u.floor_number || 'Ground Floor',
          unitType: u.unit_type || 'ONE_BEDROOM',
          rentAmount: dynamicRent,
          garbageAmount: dynamicGarbage,
          unitStatus: u.status,
          tenantId: tenant?.id || null,
          tenantName: tenant?.name || null,
          tenantPhone: tenant?.phone || null,
          tenantEmail: tenant?.email || null,
          tenantWhatsapp: tenant?.whatsapp_number || tenant?.phone || null,
          tenantMoveInDate: tenant?.move_in_date || null,
          months: Array.from({ length: 12 }).map((_, mIdx) => {
            const isFuture = year > currentYear || (year === currentYear && mIdx > currentMonthIdx);
            const isBeforeMoveIn = tenant?.move_in_date ? isMonthBeforeMoveIn(tenant.move_in_date, year, mIdx) : false;
            const shouldBill = !isFuture && !isBeforeMoveIn && Boolean(tenant);
            const billedAmt = shouldBill ? dynamicRent + dynamicGarbage : 0;
            return {
              monthIndex: mIdx,
              monthName: MONTH_NAMES[mIdx],
              period: `${year}-${String(mIdx + 1).padStart(2, '0')}`,
              billed: billedAmt,
              paid: 0,
              balance: billedAmt,
              status: shouldBill ? 'UNPAID' : 'CLEAR',
              billIds: [],
              paymentIds: [],
              bills: shouldBill
                ? [
                    {
                      id: `rent_${u.id}_${mIdx}`,
                      bill_type: 'RENT',
                      amount: dynamicRent,
                      billing_period: `${year}-${String(mIdx + 1).padStart(2, '0')}`,
                    },
                    {
                      id: `garbage_${u.id}_${mIdx}`,
                      bill_type: 'GARBAGE',
                      amount: dynamicGarbage,
                      billing_period: `${year}-${String(mIdx + 1).padStart(2, '0')}`,
                    },
                  ]
                : [],
              payments: [],
            };
          }),
          totalBilled: (dynamicRent + dynamicGarbage) * (currentMonthIdx + 1),
          totalPaid: 0,
          totalBalance: (dynamicRent + dynamicGarbage) * (currentMonthIdx + 1),
        };
      });
    }

    if (sourceRows.length === 0) {
      return [];
    }

    return sourceRows
      .filter((row) => {
        if (row.tenantMoveInDate && isMonthBeforeMoveIn(row.tenantMoveInDate, year, selectedMonthIndex)) return false;
        return true;
      })
      .map((row) => {
        const dispatchData = generateInvoiceDataForRow(
          row,
          selectedMonthIndex,
          year,
          activePropertyName,
          appSettings
        );

        const isOverdue = isPastGracePeriod && dispatchData.netBalanceWithArrears > 0;
        let status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'OVERDUE' = 'UNPAID';
        if (dispatchData.isPaid) {
          status = 'PAID';
        } else if (isOverdue) {
          status = 'OVERDUE';
        } else if (dispatchData.isPartial) {
          status = 'PARTIAL';
        } else {
          status = 'UNPAID';
        }

        const items: string[] = dispatchData.itemizedCurrent.map(
          (i) => `${i.label}: ${formatCurrency(i.amount)}`
        );
        if (dispatchData.previousArrears > 0) {
          items.push(`Arrears: ${formatCurrency(dispatchData.previousArrears)}`);
        }

        return {
          ...dispatchData,
          status,
          isOverdue,
          billed: dispatchData.monthBilledActual > 0 ? dispatchData.monthBilledActual : dispatchData.month.billed,
          paid: dispatchData.month.paid,
          balance: dispatchData.netBalanceWithArrears,
          lineItemsSummary: items,
        };
      });
  }, [ledgerRows, units, tenants, appSettings, year, selectedMonthIndex, activePropertyName, currentYear, currentMonthIdx, now, isFutureMonth]);

  // Filter and search
  const filteredInvoices = useMemo(() => {
    return computedInvoices.filter((item) => {
      // Status filter
      if (filterStatus === 'paid' && item.status !== 'PAID') return false;
      if (filterStatus === 'partial' && item.status !== 'PARTIAL') return false;
      if (filterStatus === 'unpaid' && item.status !== 'UNPAID') return false;
      if (filterStatus === 'overdue' && item.status !== 'OVERDUE') return false;

      // Search term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const unitMatch = item.row.unitNumber.toLowerCase().includes(query);
        const tenantMatch = (item.row.tenantName || '').toLowerCase().includes(query);
        const invMatch = item.invoiceNumber.toLowerCase().includes(query);
        if (!unitMatch && !tenantMatch && !invMatch) return false;
      }

      return true;
    });
  }, [computedInvoices, filterStatus, searchTerm]);

  // Auto-generate invoices for the active month
  const handleGenerateInvoices = async () => {
    try {
      setGenerating(true);
      setGenerateResult(null);

      if (isFutureMonth) {
        setGenerateResult('Invoices cannot be generated for future billing periods.');
        setGenerating(false);
        return;
      }

      const orgId = await getCurrentUserOrgId();
      if (!orgId) {
        throw new Error('Unable to resolve active organization ID. Please sign in again.');
      }

      const occupiedRows = ledgerRows.filter((r) => {
        if (!r.tenantId || r.unitStatus === 'VACANT') return false;
        if (r.tenantMoveInDate && isMonthBeforeMoveIn(r.tenantMoveInDate, year, selectedMonthIndex)) {
          return false;
        }
        return true;
      });
      if (occupiedRows.length === 0) {
        setGenerateResult('No occupied units eligible to be billed for this period (either vacant or prior to move-in).');
        setGenerating(false);
        return;
      }

      const dueDay = appSettings.rentDueDay || 5;
      const dueDate = `${year}-${String(selectedMonthIndex + 1).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
      const effectiveUtils = getEffectiveUtilities(appSettings);

      const billsToCreate: CreateBillItemInput[] = [];

      for (const r of occupiedRows) {
        if (!r.tenantId) continue;
        const targetUnitId = r.unitId || '00000000-0000-0000-0000-000000000001';
        const targetPropId = activePropertyId !== 'ALL' ? activePropertyId : '00000000-0000-0000-0000-000000000001';

        // 1. Rent Bill
        if (r.rentAmount > 0) {
          billsToCreate.push({
            tenantId: r.tenantId,
            unitId: targetUnitId,
            organizationId: orgId,
            propertyId: targetPropId,
            period,
            billType: 'RENT',
            amount: r.rentAmount,
            description: `Monthly Rent - ${monthName} ${year}`,
            dueDate,
          });
        }

        // 2. Garbage Bill
        const garbageAmt = Number(r.garbageAmount ?? appSettings.defaultGarbageFee ?? 200);
        if (garbageAmt > 0) {
          billsToCreate.push({
            tenantId: r.tenantId,
            unitId: targetUnitId,
            organizationId: orgId,
            propertyId: targetPropId,
            period,
            billType: 'GARBAGE',
            amount: garbageAmt,
            description: `Garbage Bill - ${monthName} ${year}`,
            dueDate,
          });
        }

        // 3. Custom Fixed Utilities
        for (const util of effectiveUtils) {
          if (util.type === 'fixed' && util.id !== 'util_garbage' && !util.name.toLowerCase().includes('garbage') && util.rate > 0) {
            billsToCreate.push({
              tenantId: r.tenantId,
              unitId: targetUnitId,
              organizationId: orgId,
              propertyId: targetPropId,
              period,
              billType: util.name.toUpperCase().replace(/\s+/g, '_'),
              amount: util.rate,
              description: `${util.name} - ${monthName} ${year}`,
              dueDate,
            });
          }
        }
      }

      await batchCreateBillItems(billsToCreate);
      setGenerateResult(`Successfully generated bills for ${occupiedRows.length} occupied units.`);
      setTimeout(() => {
        setShowGenerateModal(false);
        setGenerateResult(null);
      }, 1500);
    } catch (err: any) {
      console.error('Invoice generation failed:', err);
      setGenerateResult(err.message || 'Failed to generate invoices.');
    } finally {
      setGenerating(false);
    }
  };

  // Copy statement text with visual confirmation
  const [copiedUnitId, setCopiedUnitId] = useState<string | null>(null);

  const handleCopySingleStatement = (item: ComputedInvoiceRow) => {
    if (!item.textMessage) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(item.textMessage);
      setCopiedUnitId(item.row.unitId);
      setTimeout(() => setCopiedUnitId(null), 2000);
    }
  };

  // Automated Bulk Dispatcher Queue (matching Dashboard workflow)
  const [isBulkModalOpen, setIsBulkModalOpen] = useState<boolean>(false);
  const [bulkChannel, setBulkChannel] = useState<'whatsapp' | 'sms' | 'email'>('whatsapp');
  const [bulkQueueIndex, setBulkQueueIndex] = useState<number>(0);
  const [dispatchedUnitIds, setDispatchedUnitIds] = useState<Set<string>>(new Set());

  // Filter occupied units for dispatching
  const dispatchableInvoices = useMemo(() => {
    return filteredInvoices.filter((item) => item.row.tenantId && item.row.tenantName);
  }, [filteredInvoices]);

  const activeQueueItem = dispatchableInvoices[bulkQueueIndex] || null;

  const handleOpenBulkModal = () => {
    setBulkQueueIndex(0);
    setIsBulkModalOpen(true);
  };

  const handleSendCurrentQueueItem = () => {
    if (!activeQueueItem) return;

    if (bulkChannel === 'whatsapp') {
      if (activeQueueItem.whatsappUrl === '#') {
        alert(`No phone number recorded for ${activeQueueItem.row.tenantName || activeQueueItem.row.unitNumber}`);
      } else {
        window.open(activeQueueItem.whatsappUrl, '_blank');
      }
    } else if (bulkChannel === 'sms') {
      window.location.href = activeQueueItem.smsUrl;
    } else if (bulkChannel === 'email') {
      window.location.href = activeQueueItem.mailtoUrl;
    }

    setDispatchedUnitIds((prev) => new Set(prev).add(activeQueueItem.row.unitId));

    if (bulkQueueIndex < dispatchableInvoices.length - 1) {
      setBulkQueueIndex((prev) => prev + 1);
    }
  };

  const handleSkipCurrentQueueItem = () => {
    if (bulkQueueIndex < dispatchableInvoices.length - 1) {
      setBulkQueueIndex((prev) => prev + 1);
    }
  };

  const handleCopyBatchStatements = () => {
    if (dispatchableInvoices.length === 0) return;
    const combined = dispatchableInvoices.map((d) => d.textMessage).join('\n\n---\n\n');
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(combined);
      alert('All statements copied to clipboard!');
    }
  };

  return (
    <div className="flex-1 w-full p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* ------------------------------------------------------------- */}
      {/* PAGE HEADER: Bold Title, Clean Subtitle, Action Buttons */}
      {/* ------------------------------------------------------------- */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="min-w-0">
          <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight truncate">
            Invoices
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
          <AppButton
            onClick={() => setShowBatchModal(true)}
            disabled={!mounted || ledgerRows.filter((r) => r.tenantId && r.unitStatus !== 'VACANT').length === 0}
            icon={<Printer className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />}
            title="Open printable batch invoice statements for all occupied units"
          >
            <span className="hidden sm:inline">Batch Sheets</span>
            <span className="sm:hidden">Sheets</span>
          </AppButton>

          <AppButton
            variant="dark"
            onClick={handleOpenBulkModal}
            disabled={!mounted || isFutureMonth || dispatchableInvoices.length === 0}
            icon={<Send className="w-3.5 h-3.5 text-white" />}
            suppressHydrationWarning
            title={
              !mounted
                ? 'Batch dispatch statements to tenants via WhatsApp, SMS, or Email'
                : isFutureMonth
                ? 'Batch dispatch is not available for future months'
                : `Batch dispatch statements to ${dispatchableInvoices.length} tenants via WhatsApp, SMS, or Email`
            }
          >
            <span className="hidden sm:inline">Batch Dispatch ({mounted ? dispatchableInvoices.length : 0})</span>
            <span className="sm:hidden">Dispatch ({mounted ? dispatchableInvoices.length : 0})</span>
          </AppButton>

          <AppButton
            onClick={() => {
              if (isFutureMonth) return;
              setShowGenerateModal(true);
            }}
            disabled={isFutureMonth}
            icon={<Receipt className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />}
            title={isFutureMonth ? 'Invoices cannot be generated for future billing periods' : 'Generate monthly invoices for all occupied units'}
          >
            <span className="hidden sm:inline">Generate Invoices</span>
            <span className="sm:hidden">Generate</span>
          </AppButton>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* CONTROLS & FILTER BAR: Search on Left, Month Navigator & Filter on Right */}
      {/* ------------------------------------------------------------- */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Search Box */}
        <SearchInput
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          wrapperClassName="w-full sm:w-72 shrink-0"
        />

        {/* Right: Month Navigator & Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-3 justify-end">
          {/* Month / Year Navigator (Export Design) with Dropdown Chevron & Popover */}
          <div ref={monthPickerRef} className="relative inline-flex items-center">
            <div className="inline-flex items-center rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 shadow-2xs overflow-hidden">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#586c87] dark:text-slate-300 border-r border-[#586c87]/30 dark:border-slate-700 transition-colors cursor-pointer active:scale-95"
                title="Previous Month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setIsMonthPickerOpen((prev) => !prev)}
                className="px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#586c87] dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer active:scale-95"
                title="Click to jump to another month or year"
                aria-expanded={isMonthPickerOpen}
              >
                <Calendar className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
                <span>
                  {monthName} {year}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
                    isMonthPickerOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={handleNextMonth}
                className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#586c87] dark:text-slate-300 border-l border-[#586c87]/30 dark:border-slate-700 transition-colors cursor-pointer active:scale-95"
                title="Next Month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Fast Month & Year Picker Dropdown Popover */}
            {isMonthPickerOpen && (
              <div className="absolute top-full right-0 mt-2 w-64 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                {/* Year Controller Header */}
                <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setYear((y) => y - 1)}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Previous Year"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-black tracking-wider text-slate-900 dark:text-white uppercase">
                    {year}
                  </span>
                  <button
                    type="button"
                    onClick={() => setYear((y) => y + 1)}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Next Year"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 3-Column Month Grid (12 Months) */}
                <div className="grid grid-cols-3 gap-1.5">
                  {MONTH_NAMES.map((name, idx) => {
                    const isSelected = idx === selectedMonthIndex;
                    const isCurrent = idx === currentMonthIdx && year === currentYear;

                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          setSelectedMonthIndex(idx);
                          setIsMonthPickerOpen(false);
                        }}
                        className={`relative py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex flex-col items-center justify-center uppercase tracking-wider ${
                          isSelected
                            ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                            : 'text-[#586c87] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        title={name}
                      >
                        <span>{name}</span>
                        {isCurrent && !isSelected && (
                          <span className="w-1 h-1 rounded-full bg-sky-500 mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Footer: Jump to Current Month */}
                {(selectedMonthIndex !== currentMonthIdx || year !== currentYear) && (
                  <div className="pt-2.5 mt-2.5 border-t border-slate-100 dark:border-slate-800 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMonthIndex(currentMonthIdx);
                        setYear(currentYear);
                        setIsMonthPickerOpen(false);
                      }}
                      className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer uppercase tracking-wider"
                    >
                      Jump to Current ({MONTH_NAMES[currentMonthIdx]} {currentYear})
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Condensed Filter Dropdown */}
          <div className="relative shrink-0" ref={filterDropdownRef}>
            <button
              type="button"
              onClick={() => setIsFilterDropdownOpen((prev) => !prev)}
              className="px-3.5 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer active:scale-95"
              title="Filter Invoices by Status"
              aria-expanded={isFilterDropdownOpen}
            >
              <Filter className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
              <span>
                Filter: {
                  filterStatus === 'all'
                    ? 'All'
                    : filterStatus === 'unpaid'
                    ? 'Unpaid'
                    : filterStatus === 'partial'
                    ? 'Partially Paid'
                    : filterStatus === 'paid'
                    ? 'Paid'
                    : 'Overdue'
                }
              </span>
              {filterStatus !== 'all' && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
                  isFilterDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isFilterDropdownOpen && (
              <div className="absolute top-full right-0 mt-2 w-52 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Filter by Status
                </div>
                <div className="space-y-0.5">
                  {(
                    [
                      { id: 'all', label: 'All Invoices' },
                      { id: 'unpaid', label: 'Unpaid' },
                      { id: 'partial', label: 'Partially Paid' },
                      { id: 'paid', label: 'Paid' },
                      { id: 'overdue', label: 'Overdue' },
                    ] as const
                  ).map((tab) => {
                    const isSelected = filterStatus === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setFilterStatus(tab.id);
                          setIsFilterDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* INVOICES TABLE: Clean Card, Solid Borders, No Weird Badges */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto max-h-[calc(100vh-230px)] min-h-[460px]">
          <table className="w-full text-left text-xs border-separate border-spacing-0">
            <thead className="sticky top-0 z-20 shadow-xs">
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-3 w-12 text-center font-extrabold text-[10px] uppercase text-slate-500 dark:text-slate-400">
                  #
                </th>
                <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4 font-extrabold text-[10px] text-slate-700 dark:text-slate-300 uppercase tracking-wider whitespace-nowrap">
                  Invoice #
                </th>
                <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4 font-extrabold text-[10px] text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Unit & Tenant
                </th>
                <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4 font-extrabold text-[10px] text-slate-700 dark:text-slate-300 uppercase tracking-wider text-right whitespace-nowrap">
                  Total Billed
                </th>
                <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4 font-extrabold text-[10px] text-slate-700 dark:text-slate-300 uppercase tracking-wider whitespace-nowrap">
                  Due Date
                </th>
                <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4 font-extrabold text-[10px] text-slate-700 dark:text-slate-300 uppercase tracking-wider text-center whitespace-nowrap">
                  Status
                </th>
                <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-3.5 px-4 font-extrabold text-[10px] text-slate-700 dark:text-slate-300 uppercase tracking-wider text-center whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {!mounted || loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-sky-600" />
                    <span>Loading invoices...</span>
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center border-b border-slate-200 dark:border-slate-800">
                    <div className="max-w-md mx-auto space-y-2">
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                        {isFutureMonth ? 'Future Billing Period' : 'No invoices found'}
                      </p>
                      <p className="text-xs text-slate-400">
                        {isFutureMonth
                          ? `Invoices for coming months cannot be generated in advance. Invoices for ${monthName} ${year} will become available when the billing cycle begins.`
                          : computedInvoices.length === 0
                          ? `No invoices have been generated yet for ${monthName} ${year}.`
                          : 'No invoices match your active filters or search.'}
                      </p>
                      {!isFutureMonth && computedInvoices.length === 0 && (
                        <button
                          type="button"
                          onClick={() => setShowGenerateModal(true)}
                          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold text-xs shadow-xs hover:bg-sky-700 transition-colors cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Generate Invoices for {monthName}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((item, idx) => (
                  <tr
                    key={item.invoiceNumber}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {/* # */}
                    <td className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-800 font-mono text-xs font-bold text-slate-400 dark:text-slate-500 select-none w-12">
                      {idx + 1}
                    </td>

                    {/* Invoice # */}
                    <td className="py-3 px-4 font-mono font-bold text-xs text-slate-900 dark:text-white border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                      {item.invoiceNumber}
                    </td>

                    {/* Unit & Tenant */}
                    <td className="py-3 px-4 border-r border-b border-slate-200/80 dark:border-slate-800">
                      <div className="font-bold text-xs text-slate-900 dark:text-white">
                        Unit {item.row.unitNumber}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                        {item.row.tenantName || 'Vacant'}
                      </div>
                    </td>

                    {/* Total Billed */}
                    <td className="py-3 px-4 text-right font-mono font-bold text-xs text-slate-900 dark:text-white border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                      KSh {item.billed.toLocaleString()}
                    </td>

                    {/* Due Date */}
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                      {item.dueDate}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4 text-center border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                        item.status === 'PAID'
                          ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                          : item.status === 'PARTIAL'
                          ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                          : item.status === 'OVERDUE'
                          ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}>
                        {item.status}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-center border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                      <div className="inline-flex items-center justify-center gap-1.5">
                        {/* Copy Statement Text */}
                        <button
                          type="button"
                          onClick={() => handleCopySingleStatement(item)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                          title="Copy Statement Text"
                        >
                          {copiedUnitId === item.row.unitId ? (
                            <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-slate-500" />
                          )}
                        </button>

                        {/* WhatsApp Dispatch */}
                        <a
                          href={item.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            if (item.whatsappUrl === '#' || (!item.row.tenantPhone && !item.row.tenantWhatsapp)) {
                              e.preventDefault();
                              alert(`No phone number recorded for ${item.row.tenantName || item.row.unitNumber}`);
                            }
                          }}
                          className={`p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer shadow-2xs flex items-center justify-center active:scale-95 ${
                            !item.row.tenantPhone && !item.row.tenantWhatsapp ? 'opacity-40 hover:opacity-75' : ''
                          }`}
                          title={
                            item.row.tenantWhatsapp || item.row.tenantPhone
                              ? `Send WhatsApp invoice to ${item.row.tenantName || 'Tenant'} (${item.row.tenantWhatsapp || item.row.tenantPhone})`
                              : `No phone number recorded for ${item.row.tenantName || item.row.unitNumber}`
                          }
                          aria-label="Send via WhatsApp"
                        >
                          <WhatsAppIcon className="w-3.5 h-3.5" />
                        </a>

                        {/* Text / SMS Dispatch */}
                        <a
                          href={item.smsUrl}
                          onClick={(e) => {
                            if (item.smsUrl === '#' || (!item.row.tenantPhone && !item.row.tenantWhatsapp)) {
                              e.preventDefault();
                              alert(`No phone number recorded for ${item.row.tenantName || item.row.unitNumber}`);
                            }
                          }}
                          className={`p-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-all cursor-pointer shadow-2xs flex items-center justify-center active:scale-95 ${
                            !item.row.tenantPhone && !item.row.tenantWhatsapp ? 'opacity-40 hover:opacity-75' : ''
                          }`}
                          title={
                            item.row.tenantPhone || item.row.tenantWhatsapp
                              ? `Send Text/SMS invoice to ${item.row.tenantName || 'Tenant'} (${item.row.tenantPhone || item.row.tenantWhatsapp})`
                              : `No phone number recorded for ${item.row.tenantName || item.row.unitNumber}`
                          }
                          aria-label="Send via Text (SMS)"
                        >
                          <TextSmsIcon className="w-3.5 h-3.5" />
                        </a>

                        {/* Gmail Dispatch */}
                        <a
                          href={item.mailtoUrl}
                          onClick={(e) => {
                            if (!item.row.tenantEmail) {
                              e.preventDefault();
                              alert(`No email address recorded for ${item.row.tenantName || item.row.unitNumber}`);
                            }
                          }}
                          className={`p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition-all cursor-pointer shadow-2xs flex items-center justify-center active:scale-95 ${
                            !item.row.tenantEmail ? 'opacity-40 hover:opacity-75' : ''
                          }`}
                          title={
                            item.row.tenantEmail
                              ? `Send Gmail invoice to ${item.row.tenantName || 'Tenant'} (${item.row.tenantEmail})`
                              : `No email address recorded for ${item.row.tenantName || item.row.unitNumber}`
                          }
                          aria-label="Send via Gmail"
                        >
                          <GmailIcon className="w-3.5 h-3.5" />
                        </a>

                        {/* View Statement */}
                        <button
                          type="button"
                          onClick={() =>
                            setActiveInvoice({
                              row: item.row,
                              month: item.month,
                              initialTab: 'STATEMENT',
                            })
                          }
                          className="px-3 py-1 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-[#586c87] dark:text-slate-200 font-bold uppercase tracking-wider text-[11px] shadow-2xs transition-all cursor-pointer active:scale-95"
                          title="View statement and print"
                        >
                          View
                        </button>

                        {/* Pay */}
                        <button
                          type="button"
                          onClick={() =>
                            setActiveInvoice({
                              row: item.row,
                              month: item.month,
                              initialTab: 'PAYMENTS',
                            })
                          }
                          className="px-3 py-1 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white border-[1.5px] border-slate-900 dark:border-slate-700 font-bold uppercase tracking-wider text-[11px] shadow-2xs transition-all cursor-pointer active:scale-95"
                          title="Record payment against invoice"
                        >
                          Pay
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* GENERATE INVOICES CONFIRMATION MODAL */}
      {/* ------------------------------------------------------------- */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-sky-600" />
                <span>Generate Invoices</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-2">
              <p>
                This will automatically generate and update itemized billing records for all occupied units in{' '}
                <strong suppressHydrationWarning className="text-slate-900 dark:text-white">{activePropertyName}</strong> for{' '}
                <strong className="text-slate-900 dark:text-white">
                  {monthName} {year}
                </strong>
                .
              </p>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl space-y-1">
                <div className="flex justify-between">
                  <span>Occupied Units:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {ledgerRows.filter((r) => r.tenantId && r.unitStatus !== 'VACANT').length} units
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Billing Period:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{period}</span>
                </div>
                <div className="flex justify-between">
                  <span>Due Date:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {String(appSettings.rentDueDay || 5).padStart(2, '0')} {monthName} {year}
                  </span>
                </div>
              </div>
            </div>

            {generateResult && (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200">
                {generateResult}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                disabled={generating}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleGenerateInvoices}
                disabled={generating}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <span>Generate Invoices</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* INVOICE PREVIEW SHEET MODAL */}
      {/* ------------------------------------------------------------- */}
      {activeInvoice && (
        <InvoiceSheetModal
          isOpen={Boolean(activeInvoice)}
          onClose={() => setActiveInvoice(null)}
          row={activeInvoice.row}
          month={activeInvoice.month}
          invoiceNumber={
            computedInvoices.find((i) => i.row.unitId === activeInvoice.row.unitId)?.invoiceNumber ||
            `${appSettings.invoicePrefix || 'INV'}-${year}-${String(selectedMonthIndex + 1).padStart(2, '0')}-${activeInvoice.row.unitNumber}`
          }
          year={year}
          selectedMonthIndex={selectedMonthIndex}
          monthName={monthName}
          appSettings={appSettings}
          propertyName={activePropertyName}
          onPaymentRecorded={() => refreshData(true)}
          initialTab={activeInvoice.initialTab}
        />
      )}

      {/* ------------------------------------------------------------- */}
      {/* BULK DISPATCH QUEUE MODAL (Automated step-through queue from dashboard) */}
      {/* ------------------------------------------------------------- */}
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
                    Step through {dispatchableInvoices.length} selected tenants via WhatsApp, SMS, or Email
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsBulkModalOpen(false);
                    setShowBatchModal(true);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Open full printable batch statements"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Print Sheets</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Channel Tabs */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Dispatch Channel:
              </span>
              <div className="flex items-center bg-white dark:bg-slate-900/90 p-1 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 shadow-2xs text-xs font-bold gap-1">
                <button
                  type="button"
                  onClick={() => setBulkChannel('whatsapp')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 ${
                    bulkChannel === 'whatsapp'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp Queue</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBulkChannel('sms')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 ${
                    bulkChannel === 'sms'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>SMS Queue</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBulkChannel('email')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 ${
                    bulkChannel === 'email'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email Queue</span>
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
                      Sending Queue Progress: Tenant {bulkQueueIndex + 1} of {dispatchableInvoices.length}
                    </span>
                    <span className="font-extrabold text-sky-600 dark:text-sky-400">
                      {Math.round(((bulkQueueIndex + 1) / dispatchableInvoices.length) * 100)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200 dark:border-slate-700">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-indigo-600 transition-all duration-300"
                      style={{
                        width: `${((bulkQueueIndex + 1) / dispatchableInvoices.length) * 100}%`,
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
                    <div>Phone: <strong className="text-slate-900 dark:text-white">{activeQueueItem.row.tenantPhone || activeQueueItem.row.tenantWhatsapp || 'N/A'}</strong></div>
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
                    type="button"
                    onClick={handleSkipCurrentQueueItem}
                    disabled={bulkQueueIndex >= dispatchableInvoices.length - 1}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <SkipForward className="w-4 h-4" />
                    <span>Skip Tenant</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyBatchStatements}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Copy All Text</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSendCurrentQueueItem}
                      className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer ${
                        bulkChannel === 'whatsapp'
                          ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                          : bulkChannel === 'sms'
                          ? 'bg-sky-600 hover:bg-sky-700 shadow-sky-600/20'
                          : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20'
                      }`}
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>
                        Send via {bulkChannel.toUpperCase()} ({bulkQueueIndex + 1}/{dispatchableInvoices.length})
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
                  All {dispatchableInvoices.length} tenant billing statements have been processed.
                </p>
                <button
                  type="button"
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

      {/* ------------------------------------------------------------- */}
      {/* BATCH INVOICE DISPATCH MODAL (Print Sheets / Printable modal) */}
      {/* ------------------------------------------------------------- */}
      {showBatchModal && (
        <BatchInvoiceDispatchModal
          isOpen={showBatchModal}
          onClose={() => setShowBatchModal(false)}
          rows={ledgerRows}
          year={year}
          initialMonthIndex={selectedMonthIndex}
          appSettings={appSettings}
          propertyName={activePropertyName}
        />
      )}
    </div>
  );
}
