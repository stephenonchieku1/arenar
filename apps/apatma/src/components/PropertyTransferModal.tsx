'use client';

import React, { useState, useEffect } from 'react';
import {
  ArrowRightLeft,
  AlertTriangle,
  Mail,
  X,
  Loader2,
  CheckCircle2,
  Building2,
  Users,
  ShieldAlert,
  FileText,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { Property, PropertyTransfer } from '../types/database';
import {
  initiatePropertyTransfer,
  fetchOutgoingPropertyTransfer,
  cancelPropertyTransfer,
} from '../lib/collaborationService';

interface PropertyTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  property: Property;
  currentUserId?: string;
  currentUserEmail?: string;
  currentOrgId?: string;
  unitsCount?: number;
  tenantsCount?: number;
  onUpdated?: () => void;
}

export function PropertyTransferModal({
  isOpen,
  onClose,
  property,
  currentUserId,
  currentUserEmail,
  currentOrgId,
  unitsCount = 0,
  tenantsCount = 0,
  onUpdated,
}: PropertyTransferModalProps) {
  const [recipientEmail, setRecipientEmail] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [revokeCollaborators, setRevokeCollaborators] = useState(true);
  const [confirmed, setConfirmed] = useState(false);

  const [loading, setLoading] = useState(false);
  const [activeTransfer, setActiveTransfer] = useState<PropertyTransfer | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const checkExistingTransfer = async () => {
    try {
      const out = await fetchOutgoingPropertyTransfer(property.id);
      setActiveTransfer(out);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      checkExistingTransfer();
      setRecipientEmail('');
      setTransferNotes('');
      setRevokeCollaborators(true);
      setConfirmed(false);
      setError(null);
      setSuccessMsg(null);
    }
  }, [isOpen, property.id]);

  if (!isOpen) return null;

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail.trim() || !confirmed) return;

    if (recipientEmail.trim().toLowerCase() === currentUserEmail?.trim().toLowerCase()) {
      setError('You cannot transfer a property to your own email address.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      await initiatePropertyTransfer({
        propertyId: property.id,
        senderUserId: currentUserId || 'system',
        senderEmail: currentUserEmail || '',
        fromOrganizationId: currentOrgId || property.organization_id,
        recipientEmail: recipientEmail.trim(),
        transferNotes: transferNotes.trim() || undefined,
        revokeCollaborators,
      });

      setSuccessMsg(`Transfer invitation sent to ${recipientEmail.trim()}. The new manager can now review and accept.`);
      await checkExistingTransfer();
      onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to initiate transfer.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelTransfer = async () => {
    if (!activeTransfer) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelPropertyTransfer(activeTransfer.id, property.id, currentUserId);
      setActiveTransfer(null);
      setSuccessMsg('Transfer invitation has been cancelled. You retain full control of this property.');
      onUpdated?.();
    } catch (err: any) {
      setError('Failed to cancel transfer.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl max-w-lg w-full shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Transfer Property Management
              </h3>
              <p className="text-xs text-slate-500 font-medium truncate">
                {property.name} · Handover Protocol
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* ACTIVE OUTGOING TRANSFER BANNER */}
          {activeTransfer && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <span className="font-bold text-amber-900 block">
                    Transfer Pending Acceptance
                  </span>
                  <p className="text-amber-800 mt-0.5 leading-relaxed">
                    You have invited <strong>{activeTransfer.recipient_email}</strong> to take over management of this property. You maintain full access until they review and accept.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-amber-200/60">
                <span className="text-[11px] text-amber-700">Expires in 7 days</span>
                <button
                  type="button"
                  onClick={handleCancelTransfer}
                  disabled={cancelling}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95 disabled:opacity-50"
                >
                  {cancelling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                  <span>Cancel Transfer</span>
                </button>
              </div>
            </div>
          )}

          {/* Property Summary Pill */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-800 flex items-center justify-center font-bold">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 block">{property.name}</span>
                <span className="text-[11px] text-slate-500">{property.address || 'Standard Property'}</span>
              </div>
            </div>
            <div className="text-right text-xs">
              <span className="font-bold text-slate-900 block">{unitsCount} Units</span>
              <span className="text-[11px] text-slate-500">{tenantsCount} Active Tenants</span>
            </div>
          </div>

          {!activeTransfer && (
            <form onSubmit={handleInitiate} className="space-y-4">
              {/* Important Handover Notice */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <ShieldAlert className="w-4 h-4 text-slate-700" />
                  <span>How Transfer Works:</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600">
                  <li>Historical records (invoices, receipts, leases, meter readings) remain completely preserved.</li>
                  <li>The recipient receives an invitation and must accept before management switches.</li>
                  <li>You can cancel the transfer anytime before they accept.</li>
                </ul>
              </div>

              {/* Recipient Email Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  New Manager's Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="manager@company.com"
                    required
                    className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-400/20"
                  />
                </div>
              </div>

              {/* Transfer Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Handover Notes / Instructions <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="e.g. Handing over management for FY 2026/2027. All prior arrears verified."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-400/20 resize-none"
                />
              </div>

              {/* Revoke Old Collaborators Checkbox */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={revokeCollaborators}
                    onChange={(e) => setRevokeCollaborators(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Revoke existing collaborators upon transfer
                    </span>
                    <span className="text-[11px] text-slate-500 block leading-relaxed">
                      Recommended: Prevents your caretakers or staff from retaining access under the new manager.
                    </span>
                  </div>
                </label>
              </div>

              {/* Safety Confirmation Checkbox */}
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 space-y-1">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      I understand that accepting this transfer will hand over management
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Management permissions will move to the new organization once accepted.
                    </span>
                  </div>
                </label>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !recipientEmail.trim() || !confirmed}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRightLeft className="w-3.5 h-3.5" />}
                  <span>Initiate Transfer</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Modal Footer for when transfer is already active */}
        {activeTransfer && (
          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-black transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
