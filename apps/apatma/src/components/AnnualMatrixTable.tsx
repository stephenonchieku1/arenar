'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Save,
  RefreshCw,
  Search,
  ExternalLink,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Tenant, Unit } from '../types/database';
import { MONTH_NAMES, updateMonthRecord } from '../lib/ledgerService';
import { formatUnitType } from '../lib/formatters';
import { YearSelector } from './YearSelector';
import { SearchInput } from './SearchInput';
import { AppButton } from './AppButton';
import { DynamicButton } from './DynamicButton';

interface AnnualMatrixTableProps {
  tenants: Tenant[];
  units: Unit[];
  onToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

interface CellValue {
  paid: number;
  balance: number;
}

export const AnnualMatrixTable: React.FC<AnnualMatrixTableProps> = ({
  tenants,
  units,
  onToast,
}) => {
  const [year, setYear] = useState<number>(2026);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Map of unit_id -> unit
  const unitMap = useMemo(() => {
    const map = new Map<string, Unit>();
    units.forEach((u) => map.set(u.id, u));
    return map;
  }, [units]);

  // Matrix data structure: { [tenantId]: { [period: string]: { paid: number; balance: number } } }
  const [matrixData, setMatrixData] = useState<{
    [tenantId: string]: { [period: string]: CellValue };
  }>({});

  const [dirtyCells, setDirtyCells] = useState<Set<string>>(new Set());

  // Load bills and payments for all tenants for this year
  const loadYearData = async () => {
    setLoading(true);
    try {
      const startPeriod = `${year}-01`;
      const endPeriod = `${year}-12`;

      // 1. Fetch bills
      const { data: bills } = await supabase
        .from('bills')
        .select('*')
        .gte('billing_period', startPeriod)
        .lte('billing_period', endPeriod);

      // 2. Fetch payments
      const startDate = `${year}-01-01T00:00:00.000Z`;
      const endDate = `${year}-12-31T23:59:59.999Z`;
      const { data: rawPayments } = await supabase
        .from('payments')
        .select('*')
        .gte('payment_date', startDate)
        .lte('payment_date', endDate)
        .neq('status', 'CANCELLED')
        .neq('status', 'REJECTED');

      const payments = (rawPayments || []).filter((p) => {
        if (p.status === 'REJECTED' || p.status === 'CANCELLED' || p.status === 'FAILED') return false;
        if (p.notes && p.notes.includes('[REJECTED_BY_ADMIN]')) return false;
        return true;
      });

      const billIdToPeriodMap = new Map<string, string>();
      (bills || []).forEach((b) => {
        if (b.id && b.billing_period) billIdToPeriodMap.set(b.id, b.billing_period);
      });

      const newMatrix: { [tenantId: string]: { [period: string]: CellValue } } = {};

      tenants.forEach((t) => {
        newMatrix[t.id] = {};
        for (let i = 0; i < 12; i++) {
          const monthNum = String(i + 1).padStart(2, '0');
          const period = `${year}-${monthNum}`;

          const matchingBills = (bills || []).filter(
            (b) => b.tenant_id === t.id && b.billing_period === period
          );
          const monthBilled = matchingBills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);

          const matchingPayments = payments.filter((p) => {
            const matchTenant = p.tenant_id && p.tenant_id === t.id;
            const matchUnit = t.unit_id && p.unit_id === t.unit_id;
            if (!matchTenant && !matchUnit) return false;

            let targetPeriod = '';
            if (p.period && /^\d{4}-\d{2}$/.test(p.period.trim())) {
              targetPeriod = p.period.trim();
            } else if (p.bill_id && billIdToPeriodMap.has(p.bill_id)) {
              targetPeriod = billIdToPeriodMap.get(p.bill_id)!;
            } else if (p.payment_date) {
              targetPeriod = p.payment_date.slice(0, 7);
            }
            return targetPeriod === period;
          });

          const monthPaid = matchingPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
          const balance = Math.max(0, monthBilled - monthPaid);

          newMatrix[t.id][period] = { paid: monthPaid, balance };
        }
      });

      setMatrixData(newMatrix);
      setDirtyCells(new Set());
    } catch (err: unknown) {
      console.error('Error loading year matrix:', err);
      onToast('error', 'Failed to load matrix data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tenants.length > 0) {
      loadYearData();
    }

    const handleSync = () => {
      if (tenants.length > 0) {
        loadYearData();
      }
    };

    window.addEventListener('apatma_ledger_updated', handleSync);
    window.addEventListener('storage', handleSync);

    const channel = supabase
      .channel(`matrix_realtime_${year}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, handleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bills' }, handleSync)
      .subscribe();

    return () => {
      window.removeEventListener('apatma_ledger_updated', handleSync);
      window.removeEventListener('storage', handleSync);
      supabase.removeChannel(channel);
    };
  }, [tenants, year]);

  const handleCellChange = (
    tenantId: string,
    period: string,
    field: 'paid' | 'balance',
    val: number
  ) => {
    setMatrixData((prev) => {
      const tenantRow = prev[tenantId] || {};
      const currentCell = tenantRow[period] || { paid: 0, balance: 0 };
      return {
        ...prev,
        [tenantId]: {
          ...tenantRow,
          [period]: {
            ...currentCell,
            [field]: Math.max(0, val),
          },
        },
      };
    });

    setDirtyCells((prev) => {
      const next = new Set(prev);
      next.add(`${tenantId}:${period}`);
      return next;
    });
  };

  // Save all modified cells to Supabase
  const handleSaveAll = async () => {
    if (dirtyCells.size === 0) return;
    setSaving(true);

    try {
      for (const dirtyKey of Array.from(dirtyCells)) {
        const [tId, period] = dirtyKey.split(':');
        const cell = matrixData[tId]?.[period];
        const t = tenants.find((item) => item.id === tId);

        if (cell && t) {
          const u = t.unit_id ? unitMap.get(t.unit_id) : null;
          await updateMonthRecord({
            tenantId: t.id,
            unitId: t.unit_id,
            organizationId: t.organization_id,
            propertyId: u?.property_id,
            period,
            paid: cell.paid,
            balance: cell.balance,
          });
        }
      }

      onToast('success', 'Changes Saved', `Successfully updated ${dirtyCells.size} monthly record(s).`);
      setDirtyCells(new Set());
      await loadYearData();
    } catch (err: unknown) {
      const e = err as { message?: string };
      onToast('error', 'Save Failed', e.message);
    } finally {
      setSaving(false);
    }
  };

  // Filter tenants by search query
  const filteredTenants = useMemo(() => {
    if (!searchTerm.trim()) return tenants;
    const q = searchTerm.toLowerCase();
    return tenants.filter((t) => {
      const unit = t.unit_id ? unitMap.get(t.unit_id) : null;
      const unitNum = unit?.unit_number?.toLowerCase() || '';
      return t.name.toLowerCase().includes(q) || unitNum.includes(q);
    });
  }, [tenants, searchTerm, unitMap]);

  return (
    <div className="glass-panel rounded-3xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm flex-1 flex flex-col w-full">
      {/* Action Header */}
      <div className="p-5 border-b border-slate-200/70 dark:border-slate-800 flex flex-col md:flex-row gap-4 justify-between items-stretch md:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Annual Payment & Arrears Matrix — {year}
            </h2>
            <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              Jan to Dec Ledger
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Full annual spreadsheet view. Click on any tenant to view their detailed statement, or edit Paid & Arrears directly.
          </p>
        </div>

        {/* Toolbar: Search on Left, Other Buttons on Right */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          {/* Search Box on the Left */}
          <SearchInput
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            wrapperClassName="w-full sm:w-72"
          />

          {/* Controls & Action Buttons on the Right */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 justify-end">
            {/* Year selector */}
            <YearSelector year={year} onChange={setYear} size="sm" />

            {/* Refresh */}
            <button
              onClick={loadYearData}
              disabled={loading}
              className="p-2 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer disabled:opacity-50 active:scale-95 flex items-center justify-center"
              title="Refresh matrix"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {/* Save Button */}
            <DynamicButton
              variant={dirtyCells.size > 0 ? 'dark' : 'outline'}
              size="sm"
              onClick={handleSaveAll}
              disabled={dirtyCells.size === 0}
              loading={saving}
              icon={<Save className={`w-3.5 h-3.5 ${dirtyCells.size > 0 ? 'text-white' : 'text-[#586c87] dark:text-slate-300'}`} />}
            >
              {saving ? 'Saving...' : `Save Changes (${dirtyCells.size})`}
            </DynamicButton>
          </div>
        </div>
      </div>

      {/* Spreadsheet Matrix (Matching Reference Photo) */}
      <div className="overflow-auto flex-1 h-[calc(100vh-270px)] min-h-[480px] w-full">
        <table className="w-full text-center border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-30">
            {/* Top row: House No., Name, Months */}
            <tr className="bg-slate-900 text-white border-b border-slate-800">
              <th className="py-2.5 px-3 border-r border-slate-800 text-left font-semibold sticky left-0 z-30 bg-slate-900 min-w-[90px]">
                House No.
              </th>
              <th className="py-2.5 px-3 border-r border-slate-800 text-left font-semibold sticky left-[90px] z-30 bg-slate-900 min-w-[150px]">
                Name
              </th>
              {MONTH_NAMES.map((m) => (
                <th
                  key={m}
                  colSpan={2}
                  className="py-2 px-2 font-semibold border-r border-slate-800 text-center min-w-[130px]"
                >
                  {m}
                </th>
              ))}
            </tr>
            {/* Sub-header row: Paid | Arrears */}
            <tr className="bg-slate-800 text-slate-300 text-[11px] font-medium border-b border-slate-700">
              <th className="py-1.5 px-3 border-r border-slate-700 text-left sticky left-0 z-30 bg-slate-800">
                —
              </th>
              <th className="py-1.5 px-3 border-r border-slate-700 text-left sticky left-[90px] z-30 bg-slate-800">
                —
              </th>
              {MONTH_NAMES.map((m) => (
                <React.Fragment key={`${m}-header`}>
                  <th className="py-1 px-1.5 text-emerald-400 border-r border-slate-700/60 font-semibold">
                    Paid
                  </th>
                  <th className="py-1 px-1.5 text-rose-400 border-r border-slate-700 font-semibold">
                    Arrears
                  </th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white/70 dark:bg-slate-900/60">
            {loading && Object.keys(matrixData).length === 0 ? (
              <tr>
                <td colSpan={26} className="py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-sky-500" />
                    <span>Loading annual ledger matrix...</span>
                  </div>
                </td>
              </tr>
            ) : filteredTenants.length === 0 ? (
              <tr>
                <td colSpan={26} className="py-8 text-center text-slate-400">
                  No matching tenants found.
                </td>
              </tr>
            ) : (
              filteredTenants.map((tenant) => {
                const unit = tenant.unit_id ? unitMap.get(tenant.unit_id) : null;
                const tenantRow = matrixData[tenant.id] || {};

                return (
                  <tr
                    key={tenant.id}
                    className="hover:bg-sky-50/40 dark:hover:bg-slate-800/50 transition-colors group"
                  >
                    {/* House No (Sticky) */}
                    <td className="py-2.5 px-3 text-left font-bold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 sticky left-0 z-20 bg-white dark:bg-slate-900 whitespace-nowrap shadow-xs">
                      <div className="flex items-center gap-1.5">
                        <span>{unit ? `Unit ${unit.unit_number}` : 'Unassigned'}</span>
                        {unit?.unit_type && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                            {formatUnitType(unit.unit_type)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Tenant Name (Sticky + Click to view statement) */}
                    <td className="py-2.5 px-3 text-left border-r border-slate-200 dark:border-slate-800 sticky left-[90px] z-20 bg-white dark:bg-slate-900 whitespace-nowrap shadow-xs">
                      <Link
                        href={`/tenants/${tenant.id}`}
                        className="font-semibold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-sky-400 flex items-center gap-1.5 group-hover:underline"
                        title="Click to view tenant's annual ledger statement"
                      >
                        <span className="truncate max-w-[130px] font-bold uppercase">{tenant.name}</span>
                        <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-sky-500 shrink-0" />
                      </Link>
                    </td>

                    {/* 12 Months: Paid and Arrears Inputs */}
                    {MONTH_NAMES.map((m, idx) => {
                      const monthNum = String(idx + 1).padStart(2, '0');
                      const period = `${year}-${monthNum}`;
                      const cell = tenantRow[period] || { paid: 0, balance: 0 };
                      const isDirty = dirtyCells.has(`${tenant.id}:${period}`);

                      return (
                        <React.Fragment key={period}>
                          {/* Paid Input */}
                          <td
                            className={`p-1 border-r border-slate-100 dark:border-slate-800/80 ${
                              isDirty
                                ? 'bg-amber-100/40 dark:bg-amber-950/30'
                                : 'bg-emerald-50/15 dark:bg-emerald-950/10'
                            }`}
                          >
                            <input
                              type="number"
                              min="0"
                              step="100"
                              value={cell.paid === 0 ? '' : cell.paid}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleCellChange(
                                  tenant.id,
                                  period,
                                  'paid',
                                  e.target.value === '' ? 0 : parseFloat(e.target.value) || 0
                                )
                              }
                              placeholder="0"
                              className="w-full text-center py-1 px-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-500 placeholder-slate-300"
                              title={`${tenant.name} - ${m} Paid`}
                            />
                          </td>

                          {/* Arrears Input */}
                          <td
                            className={`p-1 border-r border-slate-200 dark:border-slate-800 ${
                              isDirty
                                ? 'bg-amber-100/40 dark:bg-amber-950/30'
                                : 'bg-rose-50/15 dark:bg-rose-950/10'
                            }`}
                          >
                            <input
                              type="number"
                              min="0"
                              step="100"
                              value={cell.balance === 0 ? '' : cell.balance}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleCellChange(
                                  tenant.id,
                                  period,
                                  'balance',
                                  e.target.value === '' ? 0 : parseFloat(e.target.value) || 0
                                )
                              }
                              placeholder="0"
                              className="w-full text-center py-1 px-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-rose-600 dark:text-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-500 placeholder-slate-300"
                              title={`${tenant.name} - ${m} Arrears`}
                            />
                          </td>
                        </React.Fragment>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="px-6 py-3 border-t border-slate-200/70 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/30 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div>
          Showing <span className="font-semibold text-slate-800 dark:text-slate-200">{filteredTenants.length}</span> tenants across 12 billing periods.
        </div>
        <div className="flex items-center gap-2">
          {dirtyCells.size > 0 ? (
            <span className="text-amber-500 font-semibold flex items-center gap-1">
              ● {dirtyCells.size} cell(s) modified — don&apos;t forget to save!
            </span>
          ) : (
            <span className="text-emerald-500 flex items-center gap-1 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" /> All changes synced to Supabase
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
