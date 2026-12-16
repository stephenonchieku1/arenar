'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Filter,
  ArrowUpDown,
  Phone,
  MessageSquare,
  AlertCircle,
  Plus,
  RefreshCw,
  Upload,
  ChevronDown,
  Check,
} from 'lucide-react';
import { EditActionButton, DeleteActionButton } from './ActionButtons';
import { AppButton } from './AppButton';
import { Tenant, Unit, TenantStatus } from '../types/database';
import { formatUnitType, formatDateDDMMYYYY, formatWhatsAppNumber } from '../lib/formatters';
import { resolveUnitFloor, compareUnitsOrRowsByFloor } from '../lib/floorService';
import { ExportShareMenu } from './ExportShareMenu';
import { SearchInput } from './SearchInput';
import { ExportReportOptions } from '../lib/exportService';

interface DataTableProps {
  tenants: Tenant[];
  units: Unit[];
  loading: boolean;
  onRefresh: () => void;
  onAddNew: () => void;
  onBulkImport?: () => void;
  onEdit: (tenant: Tenant) => void;
  onDelete: (tenantId: string, tenantName: string) => void;
  onQuickStatusChange?: (tenantId: string, newStatus: TenantStatus) => Promise<void>;
}

type SortField = 'name' | 'deposit' | 'created_at' | 'move_out_date' | 'unit' | 'floor' | 'type';
type SortOrder = 'asc' | 'desc';

