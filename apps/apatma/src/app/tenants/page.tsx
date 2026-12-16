'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Building2, ArrowRight } from 'lucide-react';
import { Navbar } from '../../components/Navbar';
import { StatsCards } from '../../components/StatsCards';
import { DataTable } from '../../components/DataTable';
import { RecordModal, TenantSavePayload } from '../../components/RecordModal';
import { DeleteConfirmModal } from '../../components/DeleteConfirmModal';
import { BulkTenantImportModal } from '../../components/BulkTenantImportModal';
import { ToastContainer, ToastMessage } from '../../components/Toast';
import { supabase, withRetry } from '../../lib/supabase';
import { getCurrentUserOrgId } from '../../lib/propertyService';
import { Tenant, Unit, Property, TenantStatus } from '../../types/database';
import { notifyLedgerUpdated } from '../../lib/ledgerService';
import { useData } from '../../context/DataContext';

export default function TenantsPage() {
  const {
    tenants,
    units,
    properties,
    loading,
    isRefreshing,
    refreshData,
    displayUnits,
    displayTenants,
    activePropertyId: selectedPropertyId,
    setActivePropertyId,
  } = useData();

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);

  // Delete/Archive Modal State
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string; unit_id?: string | null } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Toast Helpers
  const addToast = (type: 'success' | 'error' | 'info', title: string, message?: string) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    setToasts((prev) => [...prev, { id, type, title, message }]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Resolve Property Scope from URL parameter if present
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const propParam = urlParams.get('propertyId');
      if (propParam) {
        setActivePropertyId(propParam);
      }
    }
  }, [setActivePropertyId]);

  // Handle Save (Create or Update)
  const handleSaveRecord = async (formData: TenantSavePayload) => {
    // Validate unit occupancy conflict
    if (formData.unit_id) {
      const conflictTenant = tenants.find(
        (t) =>
          t.unit_id === formData.unit_id &&
          (!t.move_out_date || t.status === 'ACTIVE') &&
          t.id !== selectedTenant?.id
      );

      if (conflictTenant) {
        const conflictUnit = units.find((u) => u.id === formData.unit_id);
        const unitName = conflictUnit ? `Unit ${conflictUnit.unit_number}` : 'Selected unit';
        const errorMsg = `${unitName} is currently occupied by ${conflictTenant.name}. A unit cannot be assigned to multiple active tenants simultaneously.`;
        addToast('error', 'Unit Assignment Conflict', errorMsg);
        throw new Error(errorMsg);
      }
    }

    if (selectedTenant) {
      // Update existing record
      const { error } = await supabase
        .from('tenants')
        .update({
          name: formData.name,
          phone: formData.phone,
          whatsapp_number: formData.whatsapp_number,
          email: formData.email,
          unit_id: formData.unit_id,
          deposit: formData.deposit,
          status: formData.status,
          move_in_date: formData.move_in_date,
          move_out_date: formData.move_out_date || null,
        })
        .eq('id', selectedTenant.id);

      if (error) throw error;

      // Update unit status if unit was changed
      if (selectedTenant.unit_id && selectedTenant.unit_id !== formData.unit_id) {
        await supabase
          .from('units')
          .update({ status: 'VACANT' })
          .eq('id', selectedTenant.unit_id);
      }
      if (formData.unit_id) {
        await supabase
          .from('units')
          .update({ status: 'OCCUPIED' })
          .eq('id', formData.unit_id);
      }

      addToast(
        'success',
        'Record Updated',
        `${formData.name}'s details were updated successfully.`
      );
    } else {
      // Create new record — resolve org from current user
      const orgId =
        properties[0]?.organization_id ||
        tenants[0]?.organization_id ||
        (await getCurrentUserOrgId()) ||
        null;

      if (!orgId) {
        throw new Error('Could not determine your organization. Please log out and log in again.');
      }

      const { data: newTenant, error } = await supabase.from('tenants').insert([
        {
          organization_id: orgId,
          name: formData.name,
          phone: formData.phone,
          whatsapp_number: formData.whatsapp_number,
          email: formData.email,
          unit_id: formData.unit_id,
          deposit: formData.deposit,
          status: formData.status,
          move_in_date: formData.move_in_date,
          move_out_date: formData.move_out_date || null,
        },
      ]).select().single();

      if (error) throw error;

      // Handle demarcated initial move-in payment if provided
      const initPay = formData.initialPayment;
      if (initPay && newTenant) {
        const payDate = initPay.paymentDate || formData.move_in_date || new Date().toISOString().substring(0, 10);
        const refBase = (initPay.reference && initPay.reference.trim()) || `ONB-${Date.now().toString(36).toUpperCase()}`;

        // 1. If deposit portion > 0, insert isolated security deposit record
        if (Number(initPay.depositAmount) > 0) {
          await supabase.from('payments').insert([
            {
              organization_id: orgId,
              tenant_id: newTenant.id,
              unit_id: formData.unit_id || null,
              amount: Number(initPay.depositAmount),
              payment_method: initPay.paymentMethod || 'MPESA',
              reference: refBase,
              payment_date: payDate,
              status: 'COMPLETED',
              notes: `[SECURITY_DEPOSIT] Move-in Security Deposit (${initPay.depositBreakdownText || 'Held Guarantee'}) [APPROVED_BY_ADMIN]`,
            },
          ]);
        }

        // 2. If 1st month rent portion > 0, insert standard rent payment
        if (Number(initPay.rentAmount) > 0) {
          const rentPeriod = payDate.substring(0, 7);
          await supabase.from('payments').insert([
            {
              organization_id: orgId,
              tenant_id: newTenant.id,
              unit_id: formData.unit_id || null,
              amount: Number(initPay.rentAmount),
              payment_method: initPay.paymentMethod || 'MPESA',
              reference: initPay.reference ? `${refBase}-RENT` : `RENT-${Date.now().toString(36).toUpperCase()}`,
              payment_date: payDate,
              period: rentPeriod,
              status: 'COMPLETED',
              notes: `Month 1 move-in rent payment [APPROVED_BY_ADMIN]`,
            },
          ]);
        }
      }

      if (formData.unit_id) {
        await supabase
          .from('units')
          .update({ status: 'OCCUPIED' })
          .eq('id', formData.unit_id);
      }

      notifyLedgerUpdated();

      addToast(
        'success',
        'Tenant Registered',
        `${formData.name} was successfully registered.`
      );
    }

    setIsModalOpen(false);
    await refreshData(true);
  };

  // Handle Quick Status Change from Table Row
  const handleQuickStatusChange = async (tenantId: string, newStatus: TenantStatus) => {
    try {
      const { error } = await supabase
        .from('tenants')
        .update({ status: newStatus })
        .eq('id', tenantId);

      if (error) throw error;

      await refreshData(true);
      addToast('info', 'Status Updated', `Record status changed to ${newStatus}.`);
    } catch (err: unknown) {
      const e = err as { message?: string };
      addToast('error', 'Status Update Failed', e.message || 'Could not update status.');
    }
  };

  // Open Edit Modal
  const handleEditTenant = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    setIsModalOpen(true);
  };

  // Open Add Modal
  const handleAddNewTenant = () => {
    setSelectedTenant(null);
    setIsModalOpen(true);
  };

  // Delete / Archive confirmation triggers
  const promptDeleteTenant = (tenantId: string, tenantName: string) => {
    const found = tenants.find((t) => t.id === tenantId);
    setDeleteTarget({ id: tenantId, name: tenantName, unit_id: found?.unit_id });
  };

  const handleConfirmPermanentDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    const targetName = deleteTarget.name;
    const targetTenant = tenants.find((t) => t.id === targetId);
    const uId = deleteTarget.unit_id || targetTenant?.unit_id;

    // Dismiss modal immediately for 0ms instant user experience
    setDeleteTarget(null);

    try {
      // Execute all child record deletions and unit unlinking concurrently in 1 parallel batch
      await Promise.allSettled([
        uId ? supabase.from('units').update({ status: 'VACANT' }).eq('id', uId) : Promise.resolve(),
        supabase.from('tenants').update({ unit_id: null }).eq('id', targetId),
        supabase.from('payments').delete().eq('tenant_id', targetId),
        supabase.from('bills').delete().eq('tenant_id', targetId),
        supabase.from('notifications').delete().eq('tenant_id', targetId),
        supabase.from('notification_preferences').delete().eq('tenant_id', targetId),
      ]);

      // Delete the primary tenant record
      const { error } = await supabase.from('tenants').delete().eq('id', targetId);
      if (error) throw error;

      notifyLedgerUpdated();
      refreshData();
      addToast('success', 'Record Deleted', `${targetName} was permanently removed.`);
    } catch (err: unknown) {
      const e = err as { message?: string };
      console.error('Error deleting tenant:', err);
      addToast('error', 'Delete Failed', e.message || 'Could not delete tenant record.');
      refreshData();
    }
  };

  const handleConfirmArchive = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    const targetName = deleteTarget.name;
    const uId = deleteTarget.unit_id;

    // Dismiss modal immediately for 0ms instant response
    setDeleteTarget(null);

    try {
      await Promise.all([
        supabase.from('tenants').update({ status: 'ARCHIVED', unit_id: null }).eq('id', targetId),
        uId ? supabase.from('units').update({ status: 'VACANT' }).eq('id', uId) : Promise.resolve(),
      ]);

      notifyLedgerUpdated();
      refreshData();
      addToast('info', 'Record Archived', `${targetName} was archived and unit released.`);
    } catch (err: unknown) {
      const e = err as { message?: string };
      addToast('error', 'Archive Failed', e.message || 'Could not archive record.');
      refreshData();
    }
  };

  const activePropertyName = useMemo(() => {
    if (selectedPropertyId === 'ALL') return 'All Properties';
    const found = properties.find((p) => p.id === selectedPropertyId);
    return found?.name || properties[0]?.name || 'My Property';
  }, [properties, selectedPropertyId]);

  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-50/50 dark:bg-[#070b14]">
      {/* Top Navigation */}
      <Navbar
        onAddNew={handleAddNewTenant}
        onRefresh={() => refreshData(true)}
        loading={isRefreshing}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-3.5 flex flex-col">
        {/* KPI Metrics */}
        <StatsCards tenants={displayTenants} units={displayUnits} />

        {/* Directory Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Tenant Directory
          </h2>
        </div>

        {/* Directory Table */}
        <DataTable
          tenants={displayTenants}
          units={displayUnits}
          loading={loading && displayTenants.length === 0}
          onRefresh={() => refreshData(true)}
          onAddNew={handleAddNewTenant}
          onBulkImport={() => setIsBulkImportOpen(true)}
          onEdit={handleEditTenant}
          onDelete={promptDeleteTenant}
          onQuickStatusChange={handleQuickStatusChange}
        />
      </main>

      {/* Bulk Register Import Modal */}
      <BulkTenantImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onSuccess={async () => {
          await refreshData(true);
          addToast('success', 'Bulk Import Complete', 'Tenants were registered successfully.');
        }}
        units={displayUnits}
        tenants={displayTenants}
        properties={properties}
        activePropertyId={selectedPropertyId}
      />

      {/* Add / Edit Modal */}
      <RecordModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveRecord}
        initialData={selectedTenant}
        units={displayUnits}
        tenants={displayTenants}
      />

      {/* Delete / Archive Confirmation Dialog */}
      <DeleteConfirmModal
        isOpen={!!deleteTarget}
        tenantName={deleteTarget?.name || ''}
        onClose={() => setDeleteTarget(null)}
        onConfirmDelete={handleConfirmPermanentDelete}
        onArchive={handleConfirmArchive}
        loading={isDeleting}
      />

      {/* Floating Feedback Toasts */}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}
