'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Wrench,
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
  Check,
  Eye,
  Edit,
  Trash2,
  Kanban,
  List,
  Sparkles,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { Navbar } from '../../components/Navbar';
import { ToastContainer, ToastMessage } from '../../components/Toast';
import { EditMaintenanceModal } from '../../components/EditMaintenanceModal';
import { MaintenanceDetailsModal } from '../../components/MaintenanceDetailsModal';
import { useData } from '../../context/DataContext';
import {
  MaintenanceRequest,
  MaintenanceStatus,
  MaintenanceCategory,
  MaintenancePriority,
  Unit,
  Tenant,
} from '../../types/database';
import {
  getMaintenanceRequests,
  saveMaintenanceRequest,
  updateMaintenanceStatus,
  deleteMaintenanceRequest,
  seedDefaultMaintenance,
} from '../../lib/maintenanceService';
import {
  formatCurrency,
  formatDateDDMMYYYY,
  formatWhatsAppNumber,
  formatDisplayPhone,
} from '../../lib/formatters';

type StatusFilter = 'ALL' | 'OPEN' | 'IN_PROGRESS' | 'WAITING_PARTS' | 'RESOLVED' | 'EMERGENCY';

export default function MaintenancePage() {
  const {
    tenants,
    units,
    properties,
    loading: dataLoading,
    refreshData,
    displayUnits,
    displayTenants,
    activePropertyId,
    activePropertyName,
  } = useData();

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');

  // Modals state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<MaintenanceRequest | null>(null);

  const addToast = (type: 'success' | 'error' | 'info', title: string, message?: string) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    setToasts((prev) => [...prev, { id, type, title, message }]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Fetch maintenance requests for the active property
  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getMaintenanceRequests(activePropertyId);

      // If empty and we have units/tenants, automatically seed starter requests for instant interactive UX
      if (data.length === 0 && displayUnits.length > 0 && activePropertyId) {
        const seeded = seedDefaultMaintenance(activePropertyId, displayUnits, displayTenants);
        setRequests(seeded);
      } else {
        setRequests(data);
      }
    } catch (e: any) {
      addToast('error', 'Failed to load requests', e?.message);
    } finally {
      setLoading(false);
    }
  }, [activePropertyId, displayUnits, displayTenants]);

  useEffect(() => {
    fetchRequests();

    const handleDataChanged = () => {
      fetchRequests();
    };

    window.addEventListener('apatma_maintenance_changed', handleDataChanged);
    return () => {
      window.removeEventListener('apatma_maintenance_changed', handleDataChanged);
    };
  }, [fetchRequests]);

  // Statistics calculation
  const stats = useMemo(() => {
    const total = requests.length;
    const openCount = requests.filter((r) => r.status === 'OPEN').length;
    const inProgressCount = requests.filter((r) => r.status === 'IN_PROGRESS' || r.status === 'WAITING_PARTS').length;
    const emergencyCount = requests.filter((r) => r.priority === 'EMERGENCY' && r.status !== 'RESOLVED' && r.status !== 'CANCELLED').length;
    const resolvedCount = requests.filter((r) => r.status === 'RESOLVED').length;
    const totalCost = requests.reduce((acc, r) => acc + (Number(r.actual_cost) || Number(r.estimated_cost) || 0), 0);

    return {
      total,
      openCount,
      inProgressCount,
      emergencyCount,
      resolvedCount,
      totalCost,
    };
  }, [requests]);

  // Filtered and searched requests
  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      const term = searchTerm.toLowerCase().trim();
      const matchesSearch =
        !term ||
        req.title.toLowerCase().includes(term) ||
        req.unit_number.toLowerCase().includes(term) ||
        req.tenant_name.toLowerCase().includes(term) ||
        (req.assigned_to || '').toLowerCase().includes(term) ||
        req.description.toLowerCase().includes(term);

      if (!matchesSearch) return false;

      // Status filter
      if (statusFilter === 'EMERGENCY') {
        if (req.priority !== 'EMERGENCY') return false;
      } else if (statusFilter !== 'ALL') {
        if (req.status !== statusFilter) return false;
      }

      // Category filter
      if (categoryFilter !== 'ALL') {
        if (req.category !== categoryFilter) return false;
      }

      return true;
    });
  }, [requests, searchTerm, statusFilter, categoryFilter]);

  // Handle Save (Create or Edit)
  const handleSaveRequest = async (payload: Partial<MaintenanceRequest>) => {
    try {
      await saveMaintenanceRequest(payload);
      await fetchRequests();
      addToast(
        'success',
        payload.id ? 'Request Updated' : 'Request Created',
        `Maintenance order for Unit ${payload.unit_number || ''} was saved.`
      );
    } catch (e: any) {
      addToast('error', 'Save Failed', e?.message || 'Could not save request.');
    }
  };

  // Handle Status Change
  const handleStatusChange = async (id: string, newStatus: MaintenanceStatus) => {
    try {
      await updateMaintenanceStatus(id, newStatus);
      await fetchRequests();
      addToast('info', 'Status Updated', `Work order marked as ${newStatus.replace('_', ' ')}.`);
      if (selectedRequest && selectedRequest.id === id) {
        setSelectedRequest((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
    } catch (e: any) {
      addToast('error', 'Status Change Failed', e?.message);
    }
  };

  // Handle Delete
  const handleDeleteRequest = async (id: string) => {
    try {
      await deleteMaintenanceRequest(id);
      setIsDetailsModalOpen(false);
      await fetchRequests();
      addToast('info', 'Request Removed', 'The maintenance request has been deleted.');
    } catch (e: any) {
      addToast('error', 'Delete Failed', e?.message);
    }
  };

  // Seed sample requests manually
  const handleSeedSamples = () => {
    if (activePropertyId) {
      const seeded = seedDefaultMaintenance(activePropertyId, displayUnits, displayTenants);
      setRequests(seeded);
      addToast('success', 'Sample Requests Added', 'Generated 3 realistic work orders for your units.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-[#070b14] text-slate-900 dark:text-white flex flex-col font-sans transition-colors duration-300">
      <ToastContainer toasts={toasts} onDismiss={removeToast} />

      {/* HEADER NAVBAR */}
      <Navbar
        pageTitle="Maintenance & Work Orders"
        pageIcon={Wrench}
        onAddNew={() => {
          setSelectedRequest(null);
          setIsEditModalOpen(true);
        }}
        addNewLabel="New Request"
        onRefresh={fetchRequests}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full space-y-6">
        {/* KPI OVERVIEW CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Total Requests */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Requests
              </span>
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                <Wrench className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <p className="text-2xl font-black text-slate-900 dark:text-white">{stats.total}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">All recorded work orders</p>
            </div>
          </div>

          {/* Open / Unassigned */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Open / Pending
              </span>
              <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <p className="text-2xl font-black text-sky-600 dark:text-sky-400">{stats.openCount}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Awaiting technician action</p>
            </div>
          </div>

          {/* In Progress */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                In Progress
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <RefreshCw className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400">{stats.inProgressCount}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Under active repair / parts</p>
            </div>
          </div>

          {/* Emergency / Urgent */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Emergencies
              </span>
              <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400">{stats.emergencyCount}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Requires immediate attention</p>
            </div>
          </div>

          {/* Resolved & Costs */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Completed
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.resolvedCount}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Total Spent: {formatCurrency(stats.totalCost)}</p>
            </div>
          </div>
        </div>

        {/* SEARCH & FILTERS BAR */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by title, unit, tenant, or fundi..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500 transition-all"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
            {/* Category Filter */}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-hidden focus:ring-2 focus:ring-sky-500"
            >
              <option value="ALL">All Categories</option>
              <option value="PLUMBING">Plumbing</option>
              <option value="ELECTRICAL">Electrical</option>
              <option value="CARPENTRY">Carpentry</option>
              <option value="APPLIANCE">Appliances</option>
              <option value="PAINTING">Painting</option>
              <option value="SECURITY">Security</option>
              <option value="GENERAL">General</option>
            </select>

            {/* Status Tabs */}
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'OPEN', label: `Open (${stats.openCount})` },
                { id: 'IN_PROGRESS', label: 'In Progress' },
                { id: 'EMERGENCY', label: `Urgent (${stats.emergencyCount})` },
                { id: 'RESOLVED', label: 'Resolved' },
              ] as { id: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}

            {/* View Mode Toggle: Table vs Kanban */}
            <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800 shrink-0 ml-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
                title="Table View"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'kanban'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
                title="Kanban Board View"
              >
                <Kanban className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* CONTENT VIEW: TABLE OR KANBAN */}
        {viewMode === 'table' ? (
          /* TABLE VIEW */
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">Issue / Title</th>
                    <th className="py-3.5 px-4">Unit & Tenant</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Priority</th>
                    <th className="py-3.5 px-4">Assigned Contractor</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-right">Cost</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredRequests.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-14 text-center text-slate-500 dark:text-slate-400">
                        <Wrench className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                        <p className="font-bold text-slate-700 dark:text-slate-300">No maintenance requests found</p>
                        <p className="text-[11px] mt-0.5 text-slate-400">
                          Tenants can submit issues via their portal, or you can record a new work order above.
                        </p>
                        <button
                          type="button"
                          onClick={handleSeedSamples}
                          className="mt-3 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs inline-flex items-center gap-1.5 shadow-sm"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          <span>Load Sample Requests</span>
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredRequests.map((req) => {
                      const isEmergency = req.priority === 'EMERGENCY';

                      return (
                        <tr
                          key={req.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors group"
                        >
                          {/* Issue Title & Description */}
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRequest(req);
                                setIsDetailsModalOpen(true);
                              }}
                              className="font-bold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-sky-400 transition-colors text-left block leading-tight cursor-pointer"
                            >
                              {req.title}
                            </button>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-xs mt-0.5">
                              {req.description}
                            </p>
                          </td>

                          {/* Unit & Tenant */}
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 dark:text-white">
                              Unit {req.unit_number}
                            </span>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              <span>{req.tenant_name}</span>
                              {req.tenant_phone && (
                                <>
                                  <span>•</span>
                                  <span>{formatDisplayPhone(req.tenant_phone)}</span>
                                </>
                              )}
                            </div>
                          </td>

                          {/* Category */}
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-medium">
                            {req.category.replace('_', ' ')}
                          </td>

                          {/* Priority */}
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                req.priority === 'EMERGENCY'
                                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800 animate-pulse'
                                  : req.priority === 'HIGH'
                                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                                  : req.priority === 'LOW'
                                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                  : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400 border border-sky-200 dark:border-sky-800'
                              }`}
                            >
                              {isEmergency && <AlertTriangle className="w-3 h-3 text-rose-500" />}
                              <span>{req.priority}</span>
                            </span>
                          </td>

                          {/* Assigned Contractor */}
                          <td className="py-3.5 px-4">
                            {req.assigned_to ? (
                              <div>
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {req.assigned_to}
                                </span>
                                {req.assigned_phone && (
                                  <p className="text-[10px] text-slate-400">{formatDisplayPhone(req.assigned_phone)}</p>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">Unassigned</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                req.status === 'RESOLVED'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                                  : req.status === 'IN_PROGRESS'
                                  ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-800'
                                  : req.status === 'WAITING_PARTS'
                                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
                              }`}
                            >
                              {req.status.replace('_', ' ')}
                            </span>
                          </td>

                          {/* Cost */}
                          <td className="py-3.5 px-4 text-right font-bold text-slate-800 dark:text-slate-200">
                            {req.actual_cost
                              ? formatCurrency(req.actual_cost)
                              : req.estimated_cost
                              ? `~${formatCurrency(req.estimated_cost)}`
                              : '—'}
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Direct WhatsApp to Contractor */}
                              {req.assigned_phone && (
                                <a
                                  href={`https://wa.me/${formatWhatsAppNumber(req.assigned_phone)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-500 hover:text-emerald-600 transition-colors"
                                  title="WhatsApp Contractor"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                </a>
                              )}

                              {/* View Details */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRequest(req);
                                  setIsDetailsModalOpen(true);
                                }}
                                className="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                              >
                                View
                              </button>

                              {/* Edit */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRequest(req);
                                  setIsEditModalOpen(true);
                                }}
                                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                                title="Edit Request"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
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
        ) : (
          /* KANBAN BOARD VIEW */
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
            {(
              [
                { id: 'OPEN', label: 'Reported / Open', color: 'border-rose-400 bg-rose-50/20' },
                { id: 'IN_PROGRESS', label: 'In Progress', color: 'border-sky-400 bg-sky-50/20' },
                { id: 'WAITING_PARTS', label: 'Waiting Parts', color: 'border-amber-400 bg-amber-50/20' },
                { id: 'RESOLVED', label: 'Completed', color: 'border-emerald-400 bg-emerald-50/20' },
              ] as { id: MaintenanceStatus; label: string; color: string }[]
            ).map((column) => {
              const columnRequests = filteredRequests.filter((r) => r.status === column.id);

              return (
                <div
                  key={column.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 min-h-[500px]"
                >
                  {/* Column Header */}
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      {column.label}
                    </span>
                    <span className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center">
                      {columnRequests.length}
                    </span>
                  </div>

                  {/* Cards */}
                  <div className="space-y-3">
                    {columnRequests.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 text-xs">
                        No requests in this stage
                      </div>
                    ) : (
                      columnRequests.map((req) => (
                        <div
                          key={req.id}
                          className="p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:border-sky-500 dark:hover:border-sky-500 transition-all shadow-2xs space-y-2 cursor-pointer"
                          onClick={() => {
                            setSelectedRequest(req);
                            setIsDetailsModalOpen(true);
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                              Unit {req.unit_number}
                            </span>
                            <span
                              className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md ${
                                req.priority === 'EMERGENCY'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                  : req.priority === 'HIGH'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
                              }`}
                            >
                              {req.priority}
                            </span>
                          </div>

                          <h4 className="font-bold text-slate-900 dark:text-white text-xs leading-snug line-clamp-2">
                            {req.title}
                          </h4>

                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {req.description}
                          </p>

                          <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[10px] text-slate-400">
                            <span>{req.assigned_to || 'Unassigned'}</span>
                            <span className="font-bold text-slate-700 dark:text-slate-300">
                              {req.actual_cost ? formatCurrency(req.actual_cost) : req.estimated_cost ? formatCurrency(req.estimated_cost) : ''}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 1. EDIT / CREATE MODAL */}
      <EditMaintenanceModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        request={selectedRequest}
        units={displayUnits}
        tenants={displayTenants}
        propertyId={activePropertyId || 'default'}
        onSave={handleSaveRequest}
      />

      {/* 2. DETAILS & WORK ORDER DISPATCH MODAL */}
      <MaintenanceDetailsModal
        isOpen={isDetailsModalOpen}
        onClose={() => setIsDetailsModalOpen(false)}
        request={selectedRequest}
        propertyName={activePropertyName || 'Apatma Property'}
        onStatusChange={handleStatusChange}
        onEdit={(req) => {
          setSelectedRequest(req);
          setIsEditModalOpen(true);
        }}
        onDelete={handleDeleteRequest}
      />
    </div>
  );
}

