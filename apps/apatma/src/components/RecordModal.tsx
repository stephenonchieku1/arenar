'use client';

import React, { useState, useEffect, useId } from 'react';
import {
  X,
  Save,
  Loader2,
  AlertCircle,
  MapPin,
  Briefcase,
  Landmark,
  Shield,
  Home,
  Check,
  CreditCard,
} from 'lucide-react';
import { DynamicButton } from './DynamicButton';
import { Tenant, Unit, TenantStatus } from '../types/database';
import { formatUnitTypeFull } from '../lib/formatters';
import { sortFloorsAscending, resolveUnitFloor } from '../lib/floorService';
import {
  getAppSettingsSync,
  getEffectiveUtilities,
  getEffectiveSecurityDeposits,
  calculateMoveInDeposits,
  SecurityDepositConfig,
} from '../lib/settingsService';

export interface InitialMoveInPaymentData {
  mode: 'DEPOSIT_AND_RENT' | 'DEPOSIT_ONLY';
  depositAmount: number;
  rentAmount: number;
  totalPaid: number;
  paymentMethod: string;
  reference: string;
  paymentDate: string;
  depositBreakdownText?: string;
}

export type TenantSavePayload = Partial<Tenant> & {
  initialPayment?: InitialMoveInPaymentData;
};

interface RecordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: TenantSavePayload) => Promise<void>;
  initialData?: Tenant | null;
  units: Unit[];
  tenants?: Tenant[];
}

