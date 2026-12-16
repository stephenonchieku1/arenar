'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  FileSignature,
  Building2,
  Calendar,
  DollarSign,
  Users,
  Search,
  Filter,
  Plus,
  RefreshCw,
  Phone,
  MessageSquare,
  AlertCircle,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ExternalLink,
  ChevronRight,
  Shield,
  Home,
  Upload,
  Download,
  Eye,
  Printer,
  Trash2,
  FileCheck,
  RotateCw,
  MoreVertical,
} from 'lucide-react';
import { Navbar } from '../../components/Navbar';
import { ToastContainer, ToastMessage } from '../../components/Toast';
import { EditLeaseModal } from '../../components/EditLeaseModal';
import { LeaseDocumentModal } from '../../components/LeaseDocumentModal';
import { LeaseAgreementPrintModal } from '../../components/LeaseAgreementPrintModal';
import { useData } from '../../context/DataContext';
import { supabase } from '../../lib/supabase';
import { getCurrentUserOrgId } from '../../lib/propertyService';
import { notifyLedgerUpdated } from '../../lib/ledgerService';
import { Tenant, Unit, Property, TenantStatus } from '../../types/database';
import {
  formatCurrency,
  formatDateDDMMYYYY,
  formatUnitTypeFull,
  formatWhatsAppNumber,
  formatDisplayPhone,
} from '../../lib/formatters';
import {
  getDocumentIndex,
  getStoredDocumentIndex,
  uploadLeaseDocument,
  saveLeaseDocument,
  getLeaseMeta,
  saveLeaseMeta,
} from '../../lib/leaseDocumentService';

type LeaseFilter = 'ALL' | 'ACTIVE' | 'EXPIRING' | 'OPEN_ENDED' | 'MISSING_DOC' | 'ARCHIVED';