export const DataTable: React.FC<DataTableProps> = ({
  tenants,
  units,
  loading,
  onRefresh,
  onAddNew,
  onBulkImport,
  onEdit,
  onDelete,
}) => {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [sortField, setSortField] = useState<SortField>('floor');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setIsFilterOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsFilterOpen(false);
      }
    }
    if (isFilterOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFilterOpen]);

  // Map unit_id to unit information
  const unitMap = useMemo(() => {
    const map = new Map<string, Unit>();
    units.forEach((u) => map.set(u.id, u));
    return map;
  }, [units]);

  // Filtering & Sorting
  const filteredTenants = useMemo(() => {
    return tenants
      .filter((t) => {
        // Tenancy State Filter (Active vs Moved Out)
        if (statusFilter === 'ACTIVE' && (t.move_out_date || t.status === 'ARCHIVED' || t.status === 'INACTIVE')) {
          return false;
        }
        if (statusFilter === 'MOVED_OUT' && !t.move_out_date && t.status === 'ACTIVE') {
          return false;
        }

        // Search term filter
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        const unit = t.unit_id ? unitMap.get(t.unit_id) : null;
        const unitNum = unit ? unit.unit_number.toLowerCase() : '';
        const unitType = unit?.unit_type ? formatUnitType(unit.unit_type).toLowerCase() : '';
        const propName = unit?.properties?.name?.toLowerCase() || '';

        return (
          t.name.toLowerCase().includes(q) ||
          t.phone.toLowerCase().includes(q) ||
          (t.email && t.email.toLowerCase().includes(q)) ||
          unitNum.includes(q) ||
          unitType.includes(q) ||
          propName.includes(q)
        );
      })
      .sort((a, b) => {
        if (sortField === 'floor') {
          const uA = a.unit_id ? unitMap.get(a.unit_id) : null;
          const uB = b.unit_id ? unitMap.get(b.unit_id) : null;
          const flA = uA ? resolveUnitFloor(uA) : 'Ground Floor';
          const flB = uB ? resolveUnitFloor(uB) : 'Ground Floor';
          const comp = compareUnitsOrRowsByFloor(flA, uA?.unit_number, flB, uB?.unit_number);
          return sortOrder === 'asc' ? comp : -comp;
        }

        if (sortField === 'unit') {
          const uA = a.unit_id ? unitMap.get(a.unit_id) : null;
          const uB = b.unit_id ? unitMap.get(b.unit_id) : null;
          const numA = (uA?.unit_number || '').replace(/^(unit|house)\s+/i, '').trim();
          const numB = (uB?.unit_number || '').replace(/^(unit|house)\s+/i, '').trim();
          const comp = numA.localeCompare(numB, undefined, { numeric: true, sensitivity: 'base' });
          return sortOrder === 'asc' ? comp : -comp;
        }

        if (sortField === 'type') {
          const uA = a.unit_id ? unitMap.get(a.unit_id) : null;
          const uB = b.unit_id ? unitMap.get(b.unit_id) : null;
          const typeA = uA?.unit_type ? formatUnitType(uA.unit_type) : '';
          const typeB = uB?.unit_type ? formatUnitType(uB.unit_type) : '';
          const comp = typeA.localeCompare(typeB);
          return sortOrder === 'asc' ? comp : -comp;
        }

        if (sortField === 'move_out_date') {
          const dateA = a.move_out_date ? new Date(a.move_out_date).getTime() : 0;
          const dateB = b.move_out_date ? new Date(b.move_out_date).getTime() : 0;
          return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
        }

        if (sortField === 'created_at') {
          const dateA = (a.move_in_date || a.created_at) ? new Date(a.move_in_date || a.created_at!).getTime() : 0;
          const dateB = (b.move_in_date || b.created_at) ? new Date(b.move_in_date || b.created_at!).getTime() : 0;
          return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
        }

        let valA: any = a[sortField];
        let valB: any = b[sortField];

        if (sortField === 'deposit') {
          valA = Number(valA) || 0;
          valB = Number(valB) || 0;
        } else if (typeof valA === 'string') {
          valA = valA.toLowerCase();
          valB = (valB || '').toLowerCase();
        }

        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      });
  }, [tenants, statusFilter, searchTerm, sortField, sortOrder, unitMap]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  // Universal Export & Share Options for Tenants Directory
  const tenantsExportOptions: ExportReportOptions = useMemo(() => {
    const totalDeposits = filteredTenants.reduce((s, t) => s + (Number(t.deposit) || 0), 0);
    const activeCount = filteredTenants.filter((t) => !t.move_out_date && t.status === 'ACTIVE').length;
    const movedOutCount = filteredTenants.filter((t) => t.move_out_date || t.status === 'ARCHIVED' || t.status === 'INACTIVE').length;

    return {
      title: 'Tenant & Resident Directory',
      subtitle: `Generated on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} • Filter: ${statusFilter}`,
      filename: `tenants_directory_${statusFilter.toLowerCase()}_${new Date().toISOString().split('T')[0]}`,
      summaryMetrics: [
        { label: 'Total Tenants', value: filteredTenants.length },
        { label: 'Active Tenants', value: activeCount },
        { label: 'Moved Out', value: movedOutCount },
        { label: 'Total Deposits Held', value: formatCurrency(totalDeposits) },
      ],
      columns: [
        { header: '#', key: 'index', align: 'center' },
        { header: 'Tenant Name', key: 'name', align: 'left' },
        { header: 'Contact', key: 'phone', align: 'left' },
        { header: 'Floor', key: 'floor', align: 'left' },
        { header: 'Unit', key: 'unit', align: 'left' },
        { header: 'Unit Type', key: 'unit_type', align: 'left' },
        { header: 'Deposit (KES)', key: 'deposit', align: 'right', format: 'currency' },
        { header: 'Move-in Date', key: 'move_in_date', align: 'center' },
        { header: 'Moved Out', key: 'move_out_date', align: 'center' },
        { header: 'Status', key: 'status', align: 'center' },
      ],
      data: filteredTenants.map((t, idx) => {
        const u = t.unit_id ? unitMap.get(t.unit_id) : null;
        const cleanUnit = u?.unit_number ? u.unit_number.replace(/^(unit|house)\s+/i, '').trim() : '-';
        return {
          index: idx + 1,
          name: t.name,
          phone: t.phone,
          floor: u ? resolveUnitFloor(u) : '-',
          unit: cleanUnit,
          unit_type: u?.unit_type ? formatUnitType(u.unit_type) : '-',
          deposit: Number(t.deposit) || 0,
          move_in_date: formatDateDDMMYYYY(t.move_in_date || t.created_at),
          move_out_date: formatDateDDMMYYYY(t.move_out_date),
          status: t.move_out_date ? 'Moved Out' : t.status || 'ACTIVE',
        };
      }),
    };
  }, [filteredTenants, statusFilter, unitMap]);

  return (
    <div className="glass-panel rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800/80 overflow-hidden flex-1 flex flex-col w-full">
      {/* Table Action Bar */}
      <div className="p-3 sm:p-3.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
        {/* Search */}
        <div className="flex-1 max-w-md">
          <SearchInput
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {/* Filter controls & Action buttons */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Tenancy State Filter */}
          <div className="relative shrink-0" ref={filterRef}>
            <button
              type="button"
              onClick={() => setIsFilterOpen((prev) => !prev)}
              className="px-3.5 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer active:scale-95"
              title="Filter Tenants by Status"
              aria-expanded={isFilterOpen}
            >
              <Filter className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
              <span>
                Status: {
                  statusFilter === 'ALL'
                    ? 'All Tenants'
                    : statusFilter === 'ACTIVE'
                    ? 'Active'
                    : 'Moved Out'
                }
              </span>
              {statusFilter !== 'ALL' && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
                  isFilterOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isFilterOpen && (
              <div className="absolute top-full right-0 mt-2 w-52 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Filter by Status
                </div>
                <div className="space-y-0.5">
                  {[
                    { id: 'ALL', label: 'All Tenants' },
                    { id: 'ACTIVE', label: 'Active (Current)' },
                    { id: 'MOVED_OUT', label: 'Moved Out' },
                  ].map((item) => {
                    const isSelected = statusFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setStatusFilter(item.id);
                          setIsFilterOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          isSelected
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

          {/* Refresh button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="p-2 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 text-[#586c87] dark:text-slate-300 bg-white dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-all active:scale-95 disabled:opacity-50 shadow-2xs cursor-pointer flex items-center justify-center"
            title="Refresh records from Supabase"
          >
            <RefreshCw className={`w-4 h-4 text-[#586c87] dark:text-slate-300 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Export & Share Menu */}
          <ExportShareMenu options={tenantsExportOptions} label="EXPORT" />

          {/* Bulk Import button */}
          {onBulkImport && (
            <AppButton
              onClick={onBulkImport}
              icon={<Upload className="w-4 h-4 text-[#586c87] dark:text-slate-300" />}
              title="Bulk register tenants via CSV upload or spreadsheet paste"
            >
              Bulk Import
            </AppButton>
          )}

          {/* Add record button */}
          <AppButton
            variant="dark"
            onClick={onAddNew}
            icon={<Plus className="w-4 h-4 text-white" />}
            title="Add new tenant"
          >
            Add Tenant
          </AppButton>
        </div>
      </div>

      {/* Table Container with full borders */}
      <div className="overflow-auto max-h-[calc(100vh-220px)] min-h-[450px] flex-1 w-full">
        <table className="w-full text-left border-collapse border border-slate-200 dark:border-slate-800 text-xs">
          <thead className="sticky top-0 z-20 shadow-xs">
            <tr className="bg-slate-100 dark:bg-slate-900 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {/* Record Number # */}
              <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3 px-3 text-center w-12 font-extrabold text-[10px] uppercase text-slate-500 dark:text-slate-400">
                #
              </th>

              {/* Tenant */}
              <th
                onClick={() => handleSort('name')}
                className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3 px-3 cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <div className="flex items-center gap-1">
                  <span>Tenant</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>

              {/* Contact */}
              <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3 px-3">
                Contact
              </th>

              {/* Floor */}
              <th
                onClick={() => handleSort('floor')}
                className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3 px-2.5 cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <div className="flex items-center gap-1">
                  <span>Floor</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>

              {/* Unit */}
              <th
                onClick={() => handleSort('unit')}
                className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3 px-2.5 cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <div className="flex items-center gap-1">
                  <span>Unit</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>

              {/* Type (Bedsitter / 1BD) */}
              <th
                onClick={() => handleSort('type')}
                className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3 px-2.5 cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <div className="flex items-center gap-1">
                  <span>Type</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>

              {/* Deposit */}
              <th
                onClick={() => handleSort('deposit')}
                className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3 px-2.5 text-right cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Deposit</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>

              {/* Move-In Date */}
              <th
                onClick={() => handleSort('created_at')}
                className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3 px-2.5 text-center cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <div className="flex items-center justify-center gap-1">
                  <span>Move-In Date</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>

              {/* Moved Out */}
              <th
                onClick={() => handleSort('move_out_date')}
                className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3 px-2.5 text-center cursor-pointer hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <div className="flex items-center justify-center gap-1">
                  <span>Moved Out</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>

              {/* Actions */}
              <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-3 px-3 text-center min-w-[175px]">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="text-xs">
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td className="py-2.5 px-2 border-b border-r border-slate-200 dark:border-slate-800 text-center">
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-4 mx-auto" />
                  </td>
                  <td className="py-2.5 px-3 border-b border-r border-slate-200 dark:border-slate-800">
                    <div className="space-y-1">
                      <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-28" />
                      <div className="h-2.5 bg-slate-200 dark:bg-slate-800 rounded w-20" />
                    </div>
                  </td>
                  <td className="py-2.5 px-3 border-b border-r border-slate-200 dark:border-slate-800">
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-24" />
                  </td>
                  <td className="py-2.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-800">
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-20" />
                  </td>
                  <td className="py-2.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-800">
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-12" />
                  </td>
                  <td className="py-2.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-800">
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-16" />
                  </td>
                  <td className="py-2.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-800 text-right">
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-16 ml-auto" />
                  </td>
                  <td className="py-2.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-800 text-center">
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-20 mx-auto" />
                  </td>
                  <td className="py-2.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-800 text-center">
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-20 mx-auto" />
                  </td>
                  <td className="py-2.5 px-3 border-b border-slate-200 dark:border-slate-800 text-center min-w-[175px]">
                    <div className="flex items-center justify-center gap-2">
                      <div className="h-7 bg-slate-200 dark:bg-slate-800 rounded-lg w-16" />
                      <div className="h-7 bg-slate-200 dark:bg-slate-800 rounded-lg w-18" />
                    </div>
                  </td>
                </tr>
              ))
            ) : filteredTenants.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <AlertCircle className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                      No records found
                    </p>
                    <p className="text-xs text-slate-400">
                      {searchTerm
                        ? 'Try modifying your search criteria.'
                        : 'Click "Add Tenant" above to create your first record.'}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              filteredTenants.map((tenant, idx) => {
                const unit = tenant.unit_id ? unitMap.get(tenant.unit_id) : null;
                const cleanUnitNum = unit?.unit_number
                  ? unit.unit_number.replace(/^(unit|house)\s+/i, '').trim()
                  : '';
                const floorName = unit ? resolveUnitFloor(unit) : '—';
                const isMovedOut = Boolean(tenant.move_out_date) || tenant.status === 'ARCHIVED' || tenant.status === 'INACTIVE';

                return (
                  <tr
                    key={tenant.id}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest('button, a, select, input, [role="button"]')) {
                        return;
                      }
                      router.push(`/tenants/${tenant.id}`);
                    }}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group cursor-pointer"
                  >
                    {/* Record Number # */}
                    <td className="py-3 px-3 border-b border-r border-slate-200 dark:border-slate-800 text-center font-mono text-xs font-bold text-slate-400 dark:text-slate-500 select-none w-12">
                      {idx + 1}
                    </td>

                    {/* Tenant Info (no icons or avatar box) */}
                    <td className="py-3 px-3 border-b border-r border-slate-200 dark:border-slate-800">
                      <Link
                        href={`/tenants/${tenant.id}`}
                        className="block group/tenant"
                        title="Click to view tenant statement & history"
                      >
                        <p className="font-bold uppercase text-xs text-slate-900 dark:text-white leading-snug group-hover/tenant:text-sky-600 dark:group-hover/tenant:text-sky-400 group-hover/tenant:underline">
                          {tenant.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                          {tenant.email || 'No email registered'}
                        </p>
                      </Link>
                    </td>

                    {/* Contact */}
                    <td className="py-3 px-3 border-b border-r border-slate-200 dark:border-slate-800">
                      <div className="space-y-0.5">
                        <a
                          href={`tel:${tenant.phone}`}
                          className="flex items-center gap-1.5 text-xs font-mono text-slate-700 dark:text-slate-300 hover:text-sky-500 transition-colors"
                        >
                          <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{tenant.phone}</span>
                        </a>
                        {(tenant.phone || tenant.whatsapp_number) && (
                          <a
                            href={`https://wa.me/${formatWhatsAppNumber(tenant.phone || tenant.whatsapp_number)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline"
                          >
                            <MessageSquare className="w-3 h-3 shrink-0" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </div>
                    </td>

                    {/* Floor */}
                    <td className="py-3 px-2.5 border-b border-r border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {floorName}
                    </td>

                    {/* Unit (clean unit e.g. G1, no icons, no type badge) */}
                    <td className="py-3 px-2.5 border-b border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                      {unit ? (
                        <span className="font-mono font-bold text-xs text-slate-900 dark:text-white uppercase">
                          {cleanUnitNum || unit.unit_number}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 italic">—</span>
                      )}
                    </td>

                    {/* Type (Bedsitter / 1BD / etc.) */}
                    <td className="py-3 px-2.5 border-b border-r border-slate-200 dark:border-slate-800 text-xs font-medium whitespace-nowrap">
                      {unit?.unit_type ? (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {formatUnitType(unit.unit_type)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {/* Deposit */}
                    <td className="py-3 px-2.5 border-b border-r border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-800 dark:text-slate-200 text-right whitespace-nowrap">
                      {formatCurrency(Number(tenant.deposit) || 0)}
                    </td>

                    {/* Move-In Date */}
                    <td className="py-3 px-2.5 border-b border-r border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap text-center">
                      {formatDateDDMMYYYY(tenant.move_in_date || tenant.created_at)}
                    </td>

                    {/* Moved Out */}
                    <td className="py-3 px-2.5 border-b border-r border-slate-200 dark:border-slate-800 text-xs font-mono whitespace-nowrap text-center">
                      {tenant.move_out_date ? (
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          {formatDateDDMMYYYY(tenant.move_out_date)}
                        </span>
                      ) : isMovedOut ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Archived
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-3 border-b border-slate-200 dark:border-slate-800 text-center whitespace-nowrap min-w-[175px]">
                      <div className="flex items-center justify-center gap-2">
                        {/* Edit Button */}
                        <EditActionButton
                          size="sm"
                          onClick={() => onEdit(tenant)}
                          title="Edit tenant details"
                        />

                        {/* Delete Button */}
                        <DeleteActionButton
                          size="sm"
                          onClick={() => onDelete(tenant.id, tenant.name)}
                          title="Delete or archive record"
                        />
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Table Footer / Summary Bar */}
      <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/40 dark:bg-slate-900/30 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div>
          Showing <span className="font-semibold text-slate-800 dark:text-slate-200">{filteredTenants.length}</span> of{' '}
          <span className="font-semibold text-slate-800 dark:text-slate-200">{tenants.length}</span> records
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>Live Supabase Synchronized</span>
        </div>
      </div>
    </div>
  );
};