export const RecordModal: React.FC<RecordModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  units,
  tenants = [],
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [unitId, setUnitId] = useState<string>('');
  const [deposit, setDeposit] = useState<number>(0);
  const [status, setStatus] = useState<TenantStatus>('ACTIVE');
  const [moveInDate, setMoveInDate] = useState('');
  const [moveOutDate, setMoveOutDate] = useState('');
  const [showFullBreakdown, setShowFullBreakdown] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initial Move-In Payment State
  const [initialPaymentMode, setInitialPaymentMode] = useState<'DEPOSIT_AND_RENT' | 'DEPOSIT_ONLY' | 'NONE'>('DEPOSIT_AND_RENT');
  const [paidDepositAmt, setPaidDepositAmt] = useState<number | string>('');
  const [paidRentAmt, setPaidRentAmt] = useState<number | string>('');
  const [initialPayMethod, setInitialPayMethod] = useState<'MPESA' | 'BANK' | 'CASH'>('MPESA');
  const [initialPayRef, setInitialPayRef] = useState<string>('');
  const [initialPayDate, setInitialPayDate] = useState<string>('');

  const titleId = useId();

  const appSettings = getAppSettingsSync();
  const effectiveDeposits = getEffectiveSecurityDeposits(appSettings);

  const handleUnitSelect = (newUId: string) => {
    setUnitId(newUId);
    if (!initialData && newUId) {
      const u = units.find((item) => item.id === newUId);
      if (u) {
        const uRent = Number(u.rent_amount) || 0;
        const depBreakdown = calculateMoveInDeposits(effectiveDeposits, uRent, u.unit_type, appSettings);
        setDeposit(depBreakdown.totalDeposit);
        setPaidDepositAmt(depBreakdown.totalDeposit);
        setPaidRentAmt(uRent);
      }
    }
  };

  useEffect(() => {
    if (initialData) {
      setName(initialData.name || '');
      setPhone(initialData.phone || '');
      const rawWa = (initialData.whatsapp_number || '').trim();
      const isInvalidWa =
        !rawWa ||
        rawWa.includes('/') ||
        /^\d{2}[-/]\d{2}[-/]\d{4}$/.test(rawWa) ||
        rawWa === '08/01/2026';
      setWhatsappNumber(isInvalidWa ? (initialData.phone || '') : rawWa);
      setEmail(initialData.email || '');
      setUnitId(initialData.unit_id || '');
      setDeposit(Number(initialData.deposit) || 0);
      setStatus(initialData.status || 'ACTIVE');
      setMoveInDate(initialData.move_in_date ? initialData.move_in_date.substring(0, 10) : '');
      setMoveOutDate(initialData.move_out_date ? initialData.move_out_date.substring(0, 10) : '');
    } else {
      setName('');
      setPhone('');
      setWhatsappNumber('');
      setEmail('');
      setUnitId('');
      setDeposit(0);
      setStatus('ACTIVE');
      const todayStr = new Date().toISOString().substring(0, 10);
      setMoveInDate(todayStr);
      setMoveOutDate('');
      setInitialPaymentMode('DEPOSIT_AND_RENT');
      setInitialPayMethod('MPESA');
      setInitialPayRef('');
      setInitialPayDate(todayStr);
    }
    setErrorMsg(null);
  }, [initialData, isOpen]);

  // Keyboard shortcut: Escape to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Scope units strictly to active property
  const scopedUnits = React.useMemo(() => {
    let targetPropId: string | null = null;

    if (initialData?.unit_id) {
      const assigned = units.find((u) => u.id === initialData.unit_id);
      if (assigned?.property_id) targetPropId = assigned.property_id;
    }

    if (!targetPropId && unitId) {
      const selUnit = units.find((u) => u.id === unitId);
      if (selUnit?.property_id) targetPropId = selUnit.property_id;
    }

    if (!targetPropId && typeof window !== 'undefined') {
      const activeProp = localStorage.getItem('apatma_active_property_id');
      if (activeProp && activeProp !== 'ALL') {
        targetPropId = activeProp;
      }
    }

    if (!targetPropId || targetPropId === 'ALL') {
      return units;
    }

    const filtered = units.filter((u) => u.property_id === targetPropId || !u.property_id);
    return filtered.length > 0 ? filtered : units;
  }, [units, initialData, unitId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Tenant name is required.');
      return;
    }
    if (!phone.trim()) {
      setErrorMsg('Phone number is required.');
      return;
    }

    if (unitId) {
      const existingOccupant = tenants.find(
        (t) =>
          t.unit_id === unitId &&
          (!t.move_out_date || t.status === 'ACTIVE') &&
          t.id !== initialData?.id
      );

      if (existingOccupant) {
        const selectedUnit = units.find((u) => u.id === unitId);
        const unitNum = selectedUnit ? `Unit ${selectedUnit.unit_number}` : 'Selected unit';
        setErrorMsg(`${unitNum} is currently occupied. Please select a vacant unit.`);
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const cleanWa = whatsappNumber.trim();
      const isInvalidWa =
        !cleanWa ||
        cleanWa.includes('/') ||
        /^\d{2}[-/]\d{2}[-/]\d{4}$/.test(cleanWa) ||
        cleanWa === '08/01/2026';

      let initialPayment: InitialMoveInPaymentData | undefined = undefined;
      if (!initialData && initialPaymentMode !== 'NONE') {
        const depAmt = Math.max(0, Number(paidDepositAmt) || 0);
        const rntAmt = initialPaymentMode === 'DEPOSIT_AND_RENT' ? Math.max(0, Number(paidRentAmt) || 0) : 0;
        const total = depAmt + rntAmt;

        if (total > 0) {
          const breakdownParts: string[] = [];
          depositSummary.breakdown.forEach((b) => {
            if (b.amount > 0) breakdownParts.push(`${b.name}: KES ${b.amount.toLocaleString()}`);
          });
          initialPayment = {
            mode: initialPaymentMode,
            depositAmount: depAmt,
            rentAmount: rntAmt,
            totalPaid: total,
            paymentMethod: initialPayMethod,
            reference: initialPayRef.trim() || `ONB-${Date.now().toString(36).toUpperCase()}`,
            paymentDate: initialPayDate || moveInDate || new Date().toISOString().substring(0, 10),
            depositBreakdownText: breakdownParts.join(', ') || undefined,
          };
        }
      }

      await onSave({
        name: name.trim(),
        phone: phone.trim(),
        whatsapp_number: isInvalidWa ? phone.trim() : cleanWa,
        email: email.trim() || null,
        unit_id: unitId ? unitId : null,
        deposit: Number(deposit) || 0,
        status,
        move_in_date: moveInDate || null,
        move_out_date: moveOutDate || null,
        initialPayment,
      });
      onClose();
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setErrorMsg(errObj.message || 'Failed to save record. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Helper calculations for selected unit & profile stats
  const selectedUnit = units.find((u) => u.id === unitId);
  const depositSummary = calculateMoveInDeposits(
    effectiveDeposits,
    Number(selectedUnit?.rent_amount) || 0,
    selectedUnit?.unit_type,
    appSettings
  );
  const effectiveUtils = getEffectiveUtilities(appSettings);
  const garbageAmt = selectedUnit
    ? Number(selectedUnit.garbage_amount ?? appSettings.defaultGarbageFee ?? 300)
    : Number(appSettings.defaultGarbageFee ?? 300);
  const otherFixedSum = effectiveUtils
    .filter((u) => u.type === 'fixed' && u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
    .reduce((sum, u) => sum + u.rate, 0);
  const totalPotential = (Number(selectedUnit?.rent_amount) || 0) + garbageAmt + otherFixedSum;
  const unitFloor = selectedUnit ? resolveUnitFloor(selectedUnit) : null;

  // Conflict warning
  const isOccupiedByAnother = Boolean(
    selectedUnit &&
      (tenants.some(
        (t) => t.unit_id === selectedUnit.id && (!t.move_out_date || t.status === 'ACTIVE') && t.id !== initialData?.id
      ) ||
        (selectedUnit.status === 'OCCUPIED' && selectedUnit.id !== initialData?.unit_id))
  );

  // Avatar Initials
  const getInitials = (text: string) => {
    const parts = text.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'JS';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="w-full max-w-6xl rounded-3xl shadow-2xl border border-slate-200/60 dark:border-slate-800 bg-[#f8fafc] dark:bg-[#0b1329] overflow-hidden flex flex-col max-h-[94vh] my-auto">
        {/* Top Dark Navy Header Band */}
        <div className="bg-[#172b4d] dark:bg-[#0f172a] text-white px-6 sm:px-8 py-4 sm:py-5 border-b border-slate-800/40 flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/30">
                Tenant Portal
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs text-slate-400 font-medium">Record Management</span>
            </div>
            <h2 id={titleId} className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              {initialData ? 'Edit Tenant Information' : 'Register New Tenant'}
            </h2>
            <p className="text-xs text-slate-300/80 mt-0.5">
              Customize tenant credentials, unit allocation, and lease terms
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Container */}
        <div className="p-4 sm:p-6 md:p-8 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: The "My account" / Edit Form Card */}
            <div className="md:col-span-7 lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              {/* Card Header with "My account" */}
              <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">My account</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {initialData
                    ? 'Update tenant information and unit assignment'
                    : 'Register new tenant record in database'}
                </p>
              </div>

              {/* Form Body */}
              <form id="tenant-record-form" onSubmit={handleSubmit} className="p-6 space-y-6">
                {errorMsg && (
                  <div className="p-3.5 text-xs rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/30 font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* SECTION 1: USER INFORMATION */}
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-4 pb-1 border-b border-slate-100 dark:border-slate-800">
                    User Information
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Full Name */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. GRACE MUENI"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold uppercase tracking-wide text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 shadow-xs transition-all"
                      />
                    </div>

                    {/* Email Address */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="tenant@example.com"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 shadow-xs transition-all"
                      />
                    </div>

                    {/* Phone Number */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        Phone Number (Phone & WhatsApp) *
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (!whatsappNumber || whatsappNumber === phone) {
                            setWhatsappNumber(e.target.value);
                          }
                        }}
                        placeholder="0726 838 659"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 shadow-xs transition-all"
                      />
                    </div>

                    {/* WhatsApp Number */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        WhatsApp Number <span className="text-slate-400 lowercase font-normal">(Optional)</span>
                      </label>
                      <input
                        type="tel"
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        placeholder="Same as phone or custom"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 shadow-xs transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 2: CONTACT INFORMATION */}
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-4 pb-1 border-b border-slate-100 dark:border-slate-800">
                    Contact Information
                  </h4>

                  <div className="space-y-4">
                    {/* Address / Assigned Unit */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                          Address / Assigned Unit *
                        </label>
                        {scopedUnits.length > 0 && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                            {scopedUnits.filter((u) => u.status === 'VACANT').length} Vacant Units Available
                          </span>
                        )}
                      </div>

                      <select
                        value={unitId}
                        onChange={(e) => handleUnitSelect(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 shadow-xs transition-all cursor-pointer"
                      >
                        <option value="">No unit assigned (Unallocated)</option>
                        {(() => {
                          const grouped: Record<string, Unit[]> = {};
                          scopedUnits.forEach((u) => {
                            const floor = resolveUnitFloor(u);
                            if (!grouped[floor]) grouped[floor] = [];
                            grouped[floor].push(u);
                          });

                          return sortFloorsAscending(Object.keys(grouped)).map((floorName) => (
                            <optgroup key={floorName} label={floorName}>
                              {[...grouped[floorName]]
                                .sort((a, b) => {
                                  const aOccupant = tenants.find(
                                    (t) =>
                                      t.unit_id === a.id &&
                                      (!t.move_out_date || t.status === 'ACTIVE') &&
                                      t.id !== initialData?.id
                                  );
                                  const bOccupant = tenants.find(
                                    (t) =>
                                      t.unit_id === b.id &&
                                      (!t.move_out_date || t.status === 'ACTIVE') &&
                                      t.id !== initialData?.id
                                  );
                                  const aVacant = !aOccupant && a.status === 'VACANT';
                                  const bVacant = !bOccupant && b.status === 'VACANT';
                                  if (aVacant && !bVacant) return -1;
                                  if (!aVacant && bVacant) return 1;
                                  return a.unit_number.localeCompare(b.unit_number);
                                })
                                .map((u) => {
                                  const occupant = tenants.find(
                                    (t) =>
                                      t.unit_id === u.id &&
                                      (!t.move_out_date || t.status === 'ACTIVE') &&
                                      t.id !== initialData?.id
                                  );
                                  const occupied =
                                    Boolean(occupant) || (u.status === 'OCCUPIED' && u.id !== initialData?.unit_id);

                                  return (
                                    <option key={u.id} value={u.id} disabled={occupied}>
                                      Unit {u.unit_number} — {formatUnitTypeFull(u.unit_type)} — KES{' '}
                                      {Number(u.rent_amount).toLocaleString()}/mo {occupied ? '⛔ OCCUPIED' : '✅ VACANT'}
                                    </option>
                                  );
                                })}
                            </optgroup>
                          ));
                        })()}
                      </select>

                      {isOccupiedByAnother && selectedUnit && (
                        <div className="mt-2 p-3 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                          <span>Unit {selectedUnit.unit_number} is currently occupied. Please select a vacant unit.</span>
                        </div>
                      )}
                    </div>

                    {/* Deposit & Dates Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* Security Deposit */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                            Security Deposit
                          </label>
                          {depositSummary.totalDeposit > 0 && deposit !== depositSummary.totalDeposit && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeposit(depositSummary.totalDeposit);
                                setPaidDepositAmt(depositSummary.totalDeposit);
                              }}
                              className="text-[10px] text-sky-600 dark:text-sky-400 font-bold hover:underline cursor-pointer"
                              title="Reset to property defaults"
                            >
                              Default: KES {depositSummary.totalDeposit.toLocaleString()}
                            </button>
                          )}
                        </div>
                        <input
                          type="number"
                          min="0"
                          step="500"
                          value={deposit === 0 ? '' : deposit}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
                            setDeposit(val);
                            setPaidDepositAmt(val);
                          }}
                          placeholder="0"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 shadow-xs transition-all"
                        />
                        {depositSummary.breakdown.length > 0 && selectedUnit && (
                          <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-slate-400">
                            {depositSummary.breakdown.map((b) => (
                              <span key={b.id} className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                {b.name}: KES {b.amount.toLocaleString()}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Move-in Date */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                          Move-in Date
                        </label>
                        <input
                          type="date"
                          value={moveInDate}
                          onChange={(e) => {
                            setMoveInDate(e.target.value);
                            if (!initialPayDate) setInitialPayDate(e.target.value);
                          }}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 shadow-xs transition-all"
                        />
                      </div>

                      {/* Move-out Date */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                          Move-out Date <span className="text-slate-400 font-normal lowercase">(Optional)</span>
                        </label>
                        <input
                          type="date"
                          value={moveOutDate}
                          onChange={(e) => setMoveOutDate(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 shadow-xs transition-all"
                        />
                      </div>
                    </div>

                    {/* Lease Status */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-2 uppercase tracking-wider">
                        Lease Status
                      </label>
                      <div className="grid grid-cols-3 gap-2.5">
                        {(['ACTIVE', 'INACTIVE', 'ARCHIVED'] as TenantStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setStatus(st)}
                            className={`py-2 px-3 text-xs font-bold uppercase tracking-wider rounded-lg border transition-all cursor-pointer ${
                              status === st
                                ? 'border-sky-500 bg-sky-500 text-white shadow-sm'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* INITIAL MOVE-IN PAYMENT (NEW TENANTS ONBOARDING ONLY) */}
                    {!initialData && (
                      <div className="pt-2">
                        <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-50/60 dark:bg-sky-950/25 space-y-4 shadow-2xs">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                                <Shield className="w-3.5 h-3.5" />
                              </div>
                              <div>
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                                  Initial Move-In Payment
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Separates Security Deposit from Rent so Month 2 rent is not wiped out
                                </p>
                              </div>
                            </div>

                            {/* Total Lump Sum Badge */}
                            {initialPaymentMode !== 'NONE' && (
                              <div className="text-xs font-black text-slate-900 dark:text-white bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-2xs self-start sm:self-auto">
                                <span className="text-[10px] text-slate-400 uppercase font-semibold mr-1.5">Total Paid:</span>
                                <span>
                                  KES{' '}
                                  {(
                                    (Number(paidDepositAmt) || 0) +
                                    (initialPaymentMode === 'DEPOSIT_AND_RENT' ? Number(paidRentAmt) || 0 : 0)
                                  ).toLocaleString()}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Payment Mode Selector */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => setInitialPaymentMode('DEPOSIT_AND_RENT')}
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                initialPaymentMode === 'DEPOSIT_AND_RENT'
                                  ? 'border-sky-500 bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 ring-2 ring-sky-500/20 shadow-xs'
                                  : 'border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                              }`}
                            >
                              <div className="text-xs font-bold flex items-center gap-1.5">
                                <span className={`w-2 h-2 rounded-full ${initialPaymentMode === 'DEPOSIT_AND_RENT' ? 'bg-sky-500' : 'bg-slate-300'}`} />
                                <span>Deposit + Month 1 Rent</span>
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                                Lump sum split into held deposit & 1st month rent
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => setInitialPaymentMode('DEPOSIT_ONLY')}
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                initialPaymentMode === 'DEPOSIT_ONLY'
                                  ? 'border-sky-500 bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 ring-2 ring-sky-500/20 shadow-xs'
                                  : 'border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                              }`}
                            >
                              <div className="text-xs font-bold flex items-center gap-1.5">
                                <span className={`w-2 h-2 rounded-full ${initialPaymentMode === 'DEPOSIT_ONLY' ? 'bg-sky-500' : 'bg-slate-300'}`} />
                                <span>Deposit Only</span>
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                                Holding / reservation deposit. Rent billed on move-in.
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => setInitialPaymentMode('NONE')}
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                initialPaymentMode === 'NONE'
                                  ? 'border-sky-500 bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 ring-2 ring-sky-500/20 shadow-xs'
                                  : 'border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                              }`}
                            >
                              <div className="text-xs font-bold flex items-center gap-1.5">
                                <span className={`w-2 h-2 rounded-full ${initialPaymentMode === 'NONE' ? 'bg-sky-500' : 'bg-slate-300'}`} />
                                <span>Pay Later</span>
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                                Register tenant now; record payment when received
                              </div>
                            </button>
                          </div>

                          {initialPaymentMode !== 'NONE' && (
                            <div className="space-y-3 pt-1">
                              {/* Demarcated Allocation Splits */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
                                <div>
                                  <div className="flex items-center justify-between mb-1">
                                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1">
                                      <Shield className="w-3 h-3 text-sky-500" />
                                      <span>Security Deposit Portion</span>
                                    </label>
                                    <span className="text-[10px] text-slate-400 font-semibold">Held Guarantee</span>
                                  </div>
                                  <div className="relative">
                                    <span className="text-xs font-bold text-slate-400 absolute left-3 top-2 select-none pointer-events-none">KES</span>
                                    <input
                                      type="number"
                                      min="0"
                                      step="500"
                                      value={paidDepositAmt === '' ? '' : paidDepositAmt}
                                      onChange={(e) => setPaidDepositAmt(e.target.value === '' ? '' : parseFloat(e.target.value) || 0)}
                                      placeholder="0"
                                      className="w-full pl-11 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                                    />
                                  </div>
                                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                                    Excluded from monthly bills & advance credit
                                  </span>
                                </div>

                                {initialPaymentMode === 'DEPOSIT_AND_RENT' && (
                                  <div>
                                    <div className="flex items-center justify-between mb-1">
                                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1">
                                        <Home className="w-3 h-3 text-emerald-500" />
                                        <span>Month 1 Rent Portion</span>
                                      </label>
                                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">Clears 1st Bill</span>
                                    </div>
                                    <div className="relative">
                                      <span className="text-xs font-bold text-slate-400 absolute left-3 top-2 select-none pointer-events-none">KES</span>
                                      <input
                                        type="number"
                                        min="0"
                                        step="500"
                                        value={paidRentAmt === '' ? '' : paidRentAmt}
                                        onChange={(e) => setPaidRentAmt(e.target.value === '' ? '' : parseFloat(e.target.value) || 0)}
                                        placeholder="0"
                                        className="w-full pl-11 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                                      />
                                    </div>
                                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                                      Month 2 rent will stay due and unpaid
                                    </span>
                                  </div>
                                )}
                              </div>

                              {/* Payment Metadata: Method, Reference, Date */}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-wider">
                                    Payment Method
                                  </label>
                                  <select
                                    value={initialPayMethod}
                                    onChange={(e) => setInitialPayMethod(e.target.value as any)}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                                  >
                                    <option value="MPESA">M-Pesa</option>
                                    <option value="BANK">Bank Transfer</option>
                                    <option value="CASH">Cash</option>
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-wider">
                                    Reference / Code
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="e.g. QLK981290K"
                                    value={initialPayRef}
                                    onChange={(e) => setInitialPayRef(e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white uppercase focus:outline-none focus:ring-1 focus:ring-sky-500"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-wider">
                                    Payment Date
                                  </label>
                                  <input
                                    type="date"
                                    value={initialPayDate}
                                    onChange={(e) => setInitialPayDate(e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <DynamicButton
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={isSubmitting}
                    icon={<Save className="w-3.5 h-3.5" />}
                    className="!bg-sky-600 hover:!bg-sky-500 !border-sky-600 !text-white shadow-md shadow-sky-500/25"
                  >
                    {isSubmitting ? 'Saving...' : initialData ? 'Update Record' : 'Create Record'}
                  </DynamicButton>
                </div>
              </form>
            </div>

            {/* RIGHT COLUMN: The Profile Card (Argon Signature Design) */}
            <div className="md:col-span-5 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200/80 dark:border-slate-800 pb-6 px-0 overflow-hidden relative">
              {/* Card top navy banner accent matching the Argon header */}
              <div className="h-24 bg-gradient-to-r from-[#172b4d] via-[#1a2035] to-[#2d3748] w-full relative flex items-center justify-end px-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 bg-white/10 px-2.5 py-1 rounded border border-white/10">
                  {selectedUnit ? `Unit ${selectedUnit.unit_number}` : 'Unassigned'}
                </span>
              </div>

              {/* Circular Avatar overlapping the banner */}
              <div className="relative flex justify-center -mt-12 mb-3 px-6">
                <div className="w-24 h-24 rounded-full border-4 border-white dark:border-slate-900 shadow-xl overflow-hidden bg-gradient-to-tr from-fuchsia-600 via-pink-600 to-rose-400 flex items-center justify-center text-white text-2xl font-black tracking-wider ring-1 ring-black/5">
                  {getInitials(name)}
                </div>
              </div>

              {/* 3 Quick Stats Row (matching 22 Friends | 10 Photos | 89 Comments in Image 1) */}
              <div className="px-6">
                <div className="grid grid-cols-3 gap-2 text-center border-b border-slate-100 dark:border-slate-800 pb-4 pt-1">
                <div>
                  <span className="block text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {selectedUnit ? `KES ${(Number(selectedUnit.rent_amount) / 1000).toFixed(1)}k` : '—'}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400 tracking-wider">
                    Rent
                  </span>
                </div>
                <div>
                  <span className="block text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {deposit > 0 ? `KES ${(deposit / 1000).toFixed(1)}k` : 'KES 0'}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400 tracking-wider">
                    Deposit
                  </span>
                </div>
                <div>
                  <span className="block text-base font-extrabold text-sky-600 dark:text-sky-400 tracking-tight">
                    {status}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400 tracking-wider">
                    Status
                  </span>
                </div>
              </div>

              {/* Tenant Name */}
              <div className="text-center mt-5 space-y-1.5">
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {name.trim() || 'Jenna Stones'}
                </h3>
                {/* Location / Unit Pin */}
                <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {selectedUnit
                      ? `Unit ${selectedUnit.unit_number} • ${unitFloor || 'Ground Floor'}`
                      : 'No Unit Assigned'}
                  </span>
                </div>
              </div>

              {/* Roles & Meta (Briefcase & University Icons in Image 1) */}
              <div className="mt-5 space-y-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-center gap-2">
                  <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    {selectedUnit
                      ? `${formatUnitTypeFull(selectedUnit.unit_type)} Resident`
                      : 'Residential Tenant'}
                  </span>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <Landmark className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    {selectedUnit
                      ? `Total Commitment: KES ${totalPotential.toLocaleString()}/mo`
                      : 'Apatma Property Management'}
                  </span>
                </div>
              </div>

              {/* Horizontal Divider */}
              <div className="border-t border-slate-100 dark:border-slate-800 my-5" />

              {/* Bio Paragraph & Breakdown */}
              <div className="text-center space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed px-2 font-normal">
                  {name || 'This tenant'} is assigned to{' '}
                  {selectedUnit ? `Unit ${selectedUnit.unit_number}` : 'a property unit'}. Regular monthly rent and metered billing applied.
                </p>

                {/* Live Unit Fee Breakdown */}
                {selectedUnit && (
                  <div className="pt-2">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-left text-xs space-y-2">
                      <div className="flex justify-between font-bold text-slate-800 dark:text-slate-200">
                        <span>Monthly Rent:</span>
                        <span>KES {Number(selectedUnit.rent_amount).toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-slate-500 dark:text-slate-400">
                        <span>Garbage Fee:</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          KES {garbageAmt.toLocaleString()}
                        </span>
                      </div>
                      {effectiveUtils
                        .filter((u) => u.type === 'metered' || u.name.toLowerCase().includes('water'))
                        .map((u) => (
                          <div key={u.id} className="flex justify-between text-slate-500 dark:text-slate-400">
                            <span>{u.name}:</span>
                            <span>KES {u.rate.toLocaleString()}/unit</span>
                          </div>
                        ))}
                      {showFullBreakdown && (
                        <div className="pt-1.5 border-t border-slate-200/50 dark:border-slate-700/50 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
                          <div className="flex justify-between">
                            <span>Phone:</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{phone || '—'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Email:</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{email || '—'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Move-in:</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{moveInDate || '—'}</span>
                          </div>
                        </div>
                      )}
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between font-extrabold text-sky-600 dark:text-sky-400">
                        <span>Total Monthly Commitment:</span>
                        <span>KES {totalPotential.toLocaleString()}/mo</span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowFullBreakdown(!showFullBreakdown)}
                    className="text-xs font-bold text-sky-600 hover:text-sky-500 dark:text-sky-400 cursor-pointer transition-colors"
                  >
                    {showFullBreakdown ? 'Show less' : 'Show more'}
                  </button>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
