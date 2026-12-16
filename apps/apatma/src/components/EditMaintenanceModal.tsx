'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Wrench,
  Building,
  User,
  Phone,
  Calendar,
  DollarSign,
  AlertTriangle,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  UserCheck,
} from 'lucide-react';
import { MaintenanceRequest, MaintenanceCategory, MaintenancePriority, MaintenanceStatus, Unit, Tenant } from '../types/database';
import { formatCurrency } from '../lib/formatters';

interface EditMaintenanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: MaintenanceRequest | null;
  units: Unit[];
  tenants: Tenant[];
  propertyId: string;
  onSave: (data: Partial<MaintenanceRequest>) => Promise<void>;
}

const CATEGORIES: { id: MaintenanceCategory; label: string }[] = [
  { id: 'PLUMBING', label: 'Plumbing & Water' },
  { id: 'ELECTRICAL', label: 'Electrical & Lighting' },
  { id: 'CARPENTRY', label: 'Doors, Windows & Locks' },
  { id: 'APPLIANCE', label: 'Appliances & Heating' },
  { id: 'PAINTING', label: 'Painting & Walls' },
  { id: 'SECURITY', label: 'Security & Access' },
  { id: 'HVAC', label: 'Ventilation & AC' },
  { id: 'GENERAL', label: 'General Repairs' },
];

const PRIORITIES: { id: MaintenancePriority; label: string; color: string }[] = [
  { id: 'LOW', label: 'Low', color: 'text-slate-600 bg-slate-100 dark:bg-slate-800' },
  { id: 'MEDIUM', label: 'Medium', color: 'text-sky-700 bg-sky-50 dark:bg-sky-950/50' },
  { id: 'HIGH', label: 'High', color: 'text-amber-700 bg-amber-50 dark:bg-amber-950/50' },
  { id: 'EMERGENCY', label: 'Emergency', color: 'text-rose-700 bg-rose-50 dark:bg-rose-950/50' },
];

