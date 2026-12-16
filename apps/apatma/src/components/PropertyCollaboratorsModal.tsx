'use client';

import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  Eye,
  Trash2,
  X,
  Loader2,
  Mail,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { Property, PropertyMember } from '../types/database';
import {
  fetchPropertyCollaborators,
  addPropertyCollaborator,
  removePropertyCollaborator,
} from '../lib/collaborationService';

interface PropertyCollaboratorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  property: Property;
  currentUserId?: string;
  currentUserEmail?: string;
  onUpdated?: () => void;
}

export function PropertyCollaboratorsModal({
  isOpen,
  onClose,
  property,
  currentUserId,
  currentUserEmail,
  onUpdated,
}: PropertyCollaboratorsModalProps) {
  const [collaborators, setCollaborators] = useState<PropertyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);

  // Form State
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'ADMIN' | 'VIEWER'>('VIEWER');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchPropertyCollaborators(property.id);
      setCollaborators(list);
    } catch (err: any) {
      console.error(err);
      setError('Failed to load collaborators.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
      setInviteEmail('');
      setInviteRole('VIEWER');
      setError(null);
      setSuccessMsg(null);
    }
  }, [isOpen, property.id]);

  if (!isOpen) return null;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;

    if (inviteEmail.trim().toLowerCase() === currentUserEmail?.trim().toLowerCase()) {
      setError('You are already the manager/owner of this property.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      await addPropertyCollaborator({
        propertyId: property.id,
        userEmail: inviteEmail.trim().toLowerCase(),
        role: inviteRole,
        invitedBy: currentUserId,
      });

      setSuccessMsg(`Invited ${inviteEmail.trim()} as ${inviteRole}.`);
      setInviteEmail('');
      await loadData();
      onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to add collaborator.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (email: string) => {
    setRemovingEmail(email);
    setError(null);
    try {
      await removePropertyCollaborator(property.id, email, currentUserId);
      await loadData();
      onUpdated?.();
    } catch (err: any) {
      setError('Failed to remove collaborator.');
    } finally {
      setRemovingEmail(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl max-w-lg w-full shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Property Collaborators
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                {property.name} · Role & Access Control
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

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Notifications */}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Invite Form */}
          <form onSubmit={handleInvite} className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <UserPlus className="w-4 h-4 text-slate-700" />
              <span>Invite New Collaborator</span>
            </div>

            <div className="space-y-2">
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="collaborator@company.com"
                  required
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-400/20"
                />
              </div>

              {/* Role Selection */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setInviteRole('VIEWER')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                    inviteRole === 'VIEWER'
                      ? 'bg-white border-slate-900 shadow-xs'
                      : 'bg-white/60 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className={`p-1.5 rounded-lg ${inviteRole === 'VIEWER' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    <Eye className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Viewer</span>
                    <span className="text-[10px] text-slate-500 leading-tight block">Read-only view of tenants & billing</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setInviteRole('ADMIN')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                    inviteRole === 'ADMIN'
                      ? 'bg-white border-slate-900 shadow-xs'
                      : 'bg-white/60 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className={`p-1.5 rounded-lg ${inviteRole === 'ADMIN' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    <Shield className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Admin</span>
                    <span className="text-[10px] text-slate-500 leading-tight block">Manage tenants, invoices, & payments</span>
                  </div>
                </button>
              </div>
            </div>

            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                disabled={saving || !inviteEmail.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                <span>Send Access</span>
              </button>
            </div>
          </form>

          {/* Collaborators List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 px-0.5">
              <span>Active Collaborators ({collaborators.length + 1})</span>
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Permission</span>
            </div>

            {/* Owner Row */}
            <div className="bg-white border border-slate-200/90 rounded-xl p-3 flex items-center justify-between shadow-2xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center font-bold text-xs shrink-0">
                  ★
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {currentUserEmail || 'Managing Organization'}
                    </span>
                    <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.2 rounded-md">
                      Owner
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500">Full control & transfer authority</span>
                </div>
              </div>
              <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-lg">
                OWNER
              </span>
            </div>

            {loading ? (
              <div className="py-6 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                <span>Loading collaborators...</span>
              </div>
            ) : collaborators.length === 0 ? (
              <div className="py-6 text-center border border-dashed border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500 font-medium">No other collaborators yet.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Invite your accountant, caretaker, or co-manager above.
                </p>
              </div>
            ) : (
              collaborators.map((c) => (
                <div
                  key={c.id || c.user_email}
                  className="bg-white border border-slate-200/90 rounded-xl p-3 flex items-center justify-between shadow-2xs hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0">
                      {c.role === 'ADMIN' ? <Shield className="w-4 h-4 text-slate-800" /> : <Eye className="w-4 h-4 text-slate-600" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {c.user_email}
                        </span>
                        {c.status === 'INVITED' && (
                          <span className="text-[10px] bg-slate-100 text-slate-500 font-semibold px-1.5 py-0.2 rounded-md flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" /> Invited
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 block truncate">
                        {c.role === 'ADMIN' ? 'Can manage units, invoices, and payments' : 'Can view billing & reports only'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg uppercase ${
                      c.role === 'ADMIN'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}>
                      {c.role}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemove(c.user_email)}
                      disabled={removingEmail === c.user_email}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Revoke collaborator access"
                    >
                      {removingEmail === c.user_email ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 shadow-2xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
