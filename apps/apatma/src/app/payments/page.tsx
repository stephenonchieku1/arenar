'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Building2,
  Search,
  Plus,
  RefreshCw,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Sun,
  Moon,
  CheckCircle2,
  Filter,
  DollarSign,
  Download,
  Copy,
  Check,
  X,
  Loader2,
  MessageSquareText,
  MessageSquare,
  Clock,
  Sparkles,
  AlertCircle,
  Trash2,
  Pencil,
  RotateCcw,
  Receipt,
  Shield,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useTheme } from '../../context/ThemeContext';
import { useData } from '../../context/DataContext';
import { Navbar } from '../../components/Navbar';
import { formatCurrency } from '../../lib/formatters';
import {
  getAppSettingsSync,
  getEffectiveUtilities,
  getEffectiveSecurityDeposits,
  calculateMoveInDeposits,
} from '../../lib/settingsService';
import { ExportShareMenu } from '../../components/ExportShareMenu';
import { SearchInput } from '../../components/SearchInput';
import { EditActionButton, DeleteActionButton } from '../../components/ActionButtons';
import { AppButton } from '../../components/AppButton';
import { ExportReportOptions } from '../../lib/exportService';
import { ReceiptViewModal } from '../../components/ReceiptPrinter';
import { DynamicButton } from '../../components/DynamicButton';
import type { TenantPortalReceipt } from '../../lib/invoiceLinkService';
import { ShimmerButton } from '../../components/magicui/ShimmerButton';
import { BorderBeam } from '../../components/magicui/BorderBeam';
import { AnimatedShinyText } from '../../components/magicui/AnimatedShinyText';
import { BlurFade } from '../../components/magicui/BlurFade';
import { NumberTicker } from '../../components/magicui/NumberTicker';

interface PaymentRecord {
  id: string;
  bill_id?: string | null;
  tenant_id: string;
  unit_id: string;
  amount: number;
  payment_method: string;
  reference: string;
  payment_date: string;
  status: string;
  notes?: string | null;
  created_at?: string;
  tenantName?: string;
  unitNumber?: string;
  rawMessage?: string;
}

function buildReceiptFromPayment(p: PaymentRecord, propertyName?: string): TenantPortalReceipt {
  const d = p.payment_date ? new Date(p.payment_date) : new Date();
  const dateFormatted = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeFormatted = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  const periodStr = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const cleanUnit = (p.unitNumber || 'U').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const isDeposit = Boolean(
    p.notes && (p.notes.includes('[SECURITY_DEPOSIT]') || p.notes.includes('[DEPOSIT]'))
  );
  const refSuffix = (p.reference || p.id).slice(-4).toUpperCase();
  const receiptNumber = isDeposit
    ? `DEP-${periodStr}-${cleanUnit}-${refSuffix}`
    : `REC-${periodStr}-${cleanUnit}-${refSuffix}`;

  const cleanProp = (propertyName && !/apatma/i.test(propertyName)) ? propertyName : '';

  return {
    id: p.id,
    receiptNumber,
    reference: p.reference || `MPESA-${p.id.slice(0, 8).toUpperCase()}`,
    paymentDate: p.payment_date || new Date().toISOString(),
    formattedDateTime: `${dateFormatted}, ${timeFormatted}`,
    payerName: p.tenantName || 'Resident',
    payerPhone: '',
    amount: Number(p.amount) || 0,
    paymentType: isDeposit
      ? 'Security Deposit (Move-In Guarantee)'
      : p.payment_method === 'MPESA'
      ? 'Rent & Utilities (M-Pesa)'
      : 'Rent & Utilities',
    paymentMethod: p.payment_method || 'MPESA',
    unitNumber: p.unitNumber || '—',
    propertyName: cleanProp,
    status: 'VERIFIED',
    notes: p.notes || undefined,
    items: isDeposit
      ? [{ description: 'Refundable Security Deposit Guarantee', amount: Number(p.amount) || 0 }]
      : [{ description: 'Rent & Utilities Payment', amount: Number(p.amount) || 0 }],
  };
}

// Global in-memory cache across Next.js client-side navigations
const globalPaymentsCache = new Map<string, PaymentRecord[]>();

