'use client';

import React, { useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  Check,
  X,
  ShieldCheck,
  Calendar,
  Users,
} from 'lucide-react';
import { PropertyTransfer } from '../types/database';
import { acceptPropertyTransfer, rejectPropertyTransfer } from '../lib/collaborationService';

interface IncomingTransfersBannerProps {
  transfers: PropertyTransfer[];
  currentUserId?: string;
  currentUserEmail?: string;
  onProcessed?: () => void;
}

export function IncomingTransfersBanner({
  transfers,
  currentUserId,
  currentUserEmail,
  onProcessed,
}: IncomingTransfersBannerProps) {
  const [selectedTransfer, setSelectedTransfer] = useState<PropertyTransfer | null>(null);
  const [processing, setProcessing] = useState(false);
  const [actionType, setActionType] = useState<'accept' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!transfers || transfers.length === 0) return null;

  const handleAction = async (transfer: PropertyTransfer, accept: boolean) => {
    setProcessing(true);
    setActionType(accept ? 'accept' : 'reject');
    setError(null);

    try {
      if (accept) {
        await acceptPropertyTransfer({
          transfer,
          recipientUserId: currentUserId || 'system',
          recipientEmail: currentUserEmail || '',
        });
      } else {
        await rejectPropertyTransfer({
          transferId: transfer.id,
          propertyId: transfer.property_id,
          recipientUserId: currentUserId || 'system',
          recipientEmail: currentUserEmail || '',
        });
      }
      setSelectedTransfer(null);
      onProcessed?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to process transfer request.');
    } finally {
      setProcessing(false);
      setActionType(null);
    }
  };

  return (
    <div className="space-y-3">
      {transfers.map((t) => (
        <div
          key={t.id}
          className="bg-white border-2 border-slate-900 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fade-in"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md">
                  Incoming Handover
                </span>
                <span className="text-xs text-slate-400">
                  from {t.initiated_by_email || 'Previous Manager'}
                </span>
              </div>
              <h4 className="text-base font-black text-slate-900 truncate mt-0.5">
                {t.property?.name || 'Property Management Transfer'}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {t.transfer_notes || 'You have been invited to take over management of this property and all its rental records.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-end">
            <button
              type="button"
              onClick={() => handleAction(t, false)}
              disabled={processing}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => setSelectedTransfer(t)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Review & Accept</span>
            </button>
          </div>
        </div>
      ))}

      {/* Review Modal */}
      {selectedTransfer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in">
          <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl relative overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Review Handover</h3>
                  <p className="text-[11px] text-slate-500">Incoming Property Transfer</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTransfer(null)}
                className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Property Name:</span>
                  <span className="font-bold text-slate-900">{selectedTransfer.property?.name || 'Property'}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Address:</span>
                  <span className="font-medium text-slate-700">{selectedTransfer.property?.address || 'Standard'}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Initiated By:</span>
                  <span className="font-mono text-slate-700 text-[11px]">{selectedTransfer.initiated_by_email || 'Former Manager'}</span>
                </div>
                {selectedTransfer.transfer_notes && (
                  <div className="pt-2 border-t border-slate-200 text-xs">
                    <span className="text-slate-500 block mb-0.5">Notes:</span>
                    <p className="text-slate-800 italic bg-white p-2 rounded-lg border border-slate-200/60">
                      "{selectedTransfer.transfer_notes}"
                    </p>
                  </div>
                )}
              </div>

              <div className="text-[11px] text-slate-500 leading-relaxed bg-slate-50/60 p-3 rounded-xl border border-slate-100">
                Accepting this handover will transfer the managing organization of this property to your portfolio. Historical billing, rent records, and units will be immediately accessible to you.
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedTransfer(null)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleAction(selectedTransfer, true)}
                disabled={processing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                {processing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Accept Handover</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
