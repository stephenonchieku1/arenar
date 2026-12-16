'use client';

import React from 'react';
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
  MessageSquare,
  Printer,
  Edit,
  Trash2,
  Check,
  RotateCw,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { MaintenanceRequest, MaintenanceStatus } from '../types/database';
import { formatCurrency, formatWhatsAppNumber, formatDisplayPhone } from '../lib/formatters';

interface MaintenanceDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: MaintenanceRequest | null;
  propertyName?: string;
  onStatusChange: (id: string, newStatus: MaintenanceStatus) => Promise<void>;
  onEdit: (request: MaintenanceRequest) => void;
  onDelete: (id: string) => void;
}

export const MaintenanceDetailsModal: React.FC<MaintenanceDetailsModalProps> = ({
  isOpen,
  onClose,
  request,
  propertyName = 'Apatma Property',
  onStatusChange,
  onEdit,
  onDelete,
}) => {
  if (!isOpen || !request) return null;

  const isEmergency = request.priority === 'EMERGENCY';
  const isHigh = request.priority === 'HIGH';

  // Dispatch work order details to contractor on WhatsApp
  const handleDispatchContractor = () => {
    if (!request.assigned_phone) return;
    const msg = `Hello ${request.assigned_to || 'Fundi'}, here is a work order from ${propertyName}:\n\n` +
      `*Issue:* ${request.title}\n` +
      `*Location:* Unit ${request.unit_number}\n` +
      `*Tenant:* ${request.tenant_name} (${request.tenant_phone})\n` +
      `*Priority:* ${request.priority}\n` +
      `*Scheduled:* ${request.scheduled_date || 'ASAP'}\n\n` +
      `*Description:* ${request.description}\n\n` +
      `Please confirm receipt and let us know your arrival time. Thank you!`;
    const cleanPhone = formatWhatsAppNumber(request.assigned_phone);
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handlePrintWorkOrder = () => {
    const prevTitle = document.title;
    document.title = `Work_Order_${request.unit_number}_${request.id}`;
    window.print();
    document.title = prevTitle;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl my-8 overflow-hidden flex flex-col max-h-[92vh]">
        {/* HEADER */}
        <div className="py-5 px-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-md ${
              isEmergency
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
            }`}>
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Unit {request.unit_number}
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                  request.priority === 'EMERGENCY'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
                    : request.priority === 'HIGH'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                    : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400 border border-sky-200 dark:border-sky-800'
                }`}>
                  {request.priority} Priority
                </span>
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white mt-1 leading-tight">
                {request.title}
              </h2>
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
        <div className="overflow-y-auto p-6 space-y-6 flex-1 text-xs">
          {/* QUICK STATUS BAR */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                Current Status
              </span>
              <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                request.status === 'RESOLVED'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                  : request.status === 'IN_PROGRESS'
                  ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-800'
                  : request.status === 'WAITING_PARTS'
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
              }`}>
                {request.status.replace('_', ' ')}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {request.status !== 'IN_PROGRESS' && request.status !== 'RESOLVED' && (
                <button
                  type="button"
                  onClick={() => onStatusChange(request.id, 'IN_PROGRESS')}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  Start Work
                </button>
              )}
              {request.status !== 'RESOLVED' && (
                <button
                  type="button"
                  onClick={() => onStatusChange(request.id, 'RESOLVED')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Mark Resolved</span>
                </button>
              )}
              {request.status !== 'WAITING_PARTS' && request.status !== 'RESOLVED' && (
                <button
                  type="button"
                  onClick={() => onStatusChange(request.id, 'WAITING_PARTS')}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 font-bold text-xs transition-colors cursor-pointer"
                >
                  Waiting Parts
                </button>
              )}
            </div>
          </div>

          {/* PROBLEM DESCRIPTION */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Issue Description
            </h4>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 leading-relaxed text-xs">
              {request.description}
            </div>
          </div>

          {/* TWO COLUMN DETAILS: TENANT & TECHNICIAN */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Reporting Tenant Card */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Reporting Tenant
                </span>
                <User className="w-4 h-4 text-slate-400" />
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-white text-sm">
                  {request.tenant_name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatDisplayPhone(request.tenant_phone) || 'No phone recorded'}
                </p>
              </div>
              {request.tenant_phone && (
                <div className="pt-1 flex items-center gap-2">
                  <a
                    href={`tel:${request.tenant_phone}`}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-center font-bold text-[11px] hover:opacity-90 transition-opacity"
                  >
                    Call Tenant
                  </a>
                  <a
                    href={`https://wa.me/${formatWhatsAppNumber(request.tenant_phone)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-600 transition-colors"
                    title="WhatsApp Tenant"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </a>
                </div>
              )}
            </div>

            {/* Assigned Contractor / Handyman */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Assigned Contractor
                </span>
                <Wrench className="w-4 h-4 text-slate-400" />
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-white text-sm">
                  {request.assigned_to || 'Unassigned'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {request.assigned_phone ? formatDisplayPhone(request.assigned_phone) : 'No contractor assigned'}
                </p>
              </div>
              {request.assigned_phone && (
                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDispatchContractor}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-center font-bold text-[11px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>WhatsApp Work Order</span>
                  </button>
                  <a
                    href={`tel:${request.assigned_phone}`}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                    title="Call Contractor"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* TIMELINE & FINANCIAL BREAKDOWN */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-white dark:bg-slate-800/30 border border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Reported
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                {new Date(request.reported_at).toLocaleDateString()}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Scheduled
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                {request.scheduled_date ? new Date(request.scheduled_date).toLocaleDateString() : 'Pending'}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Estimated Cost
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                {request.estimated_cost ? formatCurrency(request.estimated_cost) : '—'}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Actual Cost
              </span>
              <p className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {request.actual_cost ? formatCurrency(request.actual_cost) : '—'}
              </p>
            </div>
          </div>

          {/* RESOLUTION REMARKS */}
          {request.notes && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Resolution Remarks
              </h4>
              <p className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 italic">
                "{request.notes}"
              </p>
            </div>
          )}
        </div>

        {/* FOOTER ACTIONS */}
        <div className="py-4 px-6 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
          <button
            type="button"
            onClick={() => onDelete(request.id)}
            className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
            title="Delete Request"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintWorkOrder}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Work Order</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(request);
              }}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs hover:opacity-90 transition-opacity flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Edit className="w-3.5 h-3.5" />
              <span>Edit Request</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