export default function LeasesPage() {
  const {
    tenants,
    units,
    properties,
    loading,
    refreshData,
    displayUnits,
    displayTenants,
    activePropertyId,
  } = useData();

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState<LeaseFilter>('ALL');

  // Modals state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);

  // Document index cache to trigger fast badge updates
  const [docIndex, setDocIndex] = useState<Record<string, any>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTargetTenant, setUploadTargetTenant] = useState<Tenant | null>(null);

  const addToast = (type: 'success' | 'error' | 'info', title: string, message?: string) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    setToasts((prev) => [...prev, { id, type, title, message }]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Sync document index from Supabase + local cache
  const syncDocs = useCallback(async () => {
    // 1. Initial local cache for zero delay
    const local = getStoredDocumentIndex();
    setDocIndex(local);

    // 2. Fetch cloud document index for all visible tenants
    if (displayTenants && displayTenants.length > 0) {
      try {
        const tenantIds = displayTenants.map((t) => t.id);
        const remote = await getDocumentIndex(tenantIds);
        setDocIndex((prev) => ({ ...prev, ...remote }));
      } catch (err) {
        console.warn('Could not fetch cloud document index:', err);
      }
    }
  }, [displayTenants]);

  useEffect(() => {
    syncDocs();
    window.addEventListener('apatma_lease_docs_changed', syncDocs);
    return () => {
      window.removeEventListener('apatma_lease_docs_changed', syncDocs);
    };
  }, [syncDocs]);

  // Unit lookup mapping
  const unitMap = useMemo(() => {
    const map = new Map<string, Unit>();
    displayUnits.forEach((u) => map.set(u.id, u));
    return map;
  }, [displayUnits]);

  // Active property lookup
  const currentProperty = useMemo(() => {
    return properties.find((p) => p.id === activePropertyId) || properties[0] || null;
  }, [properties, activePropertyId]);

  // Helper: check if a lease is expiring in the next 60 days
  const isExpiringSoon = useCallback((moveOutDate?: string | null) => {
    if (!moveOutDate) return false;
    const now = new Date();
    const end = new Date(moveOutDate);
    const diffDays = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays <= 60;
  }, []);

  // Compute stats
  const stats = useMemo(() => {
    const active = displayTenants.filter((t) => t.status === 'ACTIVE');
    const openEnded = active.filter((t) => !t.move_out_date);
    const expiringSoon = active.filter((t) => isExpiringSoon(t.move_out_date));
    const missingDocs = active.filter((t) => !docIndex[t.id]);
    const totalDeposits = active.reduce((acc, t) => acc + (Number(t.deposit) || 0), 0);

    return {
      activeCount: active.length,
      openEndedCount: openEnded.length,
      expiringCount: expiringSoon.length,
      missingDocsCount: missingDocs.length,
      totalDeposits,
      totalTenants: displayTenants.length,
    };
  }, [displayTenants, isExpiringSoon, docIndex]);

  // Filtered and searched leases
  const filteredLeases = useMemo(() => {
    return displayTenants.filter((tenant) => {
      const unit = tenant.unit_id ? unitMap.get(tenant.unit_id) : null;
      const unitNumber = unit ? unit.unit_number.toLowerCase() : '';
      const name = tenant.name.toLowerCase();
      const phone = (tenant.phone || '').toLowerCase();
      const term = searchTerm.toLowerCase().trim();

      const matchesSearch = !term || name.includes(term) || unitNumber.includes(term) || phone.includes(term);
      if (!matchesSearch) return false;

      if (filter === 'ACTIVE') return tenant.status === 'ACTIVE';
      if (filter === 'EXPIRING') return tenant.status === 'ACTIVE' && isExpiringSoon(tenant.move_out_date);
      if (filter === 'OPEN_ENDED') return tenant.status === 'ACTIVE' && !tenant.move_out_date;
      if (filter === 'MISSING_DOC') return tenant.status === 'ACTIVE' && !docIndex[tenant.id];
      if (filter === 'ARCHIVED') return tenant.status === 'ARCHIVED' || tenant.status === 'INACTIVE';
      return true;
    });
  }, [displayTenants, unitMap, searchTerm, filter, isExpiringSoon, docIndex]);

  // Save lease details from EditLeaseModal
  const handleSaveLease = async (payload: {
    tenantId?: string;
    name: string;
    phone: string;
    whatsapp_number: string;
    email: string;
    unit_id: string | null;
    rent_amount: number;
    deposit: number;
    move_in_date: string;
    move_out_date: string | null;
    status: TenantStatus;
    gracePeriodDays: number;
    specialClauses: string;
  }) => {
    // Check unit occupancy conflicts
    if (payload.unit_id) {
      const conflict = tenants.find(
        (t) =>
          t.unit_id === payload.unit_id &&
          (!t.move_out_date || t.status === 'ACTIVE') &&
          t.id !== payload.tenantId
      );

      if (conflict) {
        const cUnit = units.find((u) => u.id === payload.unit_id);
        const name = cUnit ? `Unit ${cUnit.unit_number}` : 'Selected unit';
        throw new Error(`${name} is already occupied by ${conflict.name}. Please select a vacant unit.`);
      }
    }

    if (payload.tenantId) {
      // 1. Update existing tenant record
      const { error: tenantErr } = await supabase
        .from('tenants')
        .update({
          name: payload.name,
          phone: payload.phone,
          whatsapp_number: payload.whatsapp_number,
          email: payload.email || null,
          unit_id: payload.unit_id,
          deposit: payload.deposit,
          status: payload.status,
          move_in_date: payload.move_in_date,
          move_out_date: payload.move_out_date || null,
        })
        .eq('id', payload.tenantId);

      if (tenantErr) throw tenantErr;

      // 2. If unit rent was updated, sync to units table
      if (payload.unit_id && payload.rent_amount > 0) {
        await supabase
          .from('units')
          .update({
            rent_amount: payload.rent_amount,
            status: payload.status === 'ACTIVE' ? 'OCCUPIED' : 'VACANT',
          })
          .eq('id', payload.unit_id);
      }

      // Handle unassigned previous unit if changed
      if (selectedTenant?.unit_id && selectedTenant.unit_id !== payload.unit_id) {
        await supabase.from('units').update({ status: 'VACANT' }).eq('id', selectedTenant.unit_id);
      }

      addToast('success', 'Lease Updated', `Lease terms for ${payload.name} saved successfully.`);
    } else {
      // Create new lease / tenant
      const orgId =
        properties[0]?.organization_id ||
        tenants[0]?.organization_id ||
        (await getCurrentUserOrgId()) ||
        null;

      if (!orgId) throw new Error('Could not determine active organization. Please log in again.');

      const { data: newTenant, error: insErr } = await supabase
        .from('tenants')
        .insert([
          {
            organization_id: orgId,
            name: payload.name,
            phone: payload.phone,
            whatsapp_number: payload.whatsapp_number,
            email: payload.email || null,
            unit_id: payload.unit_id,
            deposit: payload.deposit,
            status: payload.status,
            move_in_date: payload.move_in_date,
            move_out_date: payload.move_out_date || null,
          },
        ])
        .select()
        .single();

      if (insErr) throw insErr;

      if (payload.unit_id) {
        await supabase
          .from('units')
          .update({
            rent_amount: payload.rent_amount > 0 ? payload.rent_amount : undefined,
            status: 'OCCUPIED',
          })
          .eq('id', payload.unit_id);
      }

      notifyLedgerUpdated();
      addToast('success', 'Lease Registered', `New lease for ${payload.name} created.`);
    }

    await refreshData(true);
    syncDocs();
  };

  // Quick Inline File Upload trigger
  const triggerInlineUpload = (tenant: Tenant) => {
    setUploadTargetTenant(tenant);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleInlineFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uploadTargetTenant) return;

    if (file.size > 20 * 1024 * 1024) {
      addToast('error', 'File Too Large', 'Selected document exceeds 20MB limit.');
      return;
    }

    try {
      const orgId = uploadTargetTenant.organization_id || (await getCurrentUserOrgId()) || '';
      await uploadLeaseDocument({
        tenantId: uploadTargetTenant.id,
        organizationId: orgId,
        propertyId: uploadTargetTenant.units?.property_id,
        file,
        status: 'SIGNED',
      });
      await syncDocs();
      addToast(
        'success',
        'Document Uploaded',
        `Signed lease agreement attached for ${uploadTargetTenant.name}.`
      );
    } catch (cloudErr: any) {
      console.warn('Cloud upload failed, attempting local fallback:', cloudErr);
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const dataUrl = reader.result as string;
          await saveLeaseDocument(uploadTargetTenant.id, {
            fileName: file.name,
            fileSize: file.size,
            fileType: file.type || 'application/octet-stream',
            dataUrl,
            propertyId: uploadTargetTenant.organization_id,
            status: 'SIGNED',
          });
          await syncDocs();
          addToast(
            'success',
            'Document Saved',
            `Signed lease agreement saved for ${uploadTargetTenant.name}.`
          );
        } catch (err: any) {
          addToast('error', 'Upload Failed', err?.message || 'Could not save file.');
        } finally {
          setUploadTargetTenant(null);
        }
      };
      reader.readAsDataURL(file);
      return;
    } finally {
      setUploadTargetTenant(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-[#070b14] text-slate-900 dark:text-white flex flex-col font-sans transition-colors duration-300">
      <ToastContainer toasts={toasts} onDismiss={removeToast} />

      {/* HIDDEN INLINE FILE INPUT */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,image/*,.docx"
        onChange={handleInlineFileChange}
        className="hidden"
      />

      {/* HEADER NAVBAR */}
      <Navbar
        pageTitle="Leases & Agreements"
        pageIcon={FileSignature}
        onAddNew={() => {
          setSelectedTenant(null);
          setIsEditModalOpen(true);
        }}
        addNewLabel="New Lease"
        onRefresh={() => refreshData(true)}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full space-y-6">
        {/* STATS OVERVIEW CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Active Leases */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Leases
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <FileSignature className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {stats.activeCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Out of {stats.totalTenants} total tenant records
              </p>
            </div>
          </div>

          {/* Expiring Soon */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Expiring Soon (≤60d)
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400">
                {stats.expiringCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Up for renewal or notice soon
              </p>
            </div>
          </div>

          {/* Missing Signed Agreement Documents */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Missing Documents
              </span>
              <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <Upload className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400">
                {stats.missingDocsCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Active leases lacking uploaded PDF/scan
              </p>
            </div>
          </div>

          {/* Security Deposits in Escrow */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Deposits Held
              </span>
              <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {formatCurrency(stats.totalDeposits)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Total refundable security deposits
              </p>
            </div>
          </div>
        </div>

        {/* SEARCH & FILTER BAR */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search leases by tenant, unit number, or phone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500 transition-all"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {(
              [
                { id: 'ALL', label: 'All Leases' },
                { id: 'ACTIVE', label: 'Active' },
                { id: 'EXPIRING', label: `Expiring Soon (${stats.expiringCount})` },
                { id: 'OPEN_ENDED', label: 'Month-to-Month' },
                { id: 'MISSING_DOC', label: `Needs Document (${stats.missingDocsCount})` },
                { id: 'ARCHIVED', label: 'Archived' },
              ] as { id: LeaseFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* LEASES TABLE */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Lessee / Tenant</th>
                  <th className="py-3.5 px-4">Premises</th>
                  <th className="py-3.5 px-4 text-right">Rent / Mo</th>
                  <th className="py-3.5 px-4 text-right">Deposit</th>
                  <th className="py-3.5 px-4">Lease Term</th>
                  <th className="py-3.5 px-4">Signed Document</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Lease Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredLeases.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-14 text-center text-slate-500 dark:text-slate-400">
                      <FileSignature className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                      <p className="font-bold text-slate-700 dark:text-slate-300">No leases found matching this criteria</p>
                      <p className="text-[11px] mt-0.5 text-slate-400">Click "New Lease" above to create or upload a contract.</p>
                    </td>
                  </tr>
                ) : (
                  filteredLeases.map((tenant) => {
                    const unit = tenant.unit_id ? unitMap.get(tenant.unit_id) : null;
                    const rent = unit ? unit.rent_amount : 0;
                    const hasDoc = !!docIndex[tenant.id];
                    const docInfo = docIndex[tenant.id];
                    const expiring = isExpiringSoon(tenant.move_out_date);

                    return (
                      <tr
                        key={tenant.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors group"
                      >
                        {/* Lessee Info */}
                        <td className="py-3.5 px-4">
                          <Link
                            href={`/tenants/${tenant.id}`}
                            className="font-bold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
                          >
                            {tenant.name}
                          </Link>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>{formatDisplayPhone(tenant.phone)}</span>
                            {tenant.email && (
                              <>
                                <span>•</span>
                                <span className="truncate max-w-[130px]">{tenant.email}</span>
                              </>
                            )}
                          </div>
                        </td>

                        {/* Premises / Unit */}
                        <td className="py-3.5 px-4">
                          {unit ? (
                            <div>
                              <span className="font-bold text-slate-900 dark:text-white">
                                Unit {unit.unit_number}
                              </span>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {formatUnitTypeFull(unit.unit_type)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">Unassigned</span>
                          )}
                        </td>

                        {/* Monthly Rent */}
                        <td className="py-3.5 px-4 text-right font-bold text-slate-900 dark:text-white">
                          {unit ? formatCurrency(rent) : '—'}
                        </td>

                        {/* Deposit */}
                        <td className="py-3.5 px-4 text-right font-bold text-slate-700 dark:text-slate-300">
                          {formatCurrency(tenant.deposit || 0)}
                        </td>

                        {/* Lease Term */}
                        <td className="py-3.5 px-4">
                          <div className="space-y-0.5">
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              From: {tenant.move_in_date ? formatDateDDMMYYYY(tenant.move_in_date) : '—'}
                            </div>
                            {tenant.move_out_date ? (
                              <div className={`flex items-center gap-1 font-bold text-[11px] ${expiring ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                                <Calendar className="w-3 h-3" />
                                <span>Until: {formatDateDDMMYYYY(tenant.move_out_date)}</span>
                                {expiring && (
                                  <span className="px-1.5 py-0.2 rounded-sm text-[9px] font-black uppercase bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                    Expiring
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-bold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300">
                                Month-to-Month
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Signed Document Badge & Upload Trigger */}
                        <td className="py-3.5 px-4">
                          {hasDoc ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTenant(tenant);
                                setIsDocModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                              title="Click to preview or download signed agreement"
                            >
                              <FileCheck className="w-3.5 h-3.5" />
                              <span className="truncate max-w-[100px]">{docInfo.fileName || 'Attached'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => triggerInlineUpload(tenant)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Upload signed agreement"
                            >
                              <Upload className="w-3 h-3" />
                              <span>Upload File</span>
                            </button>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              tenant.status === 'ACTIVE'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {tenant.status}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Edit Lease Terms */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTenant(tenant);
                                setIsEditModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                              title="Edit Lease Dates, Rent & Terms"
                            >
                              Edit Lease
                            </button>

                            {/* Generate Tenancy Agreement */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTenant(tenant);
                                setIsPrintModalOpen(true);
                              }}
                              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                              title="Generate Official Printable Tenancy Agreement"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>

                            {/* View / Manage Document */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTenant(tenant);
                                setIsDocModalOpen(true);
                              }}
                              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                              title="Manage Uploaded Lease Document"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>

                            {/* WhatsApp link */}
                            {tenant.phone && (
                              <a
                                href={`https://wa.me/${formatWhatsAppNumber(tenant.whatsapp_number || tenant.phone)}`}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-500 hover:text-emerald-600 transition-colors"
                                title="Chat with Lessee on WhatsApp"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 1. EDIT LEASE MODAL */}
      <EditLeaseModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        tenant={selectedTenant}
        units={displayUnits}
        onSave={handleSaveLease}
      />

      {/* 2. LEASE DOCUMENT UPLOAD & PREVIEW MODAL */}
      <LeaseDocumentModal
        isOpen={isDocModalOpen}
        onClose={() => setIsDocModalOpen(false)}
        tenant={selectedTenant}
        unit={selectedTenant?.unit_id ? unitMap.get(selectedTenant.unit_id) : null}
        onDocumentUpdated={syncDocs}
      />

      {/* 3. PRINTABLE TENANCY AGREEMENT MODAL */}
      <LeaseAgreementPrintModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        tenant={selectedTenant}
        unit={selectedTenant?.unit_id ? unitMap.get(selectedTenant.unit_id) : null}
        property={currentProperty}
      />
    </div>
  );
}