export default function PaymentsPage() {
  const { isDark, toggleTheme } = useTheme();
  const { displayUnits, displayTenants, activePropertyId, properties, units, activePropertyName } = useData();

  const [payments, setPayments] = useState<PaymentRecord[]>(() => {
    const cacheKey = activePropertyId || 'ALL';
    if (globalPaymentsCache.has(cacheKey)) {
      return globalPaymentsCache.get(cacheKey)!;
    }
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(`apatma_cache_payments_${cacheKey}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            globalPaymentsCache.set(cacheKey, parsed);
            return parsed;
          }
        }
      } catch {}
    }
    return [];
  });

  const [mounted, setMounted] = useState<boolean>(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const displayUnitsRef = useRef(displayUnits);
  displayUnitsRef.current = displayUnits;
  const displayTenantsRef = useRef(displayTenants);
  displayTenantsRef.current = displayTenants;
  const inFlightRef = useRef(false);
  const lastLoadedAtRef = useRef<number>(0);

  const [loading, setLoading] = useState<boolean>(() => payments.length === 0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'PENDING' | 'REJECTED'>('ALL');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState<boolean>(false);
  const filterDropdownRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<TenantPortalReceipt | null>(null);

  // Click outside and escape handler for filter dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target as Node)) {
        setIsFilterDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsFilterDropdownOpen(false);
      }
    }
    if (isFilterDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFilterDropdownOpen]);

  // Approval state
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editAmounts, setEditAmounts] = useState<Record<string, string>>({});

  // Edit Payment Modal State
  const [editingPayment, setEditingPayment] = useState<PaymentRecord | null>(null);
  const [editFormAmount, setEditFormAmount] = useState<string>('');
  const [editFormMethod, setEditFormMethod] = useState<string>('MPESA');
  const [editFormReference, setEditFormReference] = useState<string>('');
  const [editFormDate, setEditFormDate] = useState<string>('');
  const [editFormNotes, setEditFormNotes] = useState<string>('');
  const [editFormStatus, setEditFormStatus] = useState<'COMPLETED' | 'PENDING' | 'REJECTED'>('COMPLETED');
  const [editModalSaving, setEditModalSaving] = useState<boolean>(false);

  // New Payment Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [modalSaving, setModalSaving] = useState<boolean>(false);
  const [newUnitId, setNewUnitId] = useState<string>('');
  const [newAllocationType, setNewAllocationType] = useState<'RENT' | 'DEPOSIT' | 'MOVE_IN_SPLIT'>('RENT');
  const [newAmount, setNewAmount] = useState<string>('');
  const [splitDepositAmount, setSplitDepositAmount] = useState<string>('');
  const [splitRentAmount, setSplitRentAmount] = useState<string>('');
  const [newMethod, setNewMethod] = useState<string>('MPESA');
  const [newReference, setNewReference] = useState<string>('');
  const [newDate, setNewDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [newNotes, setNewNotes] = useState<string>('');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const copyToClipboard = (text: string, id: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast(`Copied: ${text}`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Fetch payments from Supabase
  const loadPayments = useCallback(async (silent = false, force = false) => {
    const now = Date.now();
    if (!force && silent && now - lastLoadedAtRef.current < 15000) {
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    lastLoadedAtRef.current = now;

    if (!silent && payments.length === 0) setLoading(true);
    else setIsRefreshing(true);

    try {
      // 1. Authoritative fetch via server API with service role to bypass client RLS limits
      let rawPayments: any[] = [];
      try {
        const sRes = await fetch('/api/portal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'list-payments' }),
        });
        const sJson = await sRes.json();
        if (sJson.success && Array.isArray(sJson.payments)) {
          rawPayments = sJson.payments;
        }
      } catch (sErr) {
        console.warn('Server list-payments error, falling back to direct query:', sErr);
      }

      // 2. Client query fallback if API route was unreachable
      if (rawPayments.length === 0) {
        const { data } = await supabase
          .from('payments')
          .select('*')
          .order('payment_date', { ascending: false });
        rawPayments = data || [];
      }

      if (rawPayments.length > 0) {
        const currentUnits = displayUnitsRef.current;
        const currentTenants = displayTenantsRef.current;

        // Hydrate with tenant and unit metadata, extracting pasted messages
        const enriched: PaymentRecord[] = rawPayments.map((p) => {
          let tenant = currentTenants.find((t) => t.id === p.tenant_id);
          let unit = currentUnits.find((u) => u.id === p.unit_id);

          // Extract raw message if stored with [PASTED_SMS]: ...
          let rawMessage: string | undefined;
          if (p.notes && p.notes.includes('[PASTED_SMS]:')) {
            const smsPart = p.notes.split('[PASTED_SMS]:')[1];
            if (smsPart) {
              const msg = smsPart.split('| Unit:')[0];
              rawMessage = msg ? msg.trim() : undefined;
            }
          }

          // If unit or tenant was not linked by ID, extract from notes
          if (!unit && p.notes) {
            const unitMatch = p.notes.match(/Unit:\s*([A-Za-z0-9\-]+)/i);
            if (unitMatch) {
              const matchedUnitNum = unitMatch[1].trim();
              unit = currentUnits.find((u) => u.unit_number.toLowerCase() === matchedUnitNum.toLowerCase());
            }
          }
          if (!tenant && unit) {
            tenant = currentTenants.find((t) => t.unit_id === unit.id);
          }
          if (!tenant && p.notes) {
            const tenantMatch = p.notes.match(/Tenant:\s*([^|,\n]+)/i);
            if (tenantMatch) {
              const matchedName = tenantMatch[1].trim();
              tenant = currentTenants.find((t) => t.name.toLowerCase() === matchedName.toLowerCase());
            }
          }

          const extractedUnit = unit?.unit_number || p.notes?.match(/Unit:\s*([A-Za-z0-9\-]+)/i)?.[1]?.trim() || '—';
          const extractedTenant = tenant?.name || p.notes?.match(/Tenant:\s*([^|,\n]+)/i)?.[1]?.trim() || 'Resident';

          const isRejected = p.status === 'REJECTED' || p.status === 'CANCELLED' || p.notes?.includes('[REJECTED_BY_ADMIN]');
          const normalizedStatus = isRejected ? 'REJECTED' : p.status || 'COMPLETED';

          return {
            ...p,
            status: normalizedStatus,
            tenantName: extractedTenant,
            unitNumber: extractedUnit,
            rawMessage: rawMessage || (p.notes?.includes('[PASTED_SMS]:') ? p.notes.replace('[PASTED_SMS]:', '').trim() : undefined),
          };
        });

        setPayments(enriched);
        const cacheKey = activePropertyId || 'ALL';
        globalPaymentsCache.set(cacheKey, enriched);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(`apatma_cache_payments_${cacheKey}`, JSON.stringify(enriched));
          } catch {}
        }
      }
    } catch (err) {
      console.error('Failed to load payments:', err);
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [activePropertyId]);

  // Approve a pending self-reported tenant payment
  // Approve a pending self-reported tenant payment
  const handleApprovePayment = async (p: PaymentRecord, customAmt?: number) => {
    try {
      setApprovingId(p.id);
      const parsedAmt = editAmounts[p.id] !== undefined ? parseFloat(editAmounts[p.id]) : p.amount;
      const finalAmount = customAmt !== undefined ? customAmt : (isNaN(parsedAmt) ? p.amount : parsedAmt);

      if (isNaN(finalAmount) || finalAmount <= 0) {
        showToast('Please enter a valid amount before approving', 'error');
        return;
      }

      // Optimistically update local state immediately so user sees instant clearance (0ms)
      const approvedNotes = p.notes
        ? p.notes.includes('[APPROVED_BY_ADMIN]')
          ? p.notes.replace('[REJECTED_BY_ADMIN]', '').trim()
          : `${p.notes.replace('[REJECTED_BY_ADMIN]', '').trim()} [APPROVED_BY_ADMIN]`.trim()
        : 'Approved by admin';

      const updatedRecord: PaymentRecord = {
        ...p,
        status: 'COMPLETED',
        amount: finalAmount,
        notes: approvedNotes,
      };

      setPayments((prev) =>
        prev.map((item) => (item.id === p.id ? updatedRecord : item))
      );

      const cacheKey = activePropertyId || 'ALL';
      try {
        const nextList = payments.map((item) => (item.id === p.id ? updatedRecord : item));
        globalPaymentsCache.set(cacheKey, nextList);
        localStorage.setItem(`apatma_cache_payments_${cacheKey}`, JSON.stringify(nextList));
      } catch {}

      showToast(`Payment of KES ${finalAmount.toLocaleString()} for Unit ${p.unitNumber} (${p.tenantName}) approved & receipts updated!`, 'success');

      // Execute server approval action in background
      fetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve-payment',
          paymentId: p.id,
          amount: finalAmount,
          unitNumber: p.unitNumber !== '—' ? p.unitNumber : undefined,
          tenantName: p.tenantName !== 'Resident' ? p.tenantName : undefined,
        }),
      }).catch((e) => console.warn('Background approve error:', e));

      // Notify other tabs via broadcast channel
      if (typeof window !== 'undefined') {
        try {
          if ('BroadcastChannel' in window) {
            const bc = new BroadcastChannel('apatma_channel');
            bc.postMessage({ type: 'PAYMENT_APPROVED', paymentId: p.id, unitNumber: p.unitNumber, tenantName: p.tenantName });
            bc.close();
          }
        } catch {}
      }
    } catch (err: any) {
      console.error('Failed to approve payment:', err);
      showToast(err.message || 'Failed to approve payment', 'error');
    } finally {
      setApprovingId(null);
    }
  };

  // Reject a payment submission
  const handleRejectPayment = async (p: PaymentRecord) => {
    try {
      setRejectingId(p.id);

      // Optimistically move immediately to Rejected Messages state (0ms)
      const rejectedNotes = p.notes
        ? p.notes.includes('[REJECTED_BY_ADMIN]')
          ? p.notes.replace('[APPROVED_BY_ADMIN]', '').trim()
          : `${p.notes.replace('[APPROVED_BY_ADMIN]', '').trim()} [REJECTED_BY_ADMIN]`.trim()
        : '[REJECTED_BY_ADMIN]';

      const updatedRecord: PaymentRecord = {
        ...p,
        status: 'REJECTED',
        notes: rejectedNotes,
      };

      setPayments((prev) =>
        prev.map((item) => (item.id === p.id ? updatedRecord : item))
      );

      const cacheKey = activePropertyId || 'ALL';
      try {
        const nextList = payments.map((item) => (item.id === p.id ? updatedRecord : item));
        globalPaymentsCache.set(cacheKey, nextList);
        localStorage.setItem(`apatma_cache_payments_${cacheKey}`, JSON.stringify(nextList));
      } catch {}

      showToast('Payment rejected and removed from pending queue', 'success');

      fetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject-payment',
          paymentId: p.id,
          unitNumber: p.unitNumber !== '—' ? p.unitNumber : undefined,
          tenantName: p.tenantName !== 'Resident' ? p.tenantName : undefined,
        }),
      }).catch((e) => console.warn('Background reject error:', e));

      if (typeof window !== 'undefined') {
        try {
          if ('BroadcastChannel' in window) {
            const bc = new BroadcastChannel('apatma_channel');
            bc.postMessage({ type: 'PAYMENT_REJECTED', paymentId: p.id, unitNumber: p.unitNumber });
            bc.close();
          }
        } catch {}
      }
    } catch (err: any) {
      console.error('Failed to reject payment:', err);
      showToast(err.message || 'Failed to reject payment', 'error');
    } finally {
      setRejectingId(null);
    }
  };

  // Delete payment record and its associated receipt (Instant 0ms UI update)
  const handleDeletePayment = async (p: PaymentRecord) => {
    const confirmMsg = `Are you sure you want to permanently delete this payment of ${formatCurrency(p.amount)} for Unit ${p.unitNumber} (${p.tenantName})?\n\nThis will also remove its receipt and update the tenant statement.`;
    if (!window.confirm(confirmMsg)) return;

    const previousPayments = [...payments];

    // Optimistically remove from state immediately (0ms)
    setPayments((prev) => prev.filter((item) => item.id !== p.id));

    const cacheKey = activePropertyId || 'ALL';
    try {
      const nextList = payments.filter((item) => item.id !== p.id);
      globalPaymentsCache.set(cacheKey, nextList);
      localStorage.setItem(`apatma_cache_payments_${cacheKey}`, JSON.stringify(nextList));
    } catch {}

    showToast('Payment record and receipt deleted successfully', 'success');

    try {
      setDeletingId(p.id);
      const res = await fetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete-payment',
          paymentId: p.id,
          unitNumber: p.unitNumber !== '—' ? p.unitNumber : undefined,
          tenantName: p.tenantName !== 'Resident' ? p.tenantName : undefined,
        }),
      });

      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to delete payment');
    } catch (err: any) {
      console.error('Failed to delete payment:', err);
      showToast(err.message || 'Failed to delete payment on server', 'error');
      setPayments(previousPayments);
    } finally {
      setDeletingId(null);
    }
  };

  // Open Edit Payment Modal
  const handleOpenEditModal = (p: PaymentRecord) => {
    setEditingPayment(p);
    setEditFormAmount(p.amount ? String(p.amount) : '');
    setEditFormMethod(p.payment_method || 'MPESA');
    setEditFormReference(p.reference || '');
    setEditFormDate(p.payment_date ? p.payment_date.split('T')[0] : new Date().toISOString().split('T')[0]);
    setEditFormNotes(p.notes || '');
    setEditFormStatus((p.status as any) || 'COMPLETED');
  };

  // Save changes from Edit Payment Modal (Instant 0ms UI update)
  const handleSaveEditPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment) return;
    const amtNum = parseFloat(editFormAmount);
    if (isNaN(amtNum) || amtNum <= 0) {
      showToast('Please enter a valid amount', 'error');
      return;
    }

    const targetPayment = editingPayment;
    const previousPayments = [...payments];

    // Optimistically update React state immediately (0ms)
    const updatedRecord: PaymentRecord = {
      ...targetPayment,
      amount: amtNum,
      payment_method: editFormMethod,
      reference: editFormReference.trim().toUpperCase(),
      payment_date: new Date(editFormDate).toISOString(),
      notes: editFormNotes,
      status: editFormStatus,
    };

    setPayments((prev) =>
      prev.map((item) => (item.id === targetPayment.id ? updatedRecord : item))
    );
    setEditingPayment(null);
    showToast('Payment record updated successfully!', 'success');

    const cacheKey = activePropertyId || 'ALL';
    try {
      const nextList = payments.map((item) => (item.id === targetPayment.id ? updatedRecord : item));
      globalPaymentsCache.set(cacheKey, nextList);
      localStorage.setItem(`apatma_cache_payments_${cacheKey}`, JSON.stringify(nextList));
    } catch {}

    // Send update to server in background
    try {
      setEditModalSaving(true);
      const res = await fetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-payment',
          paymentId: targetPayment.id,
          amount: amtNum,
          paymentMethod: editFormMethod,
          reference: editFormReference,
          paymentDate: new Date(editFormDate).toISOString(),
          notes: editFormNotes,
          status: editFormStatus,
          unitNumber: targetPayment.unitNumber !== '—' ? targetPayment.unitNumber : undefined,
          tenantName: targetPayment.tenantName !== 'Resident' ? targetPayment.tenantName : undefined,
        }),
      });

      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to update payment');
    } catch (err: any) {
      console.error('Failed to update payment on server:', err);
      showToast(err.message || 'Failed to save changes to server', 'error');
      setPayments(previousPayments);
    } finally {
      setEditModalSaving(false);
    }
  };

  // Load payments once on mount or when property selection changes (no aggressive polling)
  useEffect(() => {
    loadPayments(payments.length > 0);

    const throttledUpdate = () => {
      loadPayments(true);
    };

    window.addEventListener('apatma_payment_submitted', throttledUpdate);

    let bc: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      bc = new BroadcastChannel('apatma_channel');
      bc.onmessage = (msg) => {
        if (msg.data?.type === 'PAYMENT_SUBMITTED') {
          throttledUpdate();
        }
      };
    }

    return () => {
      window.removeEventListener('apatma_payment_submitted', throttledUpdate);
      if (bc) bc.close();
    };
  }, [activePropertyId, loadPayments]);

  // Handle Recording New Payment
  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitId) {
      showToast('Please select a unit', 'error');
      return;
    }

    const selectedUnit = displayUnits.find((u) => u.id === newUnitId);
    const assignedTenant = displayTenants.find((t) => t.unit_id === newUnitId);
    const refCode = newReference.trim() || `REC-${Date.now().toString().slice(-6)}`;

    try {
      setModalSaving(true);

      if (newAllocationType === 'MOVE_IN_SPLIT') {
        const depNum = parseFloat(splitDepositAmount) || 0;
        const rentNum = parseFloat(splitRentAmount) || 0;
        if (depNum <= 0 && rentNum <= 0) {
          showToast('Please enter valid amounts for deposit and rent portions', 'error');
          return;
        }

        // 1. Record Security Deposit portion
        if (depNum > 0) {
          const depRef = refCode ? `${refCode}-DEP` : `DEP-${Date.now().toString().slice(-6)}`;
          const depRes = await fetch('/api/portal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'submit-payment',
              unitNumber: selectedUnit?.unit_number,
              tenantName: assignedTenant?.name,
              reference: depRef,
              amount: depNum,
              paymentMethod: newMethod,
              rawMessage: `[SECURITY_DEPOSIT] Move-in Security Deposit Guarantee for Unit ${selectedUnit?.unit_number || ''}`,
            }),
          });
          const depJson = await depRes.json();
          if (depJson.payment?.id) {
            await fetch('/api/portal', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'approve-payment',
                paymentId: depJson.payment.id,
                amount: depNum,
                unitNumber: selectedUnit?.unit_number,
                tenantName: assignedTenant?.name,
              }),
            });
          }
        }

        // 2. Record First Month Rent portion
        if (rentNum > 0) {
          const rentRef = refCode ? `${refCode}-RENT` : `REC-${Date.now().toString().slice(-6)}`;
          const rentRes = await fetch('/api/portal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'submit-payment',
              unitNumber: selectedUnit?.unit_number,
              tenantName: assignedTenant?.name,
              reference: rentRef,
              amount: rentNum,
              paymentMethod: newMethod,
              rawMessage: newNotes.trim() || `Month 1 Rent for Unit ${selectedUnit?.unit_number || ''}`,
            }),
          });
          const rentJson = await rentRes.json();
          if (rentJson.payment?.id) {
            await fetch('/api/portal', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'approve-payment',
                paymentId: rentJson.payment.id,
                amount: rentNum,
                unitNumber: selectedUnit?.unit_number,
                tenantName: assignedTenant?.name,
              }),
            });
          }
        }

        showToast(`Move-in package split recorded: KES ${depNum.toLocaleString()} (Deposit) + KES ${rentNum.toLocaleString()} (Rent)`);
      } else {
        const amountNum = parseFloat(newAmount);
        if (isNaN(amountNum) || amountNum <= 0) {
          showToast('Please enter a valid payment amount', 'error');
          return;
        }

        const isDep = newAllocationType === 'DEPOSIT';
        const finalRawMessage = isDep
          ? `[SECURITY_DEPOSIT] ${newNotes.trim() || `Security Deposit Guarantee for Unit ${selectedUnit?.unit_number || ''}`}`
          : (newNotes.trim() || `Manual collection for Unit ${selectedUnit?.unit_number || ''}`);

        const saveRes = await fetch('/api/portal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'submit-payment',
            unitNumber: selectedUnit?.unit_number,
            tenantName: assignedTenant?.name,
            reference: refCode,
            amount: amountNum,
            paymentMethod: newMethod,
            rawMessage: finalRawMessage,
          }),
        });
        const saveJson = await saveRes.json();
        if (!saveJson.success) {
          throw new Error(saveJson.error || 'Failed to save payment record');
        }

        if (saveJson.payment?.id) {
          await fetch('/api/portal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'approve-payment',
              paymentId: saveJson.payment.id,
              amount: amountNum,
              unitNumber: selectedUnit?.unit_number,
              tenantName: assignedTenant?.name,
            }),
          });
        }

        showToast(`${isDep ? 'Security Deposit' : 'Payment'} of KES ${amountNum.toLocaleString()} recorded successfully!`);
      }

      setIsModalOpen(false);
      setNewAmount('');
      setSplitDepositAmount('');
      setSplitRentAmount('');
      setNewReference('');
      setNewNotes('');
      setNewAllocationType('RENT');

      // Refresh payments and notify global ledger listeners
      await loadPayments(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('apatma_ledger_updated'));
      }
    } catch (err: any) {
      console.error('Error recording payment:', err);
      showToast(err.message || 'Failed to record payment', 'error');
    } finally {
      setModalSaving(false);
    }
  };

  // Pending tenant self-reported submissions (guarded by mounted to prevent SSR hydration mismatch)
  const pendingSubmissions = useMemo(() => {
    if (!mounted) return [];
    return payments.filter((p) => p.status === 'PENDING');
  }, [mounted, payments]);

  // Rejected tenant self-reported messages (for status filter badge)
  const rejectedSubmissions = useMemo(() => {
    if (!mounted) return [];
    return payments.filter((p) => p.status === 'REJECTED');
  }, [mounted, payments]);

  // Overall financial summary metrics for NumberTicker
  const stats = useMemo(() => {
    const completed = payments.filter((p) => p.status === 'COMPLETED');
    const totalCollected = completed.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const mpesaTotal = completed
      .filter((p) => p.payment_method?.toUpperCase() === 'MPESA')
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const bankCashTotal = completed
      .filter((p) => p.payment_method?.toUpperCase() !== 'MPESA')
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    return {
      totalCollected,
      mpesaTotal,
      bankCashTotal,
      pendingCount: payments.filter((p) => p.status === 'PENDING').length,
      rejectedCount: payments.filter((p) => p.status === 'REJECTED').length,
      clearedCount: completed.length,
    };
  }, [payments]);

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        q === '' ||
        (p.tenantName && p.tenantName.toLowerCase().includes(q)) ||
        (p.unitNumber && p.unitNumber.toLowerCase().includes(q)) ||
        (p.reference && p.reference.toLowerCase().includes(q)) ||
        (p.payment_method && p.payment_method.toLowerCase().includes(q)) ||
        (p.notes && p.notes.toLowerCase().includes(q));

      const matchesMethod =
        methodFilter === 'ALL' ||
        p.payment_method?.toUpperCase() === methodFilter.toUpperCase();

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'PENDING'
          ? p.status === 'PENDING'
          : statusFilter === 'REJECTED'
          ? p.status === 'REJECTED'
          : p.status === 'COMPLETED');

      return matchesSearch && matchesMethod && matchesStatus;
    });
  }, [payments, searchQuery, methodFilter, statusFilter]);

  // Universal Export & Share Options for Payments
  const paymentsExportOptions: ExportReportOptions = useMemo(() => {
    const totalCollected = filteredPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const mpesaTotal = filteredPayments
      .filter((p) => p.payment_method?.toUpperCase() === 'MPESA')
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const bankCashTotal = filteredPayments
      .filter((p) => p.payment_method?.toUpperCase() !== 'MPESA')
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);

    return {
      title: 'Payment Collections & Transaction Register',
      subtitle: `Generated on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} • Filter: ${methodFilter}`,
      filename: `payments_register_${methodFilter.toLowerCase()}_${new Date().toISOString().split('T')[0]}`,
      summaryMetrics: [
        { label: 'Total Transactions', value: filteredPayments.length },
        { label: 'Total Collected', value: formatCurrency(totalCollected) },
        { label: 'M-Pesa Receipts', value: formatCurrency(mpesaTotal) },
        { label: 'Bank / Cash', value: formatCurrency(bankCashTotal) },
      ],
      columns: [
        { header: 'Payment Date', key: 'payment_date', align: 'left' },
        { header: 'Unit', key: 'unit', align: 'left' },
        { header: 'Tenant Name', key: 'tenant', align: 'left' },
        { header: 'Amount (KES)', key: 'amount', align: 'right', format: 'currency' },
        { header: 'Method', key: 'method', align: 'center' },
        { header: 'Reference', key: 'reference', align: 'left' },
        { header: 'Status', key: 'status', align: 'center' },
        { header: 'Notes', key: 'notes', align: 'left' },
      ],
      data: filteredPayments.map((p) => ({
        payment_date: p.payment_date || '-',
        unit: p.unitNumber ? `House ${p.unitNumber}` : '-',
        tenant: p.tenantName || 'Unassigned',
        amount: Number(p.amount) || 0,
        method: p.payment_method || 'CASH',
        reference: p.reference || '-',
        status: p.status || 'COMPLETED',
        notes: p.notes || '-',
      })),
    };
  }, [filteredPayments, methodFilter]);

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col font-sans">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-bounce">
          <div
            className={`px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold flex items-center gap-2 border ${
              toast.type === 'error'
                ? 'bg-rose-950 text-rose-200 border-rose-800'
                : 'bg-slate-900 text-white dark:bg-slate-800 border-slate-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-slate-200 shrink-0" />
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* HEADER NAVBAR */}
      <Navbar
        pageTitle="Payments"
        pageIcon={CreditCard}
        onAddNew={() => setIsModalOpen(true)}
        addNewLabel="Record Payment"
        onRefresh={() => loadPayments(false, true)}
        loading={loading}
      >
        <ExportShareMenu options={paymentsExportOptions} label="EXPORT" />
      </Navbar>

      {/* MAIN CONTENT */}
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-5 space-y-6">
        {/* SUMMARY METRICS BAR WITH NUMBER TICKER */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Cleared
            </span>
            <div suppressHydrationWarning className="mt-2 text-lg sm:text-2xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
              <NumberTicker value={stats.totalCollected} prefix="KES " duration={1000} />
            </div>
            <span suppressHydrationWarning className="mt-1 text-[10px] font-medium text-slate-400 dark:text-slate-500">
              {stats.clearedCount} reconciled payments
            </span>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              M-Pesa Collections
            </span>
            <div suppressHydrationWarning className="mt-2 text-lg sm:text-2xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
              <NumberTicker value={stats.mpesaTotal} prefix="KES " duration={1000} />
            </div>
            <span className="mt-1 text-[10px] font-medium text-slate-400 dark:text-slate-500">
              Direct mobile money
            </span>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Bank & Cash
            </span>
            <div suppressHydrationWarning className="mt-2 text-lg sm:text-2xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
              <NumberTicker value={stats.bankCashTotal} prefix="KES " duration={1000} />
            </div>
            <span className="mt-1 text-[10px] font-medium text-slate-400 dark:text-slate-500">
              Manual entries
            </span>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Pending Review</span>
              {stats.pendingCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                  Action
                </span>
              )}
            </span>
            <div suppressHydrationWarning className="mt-2 text-lg sm:text-2xl font-black font-mono tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5">
              <NumberTicker value={stats.pendingCount} duration={800} />
              <span className="text-xs font-bold text-slate-400 dark:text-slate-500">msgs</span>
            </div>
            <span suppressHydrationWarning className="mt-1 text-[10px] font-medium text-slate-400 dark:text-slate-500">
              {stats.rejectedCount} marked rejected
            </span>
          </div>
        </div>

        {/* PENDING TENANT PAYMENT MESSAGES SECTION */}
        {pendingSubmissions.length > 0 && (
          <section className="relative overflow-hidden bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800/80 rounded-3xl p-5 sm:p-7 shadow-2xs space-y-5 animate-in fade-in slide-in-from-top-2 duration-150">
            <BorderBeam size={360} duration={14} colorFrom="#64748b" colorTo="#cbd5e1" borderWidth={1.5} />
            {/* Section Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-slate-200/60 dark:border-slate-800/60">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 flex items-center justify-center shrink-0 shadow-2xs">
                  <MessageSquareText className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                      Pending Tenant Payment Messages
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 shadow-2xs">
                      <AnimatedShinyText className="font-bold">
                        {pendingSubmissions.length} To Review
                      </AnimatedShinyText>
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Self-reported SMS messages submitted by residents from their invoice portals. Verify details, adjust the credited amount if needed, and approve to update ledger records.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 px-3 py-1 rounded-xl shadow-2xs">
                  Self-Reported SMS Queue
                </span>
              </div>
            </div>

            {/* Cards Grid */}
            <div className={`grid grid-cols-1 ${pendingSubmissions.length > 1 ? 'xl:grid-cols-2' : 'max-w-3xl'} gap-5`}>
              {pendingSubmissions.map((p) => {
                const formattedDate = p.payment_date
                  ? new Date(p.payment_date).toLocaleString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Just now';

                const rawText =
                  p.rawMessage ||
                  (p.notes?.includes('[PASTED_SMS]:')
                    ? p.notes.split('[PASTED_SMS]:')[1].split('| Unit:')[0].trim()
                    : p.notes) ||
                  'Payment confirmation submitted';

                const currentAmountVal =
                  editAmounts[p.id] !== undefined
                    ? editAmounts[p.id]
                    : p.amount
                    ? p.amount.toString()
                    : '';

                const residentInitial = (p.tenantName || 'R').charAt(0).toUpperCase();

                return (
                  <div
                    key={p.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-5"
                  >
                    {/* Card Header: Resident & Unit Identity */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Tenant Avatar Initial */}
                        <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-black text-sm flex items-center justify-center border border-slate-200/70 dark:border-slate-700/60 shadow-2xs shrink-0">
                          {residentInitial}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                              {p.tenantName || 'Resident'}
                            </h3>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[11px] font-bold tracking-tight">
                              <Building2 className="w-3 h-3" />
                              <span>Unit {p.unitNumber}</span>
                            </span>
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                              {p.payment_method || 'MPESA'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                            Self-reported tenant payment submission
                          </p>
                        </div>
                      </div>

                      {/* Timestamp */}
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap self-start sm:self-center shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formattedDate}</span>
                      </div>
                    </div>

                    {/* Dual-Column Key Verification Panel: Amount & Reference */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Amount to Credit */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Amount to Credit
                          </label>
                          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                            KES
                          </span>
                        </div>
                        <div className="flex items-center rounded-xl bg-slate-50/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 focus-within:ring-2 focus-within:ring-slate-900 dark:focus-within:ring-white transition-all overflow-hidden">
                          <span className="px-3 py-2 text-xs font-black text-slate-400 dark:text-slate-500 bg-slate-100/80 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
                            KES
                          </span>
                          <input
                            type="number"
                            min="1"
                            step="any"
                            value={currentAmountVal}
                            onChange={(e) => setEditAmounts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            placeholder="0.00"
                            className="w-full px-3 py-2 bg-transparent font-mono text-base font-black text-slate-900 dark:text-white focus:outline-none placeholder-slate-400"
                          />
                        </div>
                      </div>

                      {/* Transaction Reference */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Transaction Reference
                          </span>
                          {p.reference && (
                            <button
                              type="button"
                              onClick={() => copyToClipboard(p.reference, `ref-${p.id}`)}
                              className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="Copy transaction code"
                            >
                              {copiedId === `ref-${p.id}` ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy Ref</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-between h-10 px-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80">
                          <span className="font-mono text-sm sm:text-base font-black tracking-wider text-slate-900 dark:text-white select-all">
                            {p.reference || 'No ref detected'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Pasted SMS Confirmation Proof Bubble */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                          <span>Pasted Confirmation SMS</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(rawText, `msg-${p.id}`)}
                          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer"
                          title="Copy raw message"
                        >
                          {copiedId === `msg-${p.id}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">Copied Full Text</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy SMS</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/70 border border-slate-200/90 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words max-h-28 overflow-y-auto">
                        {rawText}
                      </div>
                    </div>

                    {/* Card Actions: Delete, Reject, Approve & Clear */}
                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Left: Delete */}
                      <button
                        type="button"
                        onClick={() => handleDeletePayment(p)}
                        disabled={deletingId === p.id}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto"
                        title="Permanently delete this submission"
                      >
                        {deletingId === p.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>Delete</span>
                      </button>

                      {/* Right: Reject and Approve & Clear */}
                      <div className="flex items-center gap-2.5 self-end sm:self-auto">
                        <button
                          type="button"
                          onClick={() => handleRejectPayment(p)}
                          disabled={rejectingId === p.id || approvingId === p.id}
                          className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shadow-2xs"
                          title="Reject and move to declined queue"
                        >
                          {rejectingId === p.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <X className="w-3.5 h-3.5" />
                          )}
                          <span>Reject</span>
                        </button>

                        <ShimmerButton
                          type="button"
                          onClick={() => handleApprovePayment(p)}
                          disabled={approvingId === p.id || rejectingId === p.id}
                          className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 text-xs font-bold shadow-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 active:scale-95"
                          title="Approve and record payment into tenant ledger"
                        >
                          {approvingId === p.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4 stroke-[2.5]" />
                          )}
                          <span>Approve & Clear</span>
                        </ShimmerButton>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* CONTROLS & FILTER BAR: Search on Left, Filter Pills on Right */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-1">
          {/* Search Input on the Left */}
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            wrapperClassName="w-full lg:w-72 shrink-0"
          />

          {/* Condensed Filter Dropdown on the Right */}
          <div className="relative shrink-0 flex justify-end" ref={filterDropdownRef}>
            <button
              type="button"
              onClick={() => setIsFilterDropdownOpen((prev) => !prev)}
              className="px-3.5 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer active:scale-95"
              title="Filter Payments by Status and Method"
              aria-expanded={isFilterDropdownOpen}
            >
              <Filter className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
              <span>
                Filter: {
                  statusFilter === 'ALL'
                    ? 'All'
                    : statusFilter === 'COMPLETED'
                    ? 'Cleared'
                    : statusFilter === 'PENDING'
                    ? 'Pending'
                    : 'Rejected'
                }
                {methodFilter !== 'ALL' && ` · ${methodFilter === 'MPESA' ? 'M-Pesa' : methodFilter === 'BANK' ? 'Bank' : 'Cash'}`}
              </span>
              {(statusFilter !== 'ALL' || methodFilter !== 'ALL') && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
              )}
              {pendingSubmissions.length > 0 && statusFilter === 'ALL' && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                  {pendingSubmissions.length}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
                  isFilterDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isFilterDropdownOpen && (
              <div className="absolute top-full right-0 mt-2 w-64 p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150 space-y-2.5">
                {/* Status Section */}
                <div>
                  <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                    <Layers className="w-3 h-3 text-slate-400" />
                    <span>Status</span>
                  </div>
                  <div className="space-y-0.5">
                    {[
                      { id: 'ALL', label: 'All Collections', count: 0 },
                      { id: 'COMPLETED', label: 'Cleared', count: 0 },
                      { id: 'PENDING', label: 'Pending Approval', count: pendingSubmissions.length },
                      { id: 'REJECTED', label: 'Rejected Messages', count: rejectedSubmissions.length },
                    ].map((s) => {
                      const isSelected = statusFilter === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setStatusFilter(s.id as any);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span>{s.label}</span>
                            {s.count > 0 && (
                              <span
                                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                                  isSelected
                                    ? 'bg-slate-800 text-white dark:bg-slate-700'
                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {s.count}
                              </span>
                            )}
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Divider */}
                <div className="border-t border-slate-100 dark:border-slate-800" />

                {/* Method Section */}
                <div>
                  <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                    <CreditCard className="w-3 h-3 text-slate-400" />
                    <span>Payment Method</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { id: 'ALL', label: 'All Methods' },
                      { id: 'MPESA', label: 'M-Pesa' },
                      { id: 'BANK', label: 'Bank' },
                      { id: 'CASH', label: 'Cash' },
                    ].map((m) => {
                      const isSelected = methodFilter === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setMethodFilter(m.id);
                          }}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <span>{m.label}</span>
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Reset Filters Option if any active */}
                {(statusFilter !== 'ALL' || methodFilter !== 'ALL') && (
                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('ALL');
                        setMethodFilter('ALL');
                        setIsFilterDropdownOpen(false);
                      }}
                      className="w-full text-center py-1.5 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer uppercase tracking-wider"
                    >
                      Reset All Filters
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* PAYMENTS TABLE */}
        <BlurFade key={`${statusFilter}-${methodFilter}`} duration={0.25} yOffset={6}>
          {loading && payments.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xs">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="animate-pulse flex items-center justify-between p-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-36" />
                  <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-24" />
                </div>
              ))}
            </div>
          ) : filteredPayments.length === 0 ? (
            <div className="p-16 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <CreditCard className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {statusFilter === 'PENDING' ? 'No Pending Payment Messages' : 'No Payments Recorded'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {statusFilter === 'PENDING'
                  ? 'All resident submitted payment messages have been reviewed and approved.'
                  : 'No transactions match your search criteria. Click "Record Payment" above to log a new rent or utility collection.'}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
              <div className="overflow-auto max-h-[calc(100vh-230px)] min-h-[460px]">
                <table className="w-full text-left text-xs border-separate border-spacing-0">
                  <thead className="sticky top-0 z-20 shadow-xs">
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-3 w-12 text-center font-extrabold text-[10px] uppercase text-slate-500 dark:text-slate-400">
                        #
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4 whitespace-nowrap">
                        Date
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4">
                        Unit & Tenant
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4 text-center whitespace-nowrap">
                        Method
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4">
                        Reference / Code
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4 text-right whitespace-nowrap">
                        Amount Paid
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 py-3.5 px-4 text-center whitespace-nowrap">
                        Status
                      </th>
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-3.5 px-4 text-center whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                    {filteredPayments.map((p, idx) => {
                      const formattedDate = p.payment_date
                        ? new Date(p.payment_date).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : '—';

                      const isPending = p.status === 'PENDING';
                      const isRejected = p.status === 'REJECTED';

                      return (
                        <tr
                          key={p.id}
                          className={
                            isPending
                              ? 'bg-slate-50/70 dark:bg-slate-900/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors'
                          }
                        >
                          <td className="py-3 px-3 text-center border-r border-b border-slate-200/80 dark:border-slate-800 font-mono text-xs font-bold text-slate-400 dark:text-slate-500 select-none w-12">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-4 font-bold font-mono text-xs text-slate-700 dark:text-slate-300 border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                            {formattedDate}
                          </td>
                          <td className="py-3.5 px-4 border-r border-b border-slate-200/80 dark:border-slate-800">
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                              <span>Unit {p.unitNumber}</span>
                              {isPending && (
                                <span className="px-1.5 py-0.2 rounded-sm text-[9px] font-bold uppercase bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                                  Review
                                </span>
                              )}
                              {(p.notes?.includes('[SECURITY_DEPOSIT]') || p.rawMessage?.includes('[SECURITY_DEPOSIT]')) && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-sm text-[9px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                  <Shield className="w-2.5 h-2.5 text-indigo-600 dark:text-indigo-400" />
                                  Deposit
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                              {p.tenantName}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {p.payment_method || 'MPESA'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 border-r border-b border-slate-200/80 dark:border-slate-800">
                            <div className="flex items-center gap-1.5 font-mono text-xs text-slate-800 dark:text-slate-200">
                              <span>{p.reference || '—'}</span>
                              {p.reference && (
                                <button
                                  onClick={() => copyToClipboard(p.reference, p.id)}
                                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded transition-colors cursor-pointer"
                                  title="Copy reference"
                                >
                                  {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-slate-900 dark:text-white" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>
                              )}
                            </div>
                            {p.rawMessage ? (
                              <div
                                className="mt-1 flex items-start gap-1 text-[10px] text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md max-w-xs truncate cursor-help border border-slate-200 dark:border-slate-700"
                                title={p.rawMessage}
                              >
                                <MessageSquare className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                                <span className="truncate">{p.rawMessage}</span>
                              </div>
                            ) : p.notes ? (
                              <span className="text-[10px] text-slate-400 block truncate max-w-xs">{p.notes}</span>
                            ) : null}
                          </td>
                          <td className="py-3.5 px-4 text-right border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                            <div className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                              {formatCurrency(p.amount)}
                            </div>
                            {isPending && (
                              <span className="text-[9px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                                Pending Review
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center border-r border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                            {isPending ? (
                              <div className="flex items-center justify-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                  <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                  <AnimatedShinyText className="font-semibold text-[10px]">Pending</AnimatedShinyText>
                                </span>
                                <ShimmerButton
                                  type="button"
                                  onClick={() => handleApprovePayment(p)}
                                  disabled={approvingId === p.id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 text-[10px] font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                                  title="Approve this payment"
                                >
                                  {approvingId === p.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  <span>Approve</span>
                                </ShimmerButton>
                              </div>
                            ) : isRejected ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                <X className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                                <AnimatedShinyText className="font-semibold text-[10px]">Rejected</AnimatedShinyText>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <AnimatedShinyText className="font-semibold text-[10px]">Cleared</AnimatedShinyText>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center border-b border-slate-200/80 dark:border-slate-800 whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Receipt Button for Cleared Payments */}
                              {p.status === 'COMPLETED' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const unit = units.find((u) => u.id === p.unit_id);
                                    const prop = properties.find((pr) => pr.id === unit?.property_id);
                                    const resolvedPropName = prop?.name || (activePropertyName && activePropertyName !== 'All Properties' ? activePropertyName : '');
                                    setViewingReceipt(buildReceiptFromPayment(p, resolvedPropName));
                                  }}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                  title="View & Print Official Receipt"
                                >
                                  <Receipt className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* Re-approve Button for Rejected Payments */}
                              {isRejected && (
                                <button
                                  type="button"
                                  onClick={() => handleApprovePayment(p)}
                                  disabled={approvingId === p.id}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                                  title="Re-approve & Clear this payment"
                                >
                                  {approvingId === p.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}

                              <EditActionButton
                                size="sm"
                                onClick={() => handleOpenEditModal(p)}
                                title="Edit payment details"
                              />
                              <DeleteActionButton
                                size="sm"
                                onClick={() => handleDeletePayment(p)}
                                disabled={deletingId === p.id}
                                title="Delete payment record and receipt"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </BlurFade>
      </main>

      {/* RECORD PAYMENT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-tight">
                    Record Payment
                  </h3>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Log rent or utility transaction
                  </span>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select Apartment Unit
                </label>
                <select
                  value={newUnitId}
                  onChange={(e) => {
                    const uid = e.target.value;
                    setNewUnitId(uid);
                    const selUnit = displayUnits.find((u) => u.id === uid);
                    if (selUnit) {
                      const appSettings = getAppSettingsSync();
                      const effectiveUtils = getEffectiveUtilities(appSettings);
                      const gAmt = Number(selUnit.garbage_amount ?? appSettings.defaultGarbageFee ?? 300);
                      const fixedUtils = effectiveUtils
                        .filter((u) => u.type === 'fixed' && u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
                        .reduce((sum, u) => sum + u.rate, 0);
                      const totalPot = (Number(selUnit.rent_amount) || 0) + gAmt + fixedUtils;
                      const unitDeps = calculateMoveInDeposits(
                        getEffectiveSecurityDeposits(appSettings),
                        Number(selUnit.rent_amount) || 0
                      );

                      if (newAllocationType === 'RENT') {
                        setNewAmount(String(totalPot));
                      } else if (newAllocationType === 'DEPOSIT') {
                        setNewAmount(String(unitDeps.totalDeposit));
                      } else if (newAllocationType === 'MOVE_IN_SPLIT') {
                        setSplitDepositAmount(String(unitDeps.totalDeposit));
                        setSplitRentAmount(String(selUnit.rent_amount || 0));
                      }
                    }
                  }}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                >
                  <option value="">Choose Unit...</option>
                  {displayUnits.map((u) => {
                    const tenant = displayTenants.find((t) => t.unit_id === u.id);
                    return (
                      <option key={u.id} value={u.id}>
                        Unit {u.unit_number} {tenant ? `(${tenant.name})` : '(Vacant)'}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Allocation Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Payment Type / Allocation
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewAllocationType('RENT');
                      const selUnit = displayUnits.find((u) => u.id === newUnitId);
                      if (selUnit) {
                        const appSettings = getAppSettingsSync();
                        const effectiveUtils = getEffectiveUtilities(appSettings);
                        const gAmt = Number(selUnit.garbage_amount ?? appSettings.defaultGarbageFee ?? 300);
                        const fixedUtils = effectiveUtils
                          .filter((u) => u.type === 'fixed' && u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
                          .reduce((sum, u) => sum + u.rate, 0);
                        setNewAmount(String((Number(selUnit.rent_amount) || 0) + gAmt + fixedUtils));
                      }
                    }}
                    className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                      newAllocationType === 'RENT'
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-bold text-xs">Rent & Bills</div>
                    <div className="text-[10px] opacity-80 mt-0.5">Monthly billing</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewAllocationType('DEPOSIT');
                      const selUnit = displayUnits.find((u) => u.id === newUnitId);
                      if (selUnit) {
                        const appSettings = getAppSettingsSync();
                        const unitDeps = calculateMoveInDeposits(
                          getEffectiveSecurityDeposits(appSettings),
                          Number(selUnit.rent_amount) || 0
                        );
                        setNewAmount(String(unitDeps.totalDeposit));
                      }
                    }}
                    className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                      newAllocationType === 'DEPOSIT'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-1 font-bold text-xs">
                      <Shield className="w-3 h-3" />
                      <span>Deposit Only</span>
                    </div>
                    <div className="text-[10px] opacity-80 mt-0.5">Move-in guarantee</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewAllocationType('MOVE_IN_SPLIT');
                      const selUnit = displayUnits.find((u) => u.id === newUnitId);
                      if (selUnit) {
                        const appSettings = getAppSettingsSync();
                        const unitDeps = calculateMoveInDeposits(
                          getEffectiveSecurityDeposits(appSettings),
                          Number(selUnit.rent_amount) || 0
                        );
                        setSplitDepositAmount(String(unitDeps.totalDeposit));
                        setSplitRentAmount(String(selUnit.rent_amount || 0));
                      }
                    }}
                    className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                      newAllocationType === 'MOVE_IN_SPLIT'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-1 font-bold text-xs">
                      <Sparkles className="w-3 h-3" />
                      <span>Move-In Split</span>
                    </div>
                    <div className="text-[10px] opacity-80 mt-0.5">Deposit + Month 1</div>
                  </button>
                </div>
              </div>

              {newUnitId && (() => {
                const selUnit = displayUnits.find((u) => u.id === newUnitId);
                if (!selUnit) return null;
                const appSettings = getAppSettingsSync();
                const effectiveUtils = getEffectiveUtilities(appSettings);
                const gAmt = Number(selUnit.garbage_amount ?? appSettings.defaultGarbageFee ?? 300);
                const fixedUtils = effectiveUtils
                  .filter((u) => u.type === 'fixed' && u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
                  .reduce((sum, u) => sum + u.rate, 0);
                const totalPot = (Number(selUnit.rent_amount) || 0) + gAmt + fixedUtils;
                const unitDeps = calculateMoveInDeposits(
                  getEffectiveSecurityDeposits(appSettings),
                  Number(selUnit.rent_amount) || 0
                );

                return (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        Unit {selUnit.unit_number} Overview
                      </span>
                      <span className="font-bold text-indigo-700 dark:text-indigo-400">
                        Deposit Req: {formatCurrency(unitDeps.totalDeposit)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 text-[10px]">
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300">
                        Rent: {formatCurrency(Number(selUnit.rent_amount))}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300">
                        Garbage: {formatCurrency(gAmt)}
                      </span>
                      {effectiveUtils
                        .filter((u) => u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
                        .map((u) => (
                          <span
                            key={u.id}
                            className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {u.name}: {formatCurrency(u.rate)}{u.type === 'metered' ? '/unit' : ''}
                          </span>
                        ))}
                    </div>
                  </div>
                );
              })()}

              {newAllocationType === 'MOVE_IN_SPLIT' ? (
                <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Demarcated Move-In Split
                    </span>
                    <span className="text-[11px] font-mono font-bold text-emerald-800 dark:text-emerald-300">
                      Total: {formatCurrency((parseFloat(splitDepositAmount) || 0) + (parseFloat(splitRentAmount) || 0))}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Security Deposit (KES)
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        placeholder="e.g. 15000"
                        value={splitDepositAmount}
                        onChange={(e) => setSplitDepositAmount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <span className="text-[10px] text-slate-500 block mt-0.5">Held guarantee (No rent credit)</span>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Month 1 Rent (KES)
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        placeholder="e.g. 15000"
                        value={splitRentAmount}
                        onChange={(e) => setSplitRentAmount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <span className="text-[10px] text-slate-500 block mt-0.5">Clears 1st bill</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {newAllocationType === 'DEPOSIT' ? 'Deposit Amount (KES)' : 'Amount (KES)'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="e.g. 15000"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                  />
                  {newAllocationType === 'DEPOSIT' && (
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium block mt-1">
                      🛡️ This amount is locked in the resident deposit account and will not offset monthly rent.
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={newMethod}
                    onChange={(e) => setNewMethod(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                  >
                    <option value="MPESA">M-Pesa</option>
                    <option value="BANK">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Reference Code (M-Pesa / Cheque #)
                </label>
                <input
                  type="text"
                  placeholder="e.g. QLK89210XZ"
                  value={newReference}
                  onChange={(e) => setNewReference(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Notes / Description (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Part payment for rent"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <DynamicButton
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={modalSaving}
                  icon={<Check className="w-3.5 h-3.5" />}
                >
                  {modalSaving ? 'Saving...' : 'Save Payment'}
                </DynamicButton>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* EDIT PAYMENT MODAL */}
      {editingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-tight">
                    Edit Payment Record
                  </h3>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Unit {editingPayment.unitNumber} · {editingPayment.tenantName}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setEditingPayment(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditPayment} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Amount (KES)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={editFormAmount}
                    onChange={(e) => setEditFormAmount(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={editFormMethod}
                    onChange={(e) => setEditFormMethod(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                  >
                    <option value="MPESA">M-Pesa</option>
                    <option value="BANK">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Reference / Code
                  </label>
                  <input
                    type="text"
                    value={editFormReference}
                    onChange={(e) => setEditFormReference(e.target.value)}
                    placeholder="e.g. QHK872KL90"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    value={editFormDate}
                    onChange={(e) => setEditFormDate(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  value={editFormStatus}
                  onChange={(e) => setEditFormStatus(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                >
                  <option value="COMPLETED">Cleared (Completed)</option>
                  <option value="PENDING">Pending Review</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Notes / SMS Message
                </label>
                <textarea
                  rows={3}
                  value={editFormNotes}
                  onChange={(e) => setEditFormNotes(e.target.value)}
                  placeholder="Payment notes or raw SMS confirmation..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingPayment(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <DynamicButton
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={editModalSaving}
                  icon={<Check className="w-3.5 h-3.5" />}
                >
                  {editModalSaving ? 'Saving...' : 'Save Changes'}
                </DynamicButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECEIPT VIEW / PRINT / DOWNLOAD MODAL */}
      {viewingReceipt && (
        <ReceiptViewModal
          isOpen={true}
          receipt={viewingReceipt}
          onClose={() => setViewingReceipt(null)}
        />
      )}
    </div>
  );
}
