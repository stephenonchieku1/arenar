'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  FileSignature,
  Calendar,
  DollarSign,
  Building,
  User,
  Phone,
  Mail,
  Upload,
  CheckCircle2,
  FileText,
  Trash2,
  AlertCircle,
  Clock,
  Shield,
  HelpCircle,
} from 'lucide-react';
import { Tenant, Unit, TenantStatus } from '../types/database';
import { formatCurrency, formatUnitTypeFull } from '../lib/formatters';
import {
  saveLeaseDocument,
  getLeaseDocument,
  removeLeaseDocument,
  saveLeaseMeta,
  getLeaseMeta,
  formatFileSize,
  LegacyLeaseDocument as LeaseDocument,
} from '../lib/leaseDocumentService';

interface EditLeaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  units: Unit[];
  onSave: (payload: {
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
  }) => Promise<void>;
}

export const EditLeaseModal: React.FC<EditLeaseModalProps> = ({
  isOpen,
  onClose,
  tenant,
  units,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [unitId, setUnitId] = useState<string | null>(null);
  const [rentAmount, setRentAmount] = useState<number>(0);
  const [deposit, setDeposit] = useState<number>(0);
  const [moveInDate, setMoveInDate] = useState('');
  const [moveOutDate, setMoveOutDate] = useState<string>('');
  const [status, setStatus] = useState<TenantStatus>('ACTIVE');
  const [gracePeriodDays, setGracePeriodDays] = useState<number>(5);
  const [specialClauses, setSpecialClauses] = useState('');

  // Attached document state
  const [attachedDoc, setAttachedDoc] = useState<LeaseDocument | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initialize form when tenant changes or modal opens
  useEffect(() => {
    if (!isOpen) return;

    if (tenant) {
      setName(tenant.name || '');
      setPhone(tenant.phone || '');
      setWhatsappNumber(tenant.whatsapp_number || tenant.phone || '');
      setEmail(tenant.email || '');
      setUnitId(tenant.unit_id || null);
      setDeposit(tenant.deposit || 0);
      setMoveInDate(tenant.move_in_date || new Date().toISOString().substring(0, 10));
      setMoveOutDate(tenant.move_out_date || '');
      setStatus(tenant.status || 'ACTIVE');

      // Unit rent
      const assignedUnit = units.find((u) => u.id === tenant.unit_id);
      setRentAmount(assignedUnit ? assignedUnit.rent_amount : 0);

      // Metadata
      const meta = getLeaseMeta(tenant.id);
      if (meta) {
        setGracePeriodDays(meta.gracePeriodDays ?? 5);
        setSpecialClauses(meta.specialClauses || '');
      } else {
        setGracePeriodDays(5);
        setSpecialClauses('');
      }

      // Load attached document
      getLeaseDocument(tenant.id).then((doc) => {
        setAttachedDoc(doc);
      });
    } else {
      // New lease defaults
      setName('');
      setPhone('');
      setWhatsappNumber('');
      setEmail('');
      setUnitId(null);
      setRentAmount(0);
      setDeposit(0);
      setMoveInDate(new Date().toISOString().substring(0, 10));
      setMoveOutDate('');
      setStatus('ACTIVE');
      setGracePeriodDays(5);
      setSpecialClauses('');
      setAttachedDoc(null);
    }

    setErrorMsg(null);
  }, [isOpen, tenant, units]);

  // When unit selection changes, update default rent and deposit if creating new
  const handleUnitSelect = (newUnitId: string) => {
    setUnitId(newUnitId || null);
    const found = units.find((u) => u.id === newUnitId);
    if (found) {
      setRentAmount(found.rent_amount || 0);
      if (!tenant) {
        setDeposit(found.rent_amount || 0); // 1 month rent deposit by default
      }
    }
  };

  // Helper preset: Add months to move_in_date
  const applyPresetTerm = (months: number | 'open') => {
    if (months === 'open') {
      setMoveOutDate('');
      return;
    }

    const base = moveInDate ? new Date(moveInDate) : new Date();
    if (isNaN(base.getTime())) return;

    const end = new Date(base);
    end.setMonth(end.getMonth() + months);
    // End date is usually the day before the same day of month
    end.setDate(end.getDate() - 1);
    setMoveOutDate(end.toISOString().substring(0, 10));
  };

  // Document file selection handler
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check size limit (max 15MB)
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg('Selected file exceeds the 15MB limit. Please upload a smaller file.');
      return;
    }

    setUploadingDoc(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = reader.result as string;
        if (tenant?.id) {
          const saved = await saveLeaseDocument(tenant.id, {
            fileName: file.name,
            fileSize: file.size,
            fileType: file.type || 'application/octet-stream',
            dataUrl,
            status: 'SIGNED',
          });
          setAttachedDoc(saved);
        } else {
          // Stored locally in state until lease is created
          setAttachedDoc({
            id: `temp_${Date.now()}`,
            tenantId: 'temp',
            fileName: file.name,
            fileSize: file.size,
            fileType: file.type || 'application/octet-stream',
            dataUrl,
            uploadedAt: new Date().toISOString(),
            status: 'SIGNED',
          });
        }
      } catch (err) {
        console.error('File upload error:', err);
        setErrorMsg('Failed to read or store document.');
      } finally {
        setUploadingDoc(false);
      }
    };
    reader.onerror = () => {
      setErrorMsg('Failed to read uploaded file.');
      setUploadingDoc(false);
    };
    reader.readAsDataURL(file);
  };

  // Delete attached document
  const handleDeleteDoc = async () => {
    if (tenant?.id) {
      await removeLeaseDocument(tenant.id);
    }
    setAttachedDoc(null);
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Lessee / Tenant name is required.');
      return;
    }
    if (!phone.trim()) {
      setErrorMsg('Lessee contact phone number is required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg(null);

      await onSave({
        tenantId: tenant?.id,
        name: name.trim(),
        phone: phone.trim(),
        whatsapp_number: whatsappNumber.trim() || phone.trim(),
        email: email.trim(),
        unit_id: unitId,
        rent_amount: Number(rentAmount) || 0,
        deposit: Number(deposit) || 0,
        move_in_date: moveInDate,
        move_out_date: moveOutDate || null,
        status,
        gracePeriodDays: Number(gracePeriodDays) || 5,
        specialClauses: specialClauses.trim(),
      });

      // Save metadata
      if (tenant?.id) {
        saveLeaseMeta(tenant.id, {
          gracePeriodDays: Number(gracePeriodDays) || 5,
          specialClauses: specialClauses.trim(),
          signedDate: moveInDate,
        });

        // If there was a temp document attached during creation, persist it
        if (attachedDoc && attachedDoc.tenantId === 'temp') {
          await saveLeaseDocument(tenant.id, {
            fileName: attachedDoc.fileName,
            fileSize: attachedDoc.fileSize,
            fileType: attachedDoc.fileType,
            dataUrl: attachedDoc.dataUrl,
            status: 'SIGNED',
          });
        }
      }

      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update lease. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl my-8 overflow-hidden flex flex-col max-h-[92vh]">
        {/* MODAL HEADER */}
        <div className="py-5 px-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-md">
              <FileSignature className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {tenant ? `Edit Lease: ${tenant.name}` : 'New Lease Agreement'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure tenancy dates, financial terms, and signed contract documents.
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

        {/* MODAL BODY (SCROLLABLE) */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-6 flex-1">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* SECTION 1: LESSEE / TENANT CREDENTIALS */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-2">
              <User className="w-3.5 h-3.5" />
              <span>Lessee Details</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tenant Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Samuel Kamau"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Phone Number *
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 0712 345 678"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  WhatsApp Number (Optional)
                </label>
                <input
                  type="text"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="e.g. 254712345678"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. samuel@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: UNIT & FINANCIAL TERMS */}
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-2">
              <DollarSign className="w-3.5 h-3.5" />
              <span>Premises & Financial Clauses</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Assigned Unit
                </label>
                <select
                  value={unitId || ''}
                  onChange={(e) => handleUnitSelect(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                >
                  <option value="">-- No Unit (Unassigned) --</option>
                  {units.map((u) => {
                    const isCurrent = tenant?.unit_id === u.id;
                    return (
                      <option key={u.id} value={u.id}>
                        Unit {u.unit_number} ({formatUnitTypeFull(u.unit_type)} - {formatCurrency(u.rent_amount)}){isCurrent ? ' [Current]' : u.status === 'OCCUPIED' ? ' [Occupied]' : ' [Vacant]'}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Monthly Rent (Ksh) *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={rentAmount || ''}
                  onChange={(e) => setRentAmount(Number(e.target.value))}
                  placeholder="e.g. 15000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Security Deposit (Ksh)
                </label>
                <input
                  type="number"
                  min="0"
                  value={deposit || ''}
                  onChange={(e) => setDeposit(Number(e.target.value))}
                  placeholder="e.g. 15000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: LEASE TERM & DATES */}
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5" />
                <span>Lease Duration & Key Dates</span>
              </h3>

              {/* Term presets */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400 hidden sm:inline">Quick Presets:</span>
                <button
                  type="button"
                  onClick={() => applyPresetTerm(6)}
                  className="px-2 py-1 rounded-lg text-[10px] font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
                >
                  6 Months
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetTerm(12)}
                  className="px-2 py-1 rounded-lg text-[10px] font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
                >
                  1 Year
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetTerm('open')}
                  className="px-2 py-1 rounded-lg text-[10px] font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
                >
                  Month-to-Month
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Commencement Date (Move-in) *
                </label>
                <input
                  type="date"
                  required
                  value={moveInDate}
                  onChange={(e) => setMoveInDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Expiry / Termination Date
                </label>
                <input
                  type="date"
                  value={moveOutDate}
                  onChange={(e) => setMoveOutDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
                <p className="text-[10px] text-slate-400 mt-1">Leave empty for open-ended month-to-month lease.</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Lease Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TenantStatus)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                >
                  <option value="ACTIVE">ACTIVE (In Good Standing)</option>
                  <option value="INACTIVE">INACTIVE (Notice Given)</option>
                  <option value="ARCHIVED">ARCHIVED (Ended / Vacated)</option>
                </select>
              </div>
            </div>
          </div>

          {/* SECTION 4: ATTACH SIGNED LEASE DOCUMENT */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-2">
              <Upload className="w-3.5 h-3.5" />
              <span>Signed Lease Agreement File</span>
            </h3>

            {attachedDoc ? (
              <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {attachedDoc.fileName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatFileSize(attachedDoc.fileSize)} • Attached on {new Date(attachedDoc.uploadedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer transition-colors">
                    Replace
                    <input
                      type="file"
                      accept=".pdf,image/*,.docx"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleDeleteDoc}
                    className="p-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                    title="Remove Document"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-500 rounded-2xl p-5 text-center transition-colors">
                <input
                  type="file"
                  accept=".pdf,image/*,.docx"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center justify-center space-y-1.5 pointer-events-none">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
                    <Upload className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {uploadingDoc ? 'Uploading...' : 'Click or drag signed lease agreement to upload'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    PDF, JPG, PNG, or DOCX (Max 15MB)
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* SECTION 5: SPECIAL CLAUSES & NOTES */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Special Clauses & Notes
            </h3>
            <textarea
              rows={2}
              value={specialClauses}
              onChange={(e) => setSpecialClauses(e.target.value)}
              placeholder="e.g. Includes parking bay #3; Rent payable by 5th; Water deposit of Ksh 2,500 held..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500 resize-none"
            />
          </div>

          {/* SUBMIT ACTIONS */}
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
              <FileSignature className="w-4 h-4" />
              <span>{isSubmitting ? 'Saving Lease...' : tenant ? 'Save Lease Changes' : 'Create Lease'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