export const EditMaintenanceModal: React.FC<EditMaintenanceModalProps> = ({
  isOpen,
  onClose,
  request,
  units,
  tenants,
  propertyId,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [unitId, setUnitId] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [category, setCategory] = useState<MaintenanceCategory>('PLUMBING');
  const [priority, setPriority] = useState<MaintenancePriority>('MEDIUM');
  const [status, setStatus] = useState<MaintenanceStatus>('OPEN');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [assignedPhone, setAssignedPhone] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [estimatedCost, setEstimatedCost] = useState<number | ''>('');
  const [actualCost, setActualCost] = useState<number | ''>('');
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    if (request) {
      setTitle(request.title || '');
      setUnitId(request.unit_id || '');
      setTenantName(request.tenant_name || '');
      setTenantPhone(request.tenant_phone || '');
      setCategory(request.category || 'GENERAL');
      setPriority(request.priority || 'MEDIUM');
      setStatus(request.status || 'OPEN');
      setDescription(request.description || '');
      setAssignedTo(request.assigned_to || '');
      setAssignedPhone(request.assigned_phone || '');
      setScheduledDate(request.scheduled_date || '');
      setEstimatedCost(request.estimated_cost ?? '');
      setActualCost(request.actual_cost ?? '');
      setNotes(request.notes || '');
    } else {
      // New request default
      setTitle('');
      setUnitId('');
      setTenantName('');
      setTenantPhone('');
      setCategory('PLUMBING');
      setPriority('MEDIUM');
      setStatus('OPEN');
      setDescription('');
      setAssignedTo('');
      setAssignedPhone('');
      setScheduledDate(new Date().toISOString().substring(0, 10));
      setEstimatedCost('');
      setActualCost('');
      setNotes('');
    }

    setErrorMsg(null);
  }, [isOpen, request]);

  // When a unit is picked, automatically fill tenant name and phone if unit is occupied!
  const handleUnitChange = (selectedId: string) => {
    setUnitId(selectedId);
    if (!selectedId) {
      setTenantName('');
      setTenantPhone('');
      return;
    }

    const occupiedTenant = tenants.find((t) => t.unit_id === selectedId && t.status === 'ACTIVE');
    if (occupiedTenant) {
      setTenantName(occupiedTenant.name);
      setTenantPhone(occupiedTenant.phone || '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Please provide a brief title describing the issue.');
      return;
    }
    if (!description.trim()) {
      setErrorMsg('Please describe the maintenance request.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg(null);

      const matchedUnit = units.find((u) => u.id === unitId);
      const matchedTenant = tenants.find((t) => t.unit_id === unitId && t.status === 'ACTIVE');

      await onSave({
        id: request?.id,
        property_id: propertyId,
        unit_id: unitId || null,
        tenant_id: matchedTenant?.id || request?.tenant_id || null,
        unit_number: matchedUnit ? matchedUnit.unit_number : 'General Facility',
        tenant_name: tenantName.trim() || 'Property Office',
        tenant_phone: tenantPhone.trim(),
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        status,
        assigned_to: assignedTo.trim(),
        assigned_phone: assignedPhone.trim(),
        scheduled_date: scheduledDate || null,
        estimated_cost: estimatedCost === '' ? 0 : Number(estimatedCost),
        actual_cost: actualCost === '' ? 0 : Number(actualCost),
        notes: notes.trim(),
        reported_at: request?.reported_at || new Date().toISOString(),
      });

      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save maintenance request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl my-8 overflow-hidden flex flex-col max-h-[92vh]">
        {/* HEADER */}
        <div className="py-5 px-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-md">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {request ? 'Edit Maintenance Request' : 'New Maintenance Request'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Record repairs, assign technicians, and track work orders.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5 flex-1">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TITLE & CATEGORY */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Issue Summary / Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Broken shower mixer / Kitchen pipe leak"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MaintenanceCategory)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Urgency / Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as MaintenancePriority)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} Priority
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* UNIT & REPORTING TENANT */}
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Location & Reporter
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Unit Location
                </label>
                <select
                  value={unitId}
                  onChange={(e) => handleUnitChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                >
                  <option value="">-- General Common Area --</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      Unit {u.unit_number} ({u.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tenant Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. John Doe"
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tenant Phone
                </label>
                <input
                  type="text"
                  placeholder="e.g. 0712 345 678"
                  value={tenantPhone}
                  onChange={(e) => setTenantPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>

          {/* DESCRIPTION */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Detailed Description & Symptoms *
            </label>
            <textarea
              required
              rows={3}
              placeholder="Provide specific details about the issue, exact room location, or what caused it..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500 resize-none"
            />
          </div>

          {/* ASSIGNMENT & STATUS */}
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Assignment & Costs
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Assigned Technician / Fundi
                </label>
                <input
                  type="text"
                  placeholder="e.g. John Plumber"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Technician Phone
                </label>
                <input
                  type="text"
                  placeholder="e.g. 0722 000 111"
                  value={assignedPhone}
                  onChange={(e) => setAssignedPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Scheduled Date
                </label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Work Order Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MaintenanceStatus)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                >
                  <option value="OPEN">OPEN (Reported / Pending)</option>
                  <option value="IN_PROGRESS">IN PROGRESS (Work Underway)</option>
                  <option value="WAITING_PARTS">WAITING PARTS / MATERIALS</option>
                  <option value="RESOLVED">RESOLVED (Completed)</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Estimated Cost (Ksh)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 2500"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Actual Cost (Ksh)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 2300"
                  value={actualCost}
                  onChange={(e) => setActualCost(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Resolution Notes / Contractor Remarks
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Replaced P-trap and tested water pressure. No leaks found."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500 resize-none"
              />
            </div>
          </div>

          {/* ACTIONS */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity shadow-md disabled:opacity-50 flex items-center gap-2"
            >
              <Wrench className="w-4 h-4" />
              <span>{isSubmitting ? 'Saving...' : request ? 'Save Changes' : 'Create Request'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

