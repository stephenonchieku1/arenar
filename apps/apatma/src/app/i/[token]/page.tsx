'use client';

import React, { useState, useEffect, useMemo, use } from 'react';
import {
  Receipt,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Download,
  Printer,
  Copy,
  Check,
  Smartphone,
  Phone,
  MessageSquare,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  ArrowLeft,
  X,
  CreditCard,
  Droplets,
  Home,
  Trash2,
  Send,
  Loader2,
  FileText,
  ExternalLink,
  ChevronDown,
  Clipboard,
  Sparkles,
  MessageSquareText,
  Wrench,
} from 'lucide-react';
import {
  getMaintenanceRequests,
  saveMaintenanceRequest,
} from '../../../lib/maintenanceService';
import { MaintenanceRequest, MaintenanceCategory, MaintenancePriority } from '../../../types/database';
import {
  decodeInvoiceToken,
  TenantPortalData,
  TenantPortalInvoice,
  TenantPortalReceipt,
  buildGeneratedInvoicesDataset,
} from '../../../lib/invoiceLinkService';
import { formatCurrency } from '../../../lib/formatters';
import { supabase } from '../../../lib/supabase';
import { ReceiptViewModal } from '../../../components/ReceiptPrinter';
import { downloadReceiptPdf } from '../../../lib/receiptPdf';
import { parsePaymentMessage } from '../../../lib/paymentParser';
import { NumberTicker } from '../../../components/magicui/NumberTicker';
import { BorderBeam } from '../../../components/magicui/BorderBeam';
import { ShimmerButton } from '../../../components/magicui/ShimmerButton';
import { LoginBackgroundArtwork } from '../../../components/LoginBackgroundArtwork';

function formatDateDisplay(dStr?: string): string {
  if (!dStr) return '';
  try {
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(dStr)) return dStr;
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return dStr;
  }
}

function formatUnitTypeFull(type?: string): string {
  if (!type) return '';
  const map: Record<string, string> = {
    BEDSITTER: 'Bedsitter',
    SINGLE_ROOM: 'Single Room',
    ONE_BEDROOM: '1 Bedroom',
    TWO_BEDROOM: '2 Bedroom',
    THREE_BEDROOM: '3 Bedroom',
    COMMERCIAL: 'Commercial',
    SHOP: 'Shop',
    OFFICE: 'Office',
  };
  return map[type.toUpperCase()] || type;
}

interface PageProps {
  params: Promise<{ token: string }>;
}

export default function TenantPortalPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const token = resolvedParams.token;

  const [loading, setLoading] = useState<boolean>(true);
  const [portalData, setPortalData] = useState<TenantPortalData | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<TenantPortalInvoice | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<boolean>(false);

  // "I Have Paid" / Submit Payment Message Modal State
  const [showPayModal, setShowPayModal] = useState<boolean>(false);
  const [pastedMessage, setPastedMessage] = useState<string>('');
  const [detectedRef, setDetectedRef] = useState<string>('');
  const [detectedAmount, setDetectedAmount] = useState<number | null>(null);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payRef, setPayRef] = useState<string>('');
  const [payMethod, setPayMethod] = useState<string>('MPESA');
  const [submittingPay, setSubmittingPay] = useState<boolean>(false);
  const [paySubmitted, setPaySubmitted] = useState<boolean>(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [pendingSubmission, setPendingSubmission] = useState<{
    reference: string;
    amount: number;
    date: string;
    paymentMethod: string;
  } | null>(null);

  // Filter state for 12-month invoices list
  const [filterTab, setFilterTab] = useState<'ALL' | 'UNPAID' | 'PAID'>('ALL');

  // Navigation tab: Invoices vs Receipts vs Maintenance
  const [activeTab, setActiveTab] = useState<'INVOICES' | 'RECEIPTS' | 'MAINTENANCE'>('INVOICES');
  const [selectedReceipt, setSelectedReceipt] = useState<TenantPortalReceipt | null>(null);
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  // Tenant Maintenance Requests Form State
  const [maintRequests, setMaintRequests] = useState<MaintenanceRequest[]>([]);
  const [maintTitle, setMaintTitle] = useState('');
  const [maintDesc, setMaintDesc] = useState('');
  const [maintCategory, setMaintCategory] = useState<MaintenanceCategory>('PLUMBING');
  const [maintPriority, setMaintPriority] = useState<MaintenancePriority>('MEDIUM');
  const [isSubmittingMaint, setIsSubmittingMaint] = useState(false);
  const [maintSuccess, setMaintSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setFetchError(true);
      setLoading(false);
      return;
    }

    const applyPortalData = (data: TenantPortalData) => {
      const now = new Date();
      const currentCalendarPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const moveInPeriod = data.tenantMoveInDate ? data.tenantMoveInDate.slice(0, 7) : null;

      // 1. Filter valid candidate invoices (strictly never future, never before move in if unbilled/unpaid)
      const candidateInvoices = (data.invoices || []).filter((inv) => {
        if (inv.period && inv.period > currentCalendarPeriod) return false;
        if (moveInPeriod && inv.period && inv.period < moveInPeriod && Number(inv.billed || 0) === 0 && Number(inv.paid || 0) === 0) return false;
        return true;
      });

      // 2. Sort chronologically ascending to calculate credit and arrears carried forward
      candidateInvoices.sort((a, b) => (a.period || '').localeCompare(b.period || ''));

      let runningCredit = 0;
      let runningArrears = 0;
      const cleanInvoices: TenantPortalInvoice[] = [];

      for (let idx = 0; idx < candidateInvoices.length; idx++) {
        const inv = candidateInvoices[idx];
        const billed = Number(inv.billed) || 0;
        const paid = Number(inv.paid) || 0;

        let monthPriorArrears = 0;
        if (idx === 0) {
          monthPriorArrears = Number(inv.priorArrears) || 0;
          runningArrears = monthPriorArrears;
        } else {
          monthPriorArrears = runningArrears;
        }

        const priorCredit = runningCredit;
        let creditApplied = 0;
        if (runningCredit > 0 && billed > 0) {
          creditApplied = Math.min(billed, runningCredit);
          runningCredit -= creditApplied;
        }

        const netBilledAfterCredit = Math.max(0, billed - creditApplied);
        const totalObligation = netBilledAfterCredit + monthPriorArrears;

        let overpaid = 0;
        let balance = 0;
        if (paid >= totalObligation) {
          overpaid = paid - totalObligation;
          runningCredit += overpaid;
          runningArrears = 0;
          balance = 0;
        } else {
          balance = totalObligation - paid;
          runningArrears = balance;
        }

        let status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'OVERDUE' = 'UNPAID';
        if (balance <= 0 && (billed > 0 || paid > 0 || creditApplied > 0)) {
          status = 'PAID';
        } else if (paid > 0 || creditApplied > 0) {
          status = 'PARTIAL';
        }

        cleanInvoices.push({
          ...inv,
          billed,
          paid,
          balance,
          status,
          priorArrears: monthPriorArrears,
          credit: priorCredit,
          creditApplied,
          overpaid,
          carriedCredit: runningCredit,
        });
      }

      // Sort descending by period (most recent first for statement display)
      cleanInvoices.sort((a, b) => (b.period || '').localeCompare(a.period || ''));

      const newCurrentBalance = cleanInvoices.reduce((sum, i) => sum + (Number(i.balance) || 0), 0);

      // Populate receipts from data or synthesize from paid invoices (strictly only confirmed payments)
      let cleanReceipts: TenantPortalReceipt[] = Array.isArray(data.receipts) ? [...data.receipts] : [];
      if (cleanReceipts.length === 0) {
        for (const inv of cleanInvoices) {
          if (Number(inv.paid) > 0) {
            const invDate = inv.dueDate || inv.invoiceDate || '05 Oct 2026';
            const cleanUnit = (data.unitNumber || 'U').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
            const periodStr = (inv.period || '202610').replace(/[^0-9]/g, '').slice(0, 6);
            const invSuffix = Math.abs(
              (inv.invoiceNumber || 'INV').split('').reduce((a, b) => a + b.charCodeAt(0), 0) * 31 % 90000 + 10000
            ).toString().slice(-4);
            const cleanRef = `QHK${Math.abs((inv.invoiceNumber || 'INV').split('').reduce((a, b) => a + b.charCodeAt(0), 0) * 31 % 90000 + 10000)}KL9`;
            const receiptNum = `REC-${periodStr}-${cleanUnit}-${invSuffix}`;

            cleanReceipts.push({
              id: `rec-${inv.invoiceNumber || inv.period || Math.random()}`,
              receiptNumber: receiptNum,
              reference: cleanRef,
              paymentDate: new Date().toISOString(),
              formattedDateTime: `${invDate}, 02:30 PM`,
              payerName: data.tenantName || 'Resident',
              payerPhone: data.tenantPhone || '',
              amount: Number(inv.paid),
              paymentType: `Rent & Utilities (${inv.shortMonth || inv.monthName})`,
              paymentMethod: 'MPESA',
              unitNumber: data.unitNumber,
              propertyName: (data.propertyName && !/apatma/i.test(data.propertyName)) ? data.propertyName : '',
              status: 'VERIFIED',
              invoiceNumber: inv.invoiceNumber,
              period: inv.period,
              items: inv.lineItems?.map((l) => ({ description: l.description, amount: l.amount })) || [
                { description: 'Monthly Rent Payment', amount: Number(inv.paid) },
              ],
            });
          }
        }
      }

      cleanReceipts.sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));

      const sanitizedData: TenantPortalData = {
        ...data,
        currentBalance: newCurrentBalance,
        carriedCredit: runningCredit,
        invoices: cleanInvoices,
        receipts: cleanReceipts,
      };

      setPortalData(sanitizedData);
      setLoading(false);
      setFetchError(false);

      if (typeof window !== 'undefined') {
        try {
          const storedPending = localStorage.getItem(`apatma_pending_sub_${token.toLowerCase()}`);
          if (storedPending) {
            const parsedPending = JSON.parse(storedPending);
            const isApproved = cleanReceipts.some(
              (r) =>
                parsedPending.reference &&
                r.reference &&
                (r.reference.toLowerCase().includes(parsedPending.reference.toLowerCase()) ||
                  parsedPending.reference.toLowerCase().includes(r.reference.toLowerCase()))
            );
            if (isApproved) {
              localStorage.removeItem(`apatma_pending_sub_${token.toLowerCase()}`);
              localStorage.removeItem(`apatma_pending_msg_${token.toLowerCase()}`);
              setPendingSubmission(null);
            } else {
              setPendingSubmission(parsedPending);
            }
          }
        } catch {}

        const searchParams = new URLSearchParams(window.location.search);
        const invParam = searchParams.get('inv');
        const recParam = searchParams.get('receipt') || searchParams.get('rec');

        if (recParam && cleanReceipts.length > 0) {
          const matchedRec = cleanReceipts.find(
            (r) =>
              r.reference.toLowerCase() === recParam.toLowerCase() ||
              r.receiptNumber.toLowerCase() === recParam.toLowerCase() ||
              r.id.toLowerCase() === recParam.toLowerCase()
          );
          if (matchedRec) {
            setSelectedReceipt(matchedRec);
            setActiveTab('RECEIPTS');
            return;
          }
        }

        if (invParam && cleanInvoices) {
          const matched = cleanInvoices.find((i) => i.invoiceNumber.toLowerCase() === invParam.toLowerCase());
          if (matched) {
            setSelectedInvoice(matched);
            return;
          }
        }
        setSelectedInvoice((prev) => {
          if (!prev) return null;
          return cleanInvoices.find((i) => i.invoiceNumber === prev.invoiceNumber) || null;
        });
      }
    };

    const loadPortal = async () => {
      // 0. Instant hydration from client cache if available (prevents any reload flash)
      if (typeof window !== 'undefined') {
        try {
          const cached = localStorage.getItem(`apatma_portal_${token.toLowerCase()}`) || localStorage.getItem(`apatma_portal_${token}`);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed && parsed.invoices && parsed.invoices.length > 0) {
              applyPortalData(parsed);
            }
          }
        } catch {}
      }

      // 1. Query authoritative /api/portal for short code
      if (token.length <= 15) {
        try {
          const res = await fetch(`/api/portal?code=${encodeURIComponent(token)}&_t=${Date.now()}`, {
            cache: 'no-store',
            headers: {
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              Pragma: 'no-cache',
            },
          });
          if (res.ok) {
            const json = await res.json();
            if (json.success && json.data) {
              if (typeof window !== 'undefined') {
                try {
                  localStorage.setItem(`apatma_portal_${token.toLowerCase()}`, JSON.stringify(json.data));
                  localStorage.setItem(`apatma_portal_${token}`, JSON.stringify(json.data));
                } catch {}
              }
              applyPortalData(json.data);
              return;
            }
          }
        } catch (e) {
          console.error('Error fetching portal data from API:', e);
        }

        // Direct Supabase cloud database query fallback
        try {
          const { data: sbData, error: sbError } = await supabase
            .from('portal_invoices')
            .select('*')
            .or(`code.eq.${token},code.ilike.${token}`)
            .limit(1);

          if (!sbError && sbData && sbData[0]) {
            const row = sbData[0];
            const directData: TenantPortalData = {
              code: row.code,
              propertyName: row.property_name || '',
              unitNumber: row.unit_number || '',
              unitType: row.unit_type || undefined,
              tenantName: row.tenant_name || '',
              tenantPhone: row.tenant_phone || undefined,
              tenantEmail: row.tenant_email || undefined,
              paymentInstructions: row.payment_instructions || undefined,
              paybillNumber: row.paybill_number || undefined,
              tillNumber: row.till_number || undefined,
              accountNumber: row.account_number || row.unit_number || '',
              currentBalance: Number(row.current_balance) || 0,
              invoices: row.invoices || [],
              createdAt: row.created_at,
              updatedAt: row.updated_at,
            };
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem(`apatma_portal_${token.toLowerCase()}`, JSON.stringify(directData));
                localStorage.setItem(`apatma_portal_${token}`, JSON.stringify(directData));
              } catch {}
            }
            applyPortalData(directData);
            return;
          }
        } catch (sbErr) {
          console.warn('Direct Supabase portal query fallback error:', sbErr);
        }
      }

      // 2. Offline client cache fallback only if network error occurred
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem(`apatma_portal_${token.toLowerCase()}`) || localStorage.getItem(`apatma_portal_${token}`);
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            if (parsed && parsed.invoices) {
              applyPortalData(parsed);
              return;
            }
          } catch {}
        }
      }

      // 3. Fallback: Check if it's a legacy base64 encoded token
      if (token.length > 15) {
        const legacy = decodeInvoiceToken(token);
        if (legacy) {
          let legacyPeriod = '2026-10';
          if (legacy.m) {
            const parts = legacy.m.split(' ');
            if (parts.length === 2) {
              const monthMap: Record<string, string> = {
                jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
                jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
              };
              const mNum = monthMap[parts[0].slice(0, 3).toLowerCase()] || '10';
              legacyPeriod = `${parts[1]}-${mNum}`;
            }
          }

          const actualInvoices = buildGeneratedInvoicesDataset({
            unitNumber: legacy.u,
            unitType: legacy.ut,
            rentAmount: legacy.items.find((i) => i.name.toLowerCase().includes('rent'))?.amount || legacy.billed - 500,
            garbageAmount: legacy.items.find((i) => i.name.toLowerCase().includes('garbage'))?.amount || 300,
            currentPeriod: legacyPeriod,
            currentMonthName: legacy.m,
            currentShortMonth: legacy.m,
            currentDueDate: legacy.due,
            currentInvoiceNumber: legacy.inv,
            currentMonthBilled: legacy.billed,
            currentMonthPaid: legacy.paid,
            currentMonthBalance: legacy.bal,
            currentPriorArrears: legacy.arr,
            currentLineItems: legacy.items.map((i) => ({ label: i.name, amount: i.amount, description: i.desc })),
          });

          const constructed: TenantPortalData = {
            code: token.slice(0, 5),
            propertyName: legacy.p,
            unitNumber: legacy.u,
            unitType: legacy.ut || undefined,
            tenantName: legacy.t,
            tenantPhone: legacy.phone,
            paymentInstructions: legacy.payInstructions,
            paybillNumber: legacy.paybill,
            accountNumber: legacy.accNumber || legacy.u,
            currentBalance: legacy.bal,
            invoices: actualInvoices,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          applyPortalData(constructed);
          return;
        }
      }

      setFetchError(true);
      setLoading(false);
    };

    loadPortal();

    // Live real-time sync with admin payments approval / rejection / deletion (throttled)
    let lastSyncTime = 0;
    const handleLiveSync = () => {
      const now = Date.now();
      if (now - lastSyncTime > 4000) {
        lastSyncTime = now;
        loadPortal();
      }
    };

    window.addEventListener('apatma_ledger_updated', handleLiveSync);

    let bc: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        bc = new BroadcastChannel('apatma_channel');
        bc.onmessage = (msg) => {
          if (msg.data?.type === 'PAYMENT_APPROVED' || msg.data?.type === 'PAYMENT_REJECTED') {
            handleLiveSync();
          }
        };
      } catch {}
    }

    return () => {
      window.removeEventListener('apatma_ledger_updated', handleLiveSync);
      if (bc) bc.close();
    };
  }, [token]);

  // Sync maintenance requests for this portal unit
  useEffect(() => {
    if (!portalData) return;
    const fetchTenantMaintenance = async () => {
      try {
        const allReqs = await getMaintenanceRequests(portalData.propertyId || null);
        const myReqs = allReqs.filter(
          (r) =>
            (portalData.unitNumber && r.unit_number.toLowerCase() === portalData.unitNumber.toLowerCase()) ||
            (portalData.tenantName && r.tenant_name.toLowerCase() === portalData.tenantName.toLowerCase())
        );
        setMaintRequests(myReqs);
      } catch {}
    };
    fetchTenantMaintenance();
    window.addEventListener('apatma_maintenance_changed', fetchTenantMaintenance);
    return () => {
      window.removeEventListener('apatma_maintenance_changed', fetchTenantMaintenance);
    };
  }, [portalData]);

  // Submit maintenance issue from portal
  const handleTenantSubmitMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintTitle.trim() || !maintDesc.trim()) return;

    try {
      setIsSubmittingMaint(true);
      const created = await saveMaintenanceRequest({
        property_id: portalData?.propertyId || 'default',
        unit_number: portalData?.unitNumber || 'Resident Unit',
        tenant_name: portalData?.tenantName || 'Resident',
        tenant_phone: portalData?.tenantPhone || '',
        title: maintTitle.trim(),
        description: maintDesc.trim(),
        category: maintCategory,
        priority: maintPriority,
        status: 'OPEN',
      });
      setMaintRequests((prev) => [created, ...prev]);
      setMaintTitle('');
      setMaintDesc('');
      setMaintSuccess(true);
      setTimeout(() => setMaintSuccess(false), 5000);
    } catch {
    } finally {
      setIsSubmittingMaint(false);
    }
  };

  const copyToClipboard = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  useEffect(() => {
    document.title = 'Apatma';
  }, []);

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = 'Apatma';
    window.print();
    document.title = prevTitle;
  };

  const handlePastedMessageChange = (text: string) => {
    setPastedMessage(text);
    if (!text.trim()) {
      setDetectedRef('');
      setDetectedAmount(null);
      return;
    }
    const parsed = parsePaymentMessage(text, portalData?.currentBalance);
    if (parsed.reference) {
      setDetectedRef(parsed.reference);
      setPayRef(parsed.reference);
    }
    if (parsed.amount) {
      setDetectedAmount(parsed.amount);
      setPayAmount(String(parsed.amount));
    }
    if (parsed.paymentMethod) {
      setPayMethod(parsed.paymentMethod);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          handlePastedMessageChange(text);
          return;
        }
      }
    } catch (e) {
      console.warn('Clipboard read error, focusing textarea instead:', e);
    }
    const el = document.getElementById('payment-sms-textarea');
    el?.focus();
  };

  // Submit payment confirmation message for landlord review & approval (Fast & Instant Optimistic UI)
  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pastedMessage.trim()) {
      setPayError('Please paste your payment confirmation SMS message.');
      return;
    }

    const amt = detectedAmount || parseFloat(payAmount) || (portalData?.currentBalance && portalData.currentBalance > 0 ? portalData.currentBalance : 0);
    const refCode = detectedRef || payRef.trim().toUpperCase() || `SMS-${Date.now().toString().slice(-6)}`;

    // 1. Instant optimistic confirmation — never block user with server latency
    const pendingRecord = {
      reference: refCode,
      amount: amt,
      date: new Date().toISOString(),
      paymentMethod: payMethod || 'MPESA',
      rawMessage: pastedMessage.trim(),
    };
    setPendingSubmission(pendingRecord);
    setPaySubmitted(true);
    setSubmittingPay(false);
    setPayError(null);

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(`apatma_pending_sub_${token.toLowerCase()}`, JSON.stringify(pendingRecord));
        localStorage.setItem(`apatma_pending_msg_${token.toLowerCase()}`, pastedMessage.trim());
        localStorage.setItem('apatma_last_payment_event', Date.now().toString());
        window.dispatchEvent(new Event('apatma_payment_submitted'));
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('apatma_channel');
          bc.postMessage({ type: 'PAYMENT_SUBMITTED', token, reference: refCode });
          bc.close();
        }
      } catch {}
    }

    setPortalData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        pendingPaymentsCount: (prev.pendingPaymentsCount || 0) + 1,
      };
    });

    // 2. Persist to server in background with pre-resolved IDs
    try {
      fetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit-payment',
          code: token,
          unitNumber: portalData?.unitNumber,
          unitId: portalData?.unitId,
          tenantName: portalData?.tenantName,
          tenantId: portalData?.tenantId,
          propertyId: portalData?.propertyId,
          rawMessage: pastedMessage.trim(),
          reference: refCode,
          amount: amt,
          paymentMethod: payMethod || 'MPESA',
        }),
      }).catch((err) => {
        console.warn('Background payment submit error:', err);
      });
    } catch (err) {
      console.warn('Direct submit error:', err);
    }
  };

  // Clean Property Name (never fallbacks to APATMA)
  const displayPropertyName = useMemo(() => {
    const raw = (portalData?.propertyName || '').trim();
    if (!raw || /^apartment\s*management$/i.test(raw) || /apatma/i.test(raw)) {
      return portalData?.unitNumber ? `UNIT ${portalData.unitNumber}` : 'PROPERTY';
    }
    return raw.toUpperCase();
  }, [portalData?.propertyName, portalData?.unitNumber]);

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    if (!portalData?.invoices) return [];
    const now = new Date();
    const currentCalendarPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const moveInPeriod = portalData.tenantMoveInDate ? portalData.tenantMoveInDate.slice(0, 7) : null;

    const baseList = portalData.invoices.filter((inv) => {
      if (inv.period && inv.period > currentCalendarPeriod) return false;
      if (moveInPeriod && inv.period && inv.period < moveInPeriod) return false;
      return true;
    });

    if (filterTab === 'UNPAID') return baseList.filter((inv) => inv.balance > 0);
    if (filterTab === 'PAID') return baseList.filter((inv) => inv.balance <= 0);
    return baseList;
  }, [portalData, filterTab]);

  // Navigate between invoices in sheet view
  const currentInvoiceIndex = useMemo(() => {
    if (!selectedInvoice || !portalData?.invoices) return -1;
    return portalData.invoices.findIndex((i) => i.invoiceNumber === selectedInvoice.invoiceNumber);
  }, [selectedInvoice, portalData]);

  const handlePrevInvoice = () => {
    if (!portalData?.invoices || currentInvoiceIndex <= 0) return;
    setSelectedInvoice(portalData.invoices[currentInvoiceIndex - 1]);
  };

  const handleNextInvoice = () => {
    if (!portalData?.invoices || currentInvoiceIndex >= portalData.invoices.length - 1) return;
    setSelectedInvoice(portalData.invoices[currentInvoiceIndex + 1]);
  };

  if (loading && !portalData) {
    return (
      <div className="min-h-screen bg-[#111c44] text-white flex flex-col items-center justify-center space-y-4 relative overflow-hidden select-none">
        <LoginBackgroundArtwork fixed={true} muted={true} />
        <div className="relative z-10 flex flex-col items-center space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-white" />
          <p className="text-xs font-bold uppercase tracking-wider text-slate-300">Loading Tenant Portal...</p>
        </div>
      </div>
    );
  }

  if (fetchError && !portalData) {
    return (
      <div className="min-h-screen bg-[#111c44] text-white flex items-center justify-center p-4 relative overflow-hidden select-none">
        <LoginBackgroundArtwork fixed={true} muted={true} />
        <div className="relative z-10 max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 flex items-center justify-center mx-auto shadow-xs">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
            Invoice Link Expired or Not Found
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            This invoice link may be incomplete or out of date. Please request an updated link from your property management office.
          </p>
        </div>
      </div>
    );
  }

  if (!portalData) {
    return (
      <div className="min-h-screen bg-[#111c44] text-white flex flex-col items-center justify-center space-y-4 relative overflow-hidden select-none">
        <LoginBackgroundArtwork fixed={true} muted={true} />
        <div className="relative z-10 flex flex-col items-center space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-white" />
          <p className="text-xs font-bold uppercase tracking-wider text-slate-300">Loading Tenant Portal...</p>
        </div>
      </div>
    );
  }

  // -----------------------------------------------------------------------------------
  // VIEW 2: SINGLE INVOICE SHEET VIEW (Exact match to /invoices page format)
  // -----------------------------------------------------------------------------------
  if (selectedInvoice) {
    const inv = selectedInvoice;
    const positiveLineItems = (inv.lineItems || []).filter(
      (item) => (Number(item.amount) || 0) > 0 && !/prepaid credit applied|carried forward overpayment/i.test(item.description)
    );
    const subTotal = positiveLineItems.length > 0
      ? positiveLineItems.reduce((acc, item) => acc + (Number(item.amount) || 0), 0)
      : (Number(inv.billed) || 0);
    const arrearsAmount = inv.priorArrears || 0;
    const creditApplied = inv.creditApplied || 0;
    const invIdx = portalData.invoices?.findIndex((i) => i.period === inv.period);
    const prevMonthInv = invIdx !== undefined && invIdx >= 0 && invIdx < (portalData.invoices?.length || 0) - 1
      ? portalData.invoices[invIdx + 1]
      : null;
    const creditAmount = inv.credit !== undefined
      ? inv.credit
      : (prevMonthInv?.carriedCredit !== undefined
          ? prevMonthInv.carriedCredit
          : (creditApplied + (inv.carriedCredit || 0)));
    const totalPayable = Math.max(0, subTotal + arrearsAmount - creditApplied);
    const amountPaid = inv.paid || 0;
    const balanceDue = inv.balance !== undefined ? inv.balance : Math.max(0, totalPayable - amountPaid);
    const emptyRowsCount = Math.max(0, 5 - positiveLineItems.length);

    return (
      <div className="min-h-screen bg-[#111c44] text-slate-900 dark:text-white py-6 sm:py-10 px-3 sm:px-6 relative overflow-x-hidden print:p-0 print:bg-white select-none">
        <LoginBackgroundArtwork fixed={true} muted={true} />
        <div className="relative z-10 max-w-4xl mx-auto space-y-6">
          {/* Top Action & Navigation Toolbar - Styled with login page palette */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#e2e8f0] border border-slate-300/80 rounded-2xl p-3 sm:p-3.5 shadow-xl print:hidden text-slate-800">
            {/* Back to statement button */}
            <button
              type="button"
              onClick={() => setSelectedInvoice(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold uppercase tracking-wider shadow-xs transition-all active:scale-95 cursor-pointer"
              title="Return to statement overview"
            >
              <ArrowLeft className="w-4 h-4 text-slate-700" />
              <span>Statement</span>
              {portalData.invoices.length > 1 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700 font-mono font-bold">
                  {portalData.invoices.length}
                </span>
              )}
            </button>

            {/* Month Switcher (Segmented Pill) */}
            {portalData.invoices.length > 1 ? (
              <div className="inline-flex items-center rounded-xl bg-white p-1 border border-slate-300 text-xs shadow-xs">
                <button
                  type="button"
                  onClick={handlePrevInvoice}
                  disabled={currentInvoiceIndex <= 0}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Previous month"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-bold uppercase tracking-wider text-slate-800 px-2.5 text-xs whitespace-nowrap">
                  {inv.monthName}
                  <span className="ml-1.5 text-sky-600 font-medium text-[11px]">
                    ({currentInvoiceIndex + 1}/{portalData.invoices.length})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleNextInvoice}
                  disabled={currentInvoiceIndex >= portalData.invoices.length - 1}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Next month"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="text-xs font-bold uppercase tracking-wider text-slate-800 px-3 py-1.5 bg-white border border-slate-300 rounded-xl shadow-xs">
                {inv.monthName}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPayAmount(String(balanceDue > 0 ? balanceDue : inv.billed));
                  setPayError(null);
                  setShowPayModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1e293b] hover:bg-slate-900 text-white font-extrabold uppercase tracking-wider text-xs shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5 text-white" />
                <span>Submit Payment</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold uppercase tracking-wider text-xs shadow-xs transition-all active:scale-95 cursor-pointer"
                title="Print or download invoice as PDF"
              >
                <Printer className="w-3.5 h-3.5 text-slate-700" />
                <span>PDF</span>
              </button>
            </div>
          </div>

          {/* ------------------------------------------------------------- */}
          {/* OFFICIAL INVOICE SHEET CONTAINER */}
          {/* Exact match to the reference design on /invoices */}
          {/* Dotted blue border frame, outline INVOICE title, blue table header */}
          {/* ------------------------------------------------------------- */}
          <div className="flex justify-center print:m-0 print:p-0">
            <div
              id="printable-invoice-sheet"
              className="w-full max-w-3xl bg-white text-slate-900 p-6 sm:p-10 shadow-lg border-[2.5px] border-dotted border-blue-600 relative print:shadow-none print:m-0 print:w-full print:max-w-none print:border-[2px] print:border-dotted print:border-blue-600"
              style={{ minHeight: '1000px' }}
            >
              {/* 1. TOP HEADER: OUTLINE "INVOICE" TITLE & PAID IN FULL STAMP */}
              <div className="flex items-start justify-between mb-6">
                <svg className="w-full max-w-[280px] h-14" viewBox="0 0 280 60" fill="none">
                  <text
                    x="0"
                    y="46"
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="2.5"
                    fontSize="48"
                    fontWeight="900"
                    fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
                    letterSpacing="4"
                  >
                    INVOICE
                  </text>
                </svg>

                {/* Status Stamp on Top Right */}
                {balanceDue <= 0 ? (
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-800 border border-slate-300 font-bold text-xs uppercase tracking-wider shadow-2xs mt-1">
                    <CheckCircle2 className="w-4 h-4 text-slate-700" />
                    <span>PAID IN FULL</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white border border-slate-800 font-bold text-xs uppercase tracking-wider shadow-2xs mt-1">
                    <span>BALANCE DUE: {formatCurrency(balanceDue)}</span>
                  </div>
                )}
              </div>

              {/* 2. METADATA SECTION: Bill To | Property Details | Invoice Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-4 text-xs">
                {/* Left Column: Bill To */}
                <div>
                  <span className="font-bold text-slate-500 uppercase tracking-wider block mb-1 text-[11px]">
                    Bill To
                  </span>
                  <div className="space-y-1 text-slate-800">
                    <p className="font-bold text-[13px] text-slate-900">
                      {portalData.tenantName || 'Resident / Occupant'}
                    </p>
                    {portalData.tenantPhone ? (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-500">Phone:</span> {portalData.tenantPhone}
                      </p>
                    ) : null}
                    {portalData.tenantEmail ? (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-500">Email:</span> {portalData.tenantEmail}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Middle Column: Property Details */}
                <div>
                  <span className="font-bold text-slate-500 uppercase tracking-wider block mb-1 text-[11px]">
                    Property Details
                  </span>
                  <div className="space-y-1 text-slate-800">
                    <p className="font-bold text-[13px] text-slate-900">
                      {displayPropertyName}
                    </p>
                    <p>
                      <span className="font-medium text-slate-500">Unit:</span> <span className="font-semibold text-slate-800">{portalData.unitNumber}</span> {portalData.unitType ? `(${formatUnitTypeFull(portalData.unitType)})` : ''}
                    </p>
                    {portalData.companyAddress ? (
                      <p className="text-slate-600">{portalData.companyAddress}</p>
                    ) : null}
                    {portalData.companyPhone ? (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-500">Phone:</span> {portalData.companyPhone}
                      </p>
                    ) : null}
                    {portalData.companyEmail ? (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-500">Email:</span> {portalData.companyEmail}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Right Column: Invoice Details */}
                <div className="sm:text-right">
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900 text-[13px]">
                      Invoice No.{' '}
                      <span className="font-mono">{inv.invoiceNumber}</span>
                    </p>
                    <p className="text-slate-600">
                      Invoice date: <span className="font-medium text-slate-800">{formatDateDisplay(inv.invoiceDate)}</span>
                    </p>
                    <p className="pt-2">
                      <span className="font-medium text-slate-500">Due Date: </span>
                      <span className="font-semibold text-slate-900">{formatDateDisplay(inv.dueDate)}</span>
                    </p>
                    <p>
                      <span className="font-medium text-slate-500">Period: </span>
                      <span className="font-semibold text-slate-900">
                        {inv.shortMonth || inv.monthName}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Payment Terms note */}
              <div className="text-right text-[11px] text-slate-500 italic mb-4">
                Payment terms: Please pay on or before {formatDateDisplay(inv.dueDate)} (Grace period: 5 days).
              </div>

              {/* 3. LINE ITEMS TABLE (Clean, Beautiful & Minimal) */}
              <div className="mb-6">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 text-slate-700 font-bold text-xs border-b border-slate-200">
                        <th className="py-2.5 px-4 border-r border-slate-200/80 w-[50%] uppercase tracking-wider text-[11px] text-slate-600">Description</th>
                        <th className="py-2.5 px-4 border-r border-slate-200/80 w-[15%] text-center uppercase tracking-wider text-[11px] text-slate-600">Quantity</th>
                        <th className="py-2.5 px-4 border-r border-slate-200/80 w-[17%] text-right uppercase tracking-wider text-[11px] text-slate-600">Unit Price</th>
                        <th className="py-2.5 px-4 w-[18%] text-right uppercase tracking-wider text-[11px] text-slate-600">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="text-xs">
                      {positiveLineItems.map((item, idx) => (
                        <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                          <td className="py-2.5 px-4 border-r border-slate-100 font-medium text-slate-800">
                            {item.description.replace(/\s*[—–-]\s*Unit\s*[A-Za-z0-9_-]+/gi, '').trim()}
                          </td>
                          <td className="py-2.5 px-4 border-r border-slate-100 text-center text-slate-700">
                            {item.quantity}
                          </td>
                          <td className="py-2.5 px-4 border-r border-slate-100 text-right text-slate-700 font-mono">
                            {formatCurrency(item.unitPrice)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-slate-900 font-mono">
                            {formatCurrency(item.amount)}
                          </td>
                        </tr>
                      ))}

                      {/* Empty rows to complete the 5-row structured grid aesthetic */}
                      {Array.from({ length: emptyRowsCount }).map((_, i) => (
                        <tr key={`empty_${i}`} className="border-b border-slate-100 h-9 last:border-0">
                          <td className="py-2 px-4 border-r border-slate-100">&nbsp;</td>
                          <td className="py-2 px-4 border-r border-slate-100">&nbsp;</td>
                          <td className="py-2 px-4 border-r border-slate-100">&nbsp;</td>
                          <td className="py-2 px-4">&nbsp;</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 4. BOTTOM SECTION: Terms & Payment Info (Left) | Totals Box (Right) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start mb-8 text-xs">
                {/* Left Column: Payment Information & Terms (Clean, Beautiful & Minimal) */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs flex flex-col justify-between space-y-4 shadow-2xs">
                  {/* Payment Information */}
                  <div>
                    <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-2.5">
                      Payment Information
                    </h4>
                    
                    {portalData.paymentMethods && portalData.paymentMethods.length > 0 ? (
                      <div className="space-y-2.5 text-slate-700">
                        {portalData.paymentMethods.map((pm, idx) => {
                          const title =
                            pm.category === 'BANK'
                              ? 'Bank Transfer'
                              : pm.category === 'MPESA_PAYBILL'
                              ? (pm.name?.toLowerCase().includes('paybill') ? 'M-Pesa Paybill' : (pm.name || 'M-Pesa Paybill'))
                              : pm.category === 'MPESA_TILL'
                              ? (pm.name?.toLowerCase().includes('till') ? 'M-Pesa Till' : (pm.name || 'M-Pesa Till'))
                              : pm.category === 'MPESA_PHONE'
                              ? (pm.name?.toLowerCase().includes('phone') ? 'M-Pesa Phone' : (pm.name || 'M-Pesa Phone'))
                              : (pm.name || 'Payment Details');

                          return (
                            <div key={pm.id || idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                              <div className="pb-1 border-b border-slate-200 mb-1">
                                <span className="font-bold text-slate-900 text-[12px]">
                                  {title}
                                </span>
                              </div>

                              {pm.category === 'BANK' && (
                                <>
                                  <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                                    <span className="font-medium text-slate-500">Bank Name</span>
                                    <span className="font-bold text-slate-900">{pm.bankName || 'KCB'}</span>
                                  </div>
                                  {pm.businessNumber && (
                                    <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                                      <span className="font-medium text-slate-500">Paybill / Business No</span>
                                      <span className="font-mono font-bold text-slate-900">{pm.businessNumber}</span>
                                    </div>
                                  )}
                                  {pm.accountNumber && (
                                    <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                                      <span className="font-medium text-slate-500">Bank Account No</span>
                                      <span className="font-mono font-bold text-slate-900">{pm.accountNumber}</span>
                                    </div>
                                  )}
                                  {pm.accountName && (
                                    <div className="flex items-center justify-between py-0.5">
                                      <span className="font-medium text-slate-500">Account Name</span>
                                      <span className="font-bold text-slate-900">{pm.accountName}</span>
                                    </div>
                                  )}
                                </>
                              )}

                              {pm.category === 'MPESA_PAYBILL' && (
                                <>
                                  {pm.businessNumber && (
                                    <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                                      <span className="font-medium text-slate-500">Paybill Number</span>
                                      <span className="font-mono font-bold text-slate-900">{pm.businessNumber}</span>
                                    </div>
                                  )}
                                  {pm.accountName && (
                                    <div className="flex items-center justify-between py-0.5">
                                      <span className="font-medium text-slate-500">Account Name</span>
                                      <span className="font-bold text-slate-900">{pm.accountName}</span>
                                    </div>
                                  )}
                                </>
                              )}

                              {pm.category === 'MPESA_TILL' && (
                                <>
                                  {pm.businessNumber && (
                                    <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                                      <span className="font-medium text-slate-500">Till Number</span>
                                      <span className="font-mono font-bold text-slate-900">{pm.businessNumber}</span>
                                    </div>
                                  )}
                                  {pm.accountName && (
                                    <div className="flex items-center justify-between py-0.5">
                                      <span className="font-medium text-slate-500">Store / Till Name</span>
                                      <span className="font-bold text-slate-900">{pm.accountName}</span>
                                    </div>
                                  )}
                                </>
                              )}

                              {pm.category === 'MPESA_PHONE' && (
                                <>
                                  {pm.businessNumber && (
                                    <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                                      <span className="font-medium text-slate-500">Phone Number</span>
                                      <span className="font-mono font-bold text-slate-900">{pm.businessNumber}</span>
                                    </div>
                                  )}
                                  {pm.accountName && (
                                    <div className="flex items-center justify-between py-0.5">
                                      <span className="font-medium text-slate-500">Recipient Name</span>
                                      <span className="font-bold text-slate-900">{pm.accountName}</span>
                                    </div>
                                  )}
                                </>
                              )}

                              {pm.category === 'CUSTOM' && (
                                <>
                                  {pm.businessNumber && (
                                    <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                                      <span className="font-medium text-slate-500">Number / Code</span>
                                      <span className="font-mono font-bold text-slate-900">{pm.businessNumber}</span>
                                    </div>
                                  )}
                                  {pm.accountNumber && (
                                    <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                                      <span className="font-medium text-slate-500">Account</span>
                                      <span className="font-mono font-bold text-slate-900">{pm.accountNumber}</span>
                                    </div>
                                  )}
                                  {pm.accountName && (
                                    <div className="flex items-center justify-between py-0.5">
                                      <span className="font-medium text-slate-500">Account Name</span>
                                      <span className="font-bold text-slate-900">{pm.accountName}</span>
                                    </div>
                                  )}
                                </>
                              )}

                              {pm.instructions && (
                                <p className="text-[11px] text-slate-500 pt-1 italic border-t border-slate-200">
                                  {pm.instructions}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-slate-700">
                        <div className="pb-1 border-b border-slate-200 mb-1">
                          <span className="font-bold text-slate-900 text-[12px]">
                            {portalData.paymentInstructions?.toLowerCase().includes('bank')
                              ? 'Bank Transfer'
                              : portalData.tillNumber
                              ? 'M-Pesa Till'
                              : portalData.paybillNumber
                              ? 'M-Pesa Paybill'
                              : (displayPropertyName || 'Payment Details')}
                          </span>
                        </div>

                        {portalData.paymentInstructions?.toLowerCase().includes('bank') && (
                          <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                            <span className="font-medium text-slate-500">Bank Name</span>
                            <span className="font-bold text-slate-900">
                              {portalData.paymentInstructions?.match(/Bank \(([^)]+)\)/i)?.[1] || 'KCB'}
                            </span>
                          </div>
                        )}
                        {portalData.paybillNumber && (
                          <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                            <span className="font-medium text-slate-500">
                              {portalData.paymentInstructions?.toLowerCase().includes('bank') ? 'Paybill / Business No' : 'Paybill Number'}
                            </span>
                            <span className="font-mono font-bold text-slate-900">{portalData.paybillNumber}</span>
                          </div>
                        )}
                        {portalData.tillNumber && portalData.tillNumber !== portalData.paybillNumber && (
                          <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                            <span className="font-medium text-slate-500">Till Number</span>
                            <span className="font-mono font-bold text-slate-900">{portalData.tillNumber}</span>
                          </div>
                        )}
                        {portalData.accountNumber && portalData.accountNumber !== portalData.unitNumber && (
                          <div className="flex items-center justify-between py-0.5 border-b border-slate-100">
                            <span className="font-medium text-slate-500">
                              {portalData.paymentInstructions?.toLowerCase().includes('bank') ? 'Bank Account No' : 'Account Number'}
                            </span>
                            <span className="font-mono font-bold text-slate-900">{portalData.accountNumber}</span>
                          </div>
                        )}
                        {portalData.paymentInstructions && (
                          (() => {
                            const nameMatch = portalData.paymentInstructions.match(/\|\s*\(([^)]+)\)$/) || portalData.paymentInstructions.match(/\(([^)]+)\)$/);
                            if (nameMatch && nameMatch[1] && !/bank|account|paybill|till/i.test(nameMatch[1])) {
                              return (
                                <div className="flex items-center justify-between py-0.5">
                                  <span className="font-medium text-slate-500">Account Name</span>
                                  <span className="font-bold text-slate-900">{nameMatch[1]}</span>
                                </div>
                              );
                            }
                            return null;
                          })()
                        )}
                        {portalData.paymentInstructions &&
                          !/please contact.*management for payment instructions/i.test(portalData.paymentInstructions) &&
                          !portalData.paymentInstructions.startsWith('•') && (
                            <p className="text-[11px] text-slate-500 pt-1 italic border-t border-slate-200">
                              {portalData.paymentInstructions}
                            </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Terms & Conditions */}
                  <div className="pt-3 border-t border-slate-100">
                    <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1.5">
                      Terms & Conditions
                    </h4>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      Any remaining balance is payable on or before the due date. Unpaid rent past the grace period may attract penalty charges.
                    </p>
                  </div>

                  {/* Prepaid Credit Callout */}
                  {creditApplied > 0 && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-800 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Overpayment Credit Applied: </span>
                        <span>
                          {formatCurrency(creditApplied)} prepaid from prior overpayment has been factored into this bill.
                          {inv.carriedCredit && inv.carriedCredit > 0 ? ` Remaining credit balance: ${formatCurrency(inv.carriedCredit)}.` : ''}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Totals Summary (Clean, Beautiful & Minimal) */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
                  {/* SUB TOTAL */}
                  <div className="flex justify-between items-center py-2.5 px-4 border-b border-slate-100">
                    <span className="font-semibold text-slate-600">Sub Total</span>
                    <span className="font-mono font-bold text-slate-900">{formatCurrency(subTotal)}</span>
                  </div>

                  {/* PRIOR ARREARS */}
                  <div className="flex justify-between items-center py-2 px-4 border-b border-slate-100">
                    <span className="font-medium text-slate-500">Prior Arrears</span>
                    <span className={`font-mono font-medium ${arrearsAmount > 0 ? 'text-slate-900 font-semibold' : 'text-slate-600'}`}>
                      {formatCurrency(arrearsAmount)}
                    </span>
                  </div>

                  {/* CREDIT */}
                  <div className="flex justify-between items-center py-2 px-4 border-b border-slate-100">
                    <span className="font-medium text-slate-500">Credit</span>
                    <span className={`font-mono font-medium ${creditAmount > 0 ? 'text-slate-900 font-semibold' : 'text-slate-600'}`}>
                      {formatCurrency(creditAmount)}
                    </span>
                  </div>

                  {/* CREDIT APPLIED */}
                  <div className="flex justify-between items-center py-2 px-4 border-b border-slate-100">
                    <span className="font-medium text-slate-500">Credit Applied</span>
                    <span className={`font-mono font-medium ${creditApplied > 0 ? 'text-slate-900 font-semibold' : 'text-slate-600'}`}>
                      {creditApplied > 0 ? `-${formatCurrency(creditApplied)}` : formatCurrency(0)}
                    </span>
                  </div>

                  {/* TOTAL PAYABLE */}
                  <div className="flex justify-between items-center py-2.5 px-4 border-b border-slate-200">
                    <span className="font-bold text-slate-900">Total Payable</span>
                    <span className="font-mono font-bold text-slate-900">{formatCurrency(totalPayable)}</span>
                  </div>

                  {/* AMOUNT PAID */}
                  <div className="flex justify-between items-center py-2 px-4 border-b border-slate-200">
                    <span className="font-medium text-slate-600">Amount Paid</span>
                    <span className="font-mono font-bold text-slate-900">{formatCurrency(amountPaid)}</span>
                  </div>

                  {/* BALANCE DUE */}
                  <div className="flex justify-between items-center py-3 px-4 bg-slate-50/70">
                    <span className="font-black text-slate-900 uppercase tracking-wider text-[11px]">Balance Due</span>
                    <span className={`font-mono font-black text-sm text-slate-900`}>
                      {formatCurrency(balanceDue)}
                    </span>
                  </div>

                  {/* REMAINING CARRIED CREDIT (IF ANY) */}
                  {inv.carriedCredit !== undefined && inv.carriedCredit > 0 && (
                    <div className="flex justify-between items-center py-2 px-4 border-t border-slate-100 bg-slate-50">
                      <span className="font-semibold text-slate-800 text-[11px]">Carried Overpayment Credit</span>
                      <span className="font-mono font-bold text-slate-900">
                        +{formatCurrency(inv.carriedCredit)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* 5. FOOTER */}
              <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-slate-500">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-md bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
                    ▲
                  </div>
                  <span className="font-bold text-slate-900 text-sm tracking-tight">
                    {displayPropertyName}
                  </span>
                </div>

                <div className="text-slate-500 font-medium flex items-center gap-1.5">
                  <span>Generated by</span>
                  <div className="w-4 h-4 rounded-xs bg-white p-0.5 inline-flex items-center justify-center border border-slate-200">
                    <img src="/logo-centered.png" alt="Apatma" className="w-full h-full object-contain" />
                  </div>
                  <span className="font-bold text-slate-900">Apatma</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -----------------------------------------------------------------------------------
  // VIEW 1: TENANT PORTAL OVERVIEW & 12-MONTH INVOICES LIST (Past One Year)
  // -----------------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-[#111c44] text-white antialiased flex flex-col justify-between py-4 sm:py-8 px-3.5 sm:px-6 relative overflow-x-hidden print:p-0 print:bg-white select-none">
      <LoginBackgroundArtwork fixed={true} muted={true} />
      
      {/* Main Content Area */}
      <div className="relative z-10 max-w-xl mx-auto w-full space-y-4 flex-1 pb-8">
        {/* Top Brand Bar with Prominent Logo */}
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white p-1 flex items-center justify-center shadow-md border border-slate-200 shrink-0">
              <img src="/logo-tight.png" alt="Apatma Logo" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <span className="text-sm font-black tracking-wider text-white uppercase block truncate">
                {displayPropertyName}
              </span>
              <span className="text-[11px] font-medium text-slate-400 tracking-wide block">
                Resident Portal
              </span>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/10 text-[11px] text-slate-300 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-300" />
            <span>Verified</span>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* RESIDENT PROFILE STATEMENT CARD - Compact & Aesthetic for Mobile */}
        {/* ------------------------------------------------------------- */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-sm text-slate-800">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Official Statement
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5 truncate">
                {portalData.tenantName}
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
                Unit {portalData.unitNumber} {portalData.unitType ? `· ${portalData.unitType}` : ''} · {displayPropertyName}
              </p>
            </div>
          </div>

          {/* Integrated Balance & Action Row */}
          <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <div>
              {portalData.currentBalance > 0 ? (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Balance Due</span>
                  <span className="text-base sm:text-lg font-black text-slate-900 font-mono">
                    KSh <NumberTicker value={portalData.currentBalance} />
                  </span>
                </div>
              ) : portalData.carriedCredit && portalData.carriedCredit > 0 ? (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Prepaid Credit</span>
                  <span className="text-base sm:text-lg font-black text-emerald-700 font-mono">
                    +KSh <NumberTicker value={portalData.carriedCredit} />
                  </span>
                </div>
              ) : (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Account Status</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-700">All Invoices Paid</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setPayAmount(String(portalData.currentBalance > 0 ? portalData.currentBalance : ''));
                setPayError(null);
                setShowPayModal(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#1e293b] hover:bg-slate-900 text-white font-bold text-xs uppercase tracking-wider shadow-xs hover:shadow transition-all active:scale-95 cursor-pointer shrink-0"
              title="Submit proof of payment"
            >
              <CreditCard className="w-3.5 h-3.5 text-white" />
              <span>Submit Payment</span>
            </button>
          </div>
        </div>

        {/* PENDING PAYMENT CONFIRMATION NOTICE */}
        {Boolean(pendingSubmission || (Number(portalData?.pendingPaymentsCount) > 0)) && (
          <div className="p-3.5 rounded-xl bg-white border border-amber-300 text-xs text-slate-800 flex items-start justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0 mt-0.5">
                <Clock className="w-3.5 h-3.5" />
              </div>
              <div>
                <p className="font-bold text-slate-900">
                  Payment Verification Pending
                </p>
                <p className="text-slate-600 mt-0.5">
                  {pendingSubmission ? (
                    <>Reference <span className="font-mono font-bold text-slate-900">{pendingSubmission.reference}</span> for <span className="font-mono font-bold text-slate-900">{formatCurrency(pendingSubmission.amount)}</span> was received. Official receipt is recorded once confirmed.</>
                  ) : (
                    <>Payment message received and currently awaiting management confirmation.</>
                  )}
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold uppercase tracking-wider shrink-0">
              Pending
            </span>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* STREAMLINED TAB SWITCHER */}
        {/* ------------------------------------------------------------- */}
        <div className="w-full pt-1">
          <div className="grid grid-cols-3 p-1 rounded-xl bg-white/10 backdrop-blur-md border border-white/10 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('INVOICES')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === 'INVOICES'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Invoices</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  activeTab === 'INVOICES'
                    ? 'bg-slate-200 text-slate-800'
                    : 'bg-white/15 text-slate-300'
                }`}
              >
                {filteredInvoices.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('RECEIPTS')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === 'RECEIPTS'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Receipts</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  activeTab === 'RECEIPTS'
                    ? 'bg-slate-200 text-slate-800'
                    : 'bg-white/15 text-slate-300'
                }`}
              >
                {(portalData.receipts || []).length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('MAINTENANCE')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === 'MAINTENANCE'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Repairs</span>
              {maintRequests.length > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    activeTab === 'MAINTENANCE'
                      ? 'bg-slate-200 text-slate-800'
                      : 'bg-white/15 text-slate-300'
                  }`}
                >
                  {maintRequests.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* TAB CONTENT 1: INVOICES LIST */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'INVOICES' && (
          <div className="space-y-2 pt-0.5">
            {filteredInvoices.map((inv, idx) => {
              const isLatestMonth = idx === 0;
              const isPaid = inv.balance <= 0;
              const isPartial = !isPaid && (inv.paid > 0 || (inv.creditApplied || 0) > 0);

              return (
                <div
                  key={inv.invoiceNumber || idx}
                  onClick={() => setSelectedInvoice(inv)}
                  className="group bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl p-3 sm:p-3.5 transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 shadow-xs hover:shadow text-slate-800"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 border border-slate-200/80 flex items-center justify-center shrink-0 group-hover:bg-[#1e293b] group-hover:text-white transition-colors">
                      <Receipt className="w-4 h-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 text-sm tracking-tight truncate">
                          {inv.shortMonth || inv.monthName}
                        </span>
                        {isLatestMonth && (
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold shrink-0">
                            Latest
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                        Due {inv.dueDate}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="font-bold text-slate-900 text-sm font-mono whitespace-nowrap">
                        {formatCurrency(inv.billed)}
                      </div>
                      <div className="mt-0.5">
                        {isPaid ? (
                          <span className="inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.2 rounded">
                            {inv.creditApplied && inv.creditApplied > 0 && inv.paid === 0
                              ? 'Credit'
                              : 'Paid'}
                          </span>
                        ) : isPartial ? (
                          <span className="inline-block text-[10px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded">
                            Bal: {formatCurrency(inv.balance)}
                          </span>
                        ) : (
                          <span className="inline-block text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200/70 px-1.5 py-0.2 rounded">
                            Due
                          </span>
                        )}
                      </div>
                    </div>

                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 transition-colors shrink-0" />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB CONTENT 2: OFFICIAL PAYMENT RECEIPTS LIST */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'RECEIPTS' && (
          <div className="space-y-2 pt-0.5">
            {(!portalData.receipts || portalData.receipts.length === 0) ? (
              <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-center space-y-2.5 shadow-xs text-slate-800">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center mx-auto">
                  <Printer className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  No Payment Receipts Yet
                </h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  Receipts are automatically generated once payment submissions are verified by management.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPayAmount(String(portalData.currentBalance > 0 ? portalData.currentBalance : ''));
                    setPayError(null);
                    setShowPayModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1e293b] hover:bg-slate-900 text-white font-bold uppercase tracking-wider text-xs shadow-xs active:scale-95 transition-all cursor-pointer mt-1"
                >
                  <CreditCard className="w-3.5 h-3.5 text-white" />
                  <span>Submit Payment</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {portalData.receipts.map((rec) => (
                  <div
                    key={rec.id || rec.reference}
                    onClick={() => setSelectedReceipt(rec)}
                    className="group bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl p-3 sm:p-3.5 transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 shadow-xs hover:shadow text-slate-800"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0 group-hover:bg-[#1e293b] group-hover:text-white transition-colors">
                        <Receipt className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="font-mono font-bold text-slate-900 text-xs sm:text-sm tracking-tight truncate">
                          {rec.receiptNumber}
                        </div>
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span>{rec.formattedDateTime || rec.paymentDate}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className="font-bold text-slate-900 text-xs sm:text-sm font-mono whitespace-nowrap">
                          {formatCurrency(rec.amount)}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedReceipt(rec);
                        }}
                        className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
                        title="View official receipt"
                      >
                        <span className="text-[11px]">View</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB CONTENT 3: MAINTENANCE & REPAIRS */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'MAINTENANCE' && (
          <div className="space-y-4 pt-1">
            {/* SUBMIT NEW REPAIR TICKET CARD */}
            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 text-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <Wrench className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Report a Maintenance Issue</h3>
                  <p className="text-[11px] text-slate-500">Need something fixed in Unit {portalData?.unitNumber}? Let management know.</p>
                </div>
              </div>

              {maintSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Your maintenance request has been submitted to management.</span>
                </div>
              )}

              <form onSubmit={handleTenantSubmitMaintenance} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Issue Category
                    </label>
                    <select
                      value={maintCategory}
                      onChange={(e) => setMaintCategory(e.target.value as MaintenanceCategory)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-900"
                    >
                      <option value="PLUMBING">Plumbing & Water</option>
                      <option value="ELECTRICAL">Electrical & Lighting</option>
                      <option value="CARPENTRY">Doors, Windows & Locks</option>
                      <option value="APPLIANCE">Water Heater & Appliances</option>
                      <option value="PAINTING">Painting & Walls</option>
                      <option value="GENERAL">General Repairs</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Urgency
                    </label>
                    <select
                      value={maintPriority}
                      onChange={(e) => setMaintPriority(e.target.value as MaintenancePriority)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-900"
                    >
                      <option value="LOW">Low (Can wait a few days)</option>
                      <option value="MEDIUM">Medium (Needs attention soon)</option>
                      <option value="HIGH">High (Urgent)</option>
                      <option value="EMERGENCY">Emergency (Leak / Hazard)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    What is the issue?
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Bathroom shower mixer leaking or tap won't shut"
                    value={maintTitle}
                    onChange={(e) => setMaintTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Detailed Description
                  </label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Provide details about the issue and when our technician can access the unit..."
                    value={maintDesc}
                    onChange={(e) => setMaintDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-900 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingMaint}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmittingMaint ? 'Submitting...' : 'Submit Request to Office'}</span>
                </button>
              </form>
            </div>

            {/* PREVIOUS REPAIR REQUESTS FOR THIS UNIT */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider px-1">
                Your Unit's Work Orders ({maintRequests.length})
              </h4>

              {maintRequests.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white/5 border border-white/10 text-center text-slate-400 text-xs">
                  No repair requests recorded for your unit yet.
                </div>
              ) : (
                maintRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 text-slate-800 shadow-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 text-xs truncate">
                        {req.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          req.status === 'RESOLVED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : req.status === 'IN_PROGRESS'
                            ? 'bg-sky-50 text-sky-700 border border-sky-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {req.status.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 line-clamp-2">
                      {req.description}
                    </p>

                    <div className="pt-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span>Reported: {new Date(req.reported_at).toLocaleDateString()}</span>
                      {req.assigned_to && (
                        <span className="font-semibold text-slate-600">Fundi: {req.assigned_to}</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modern High-Contrast Footer Pinned to Bottom */}
      <footer className="relative z-10 w-full max-w-2xl mx-auto pt-8 pb-4 text-center mt-auto border-t border-white/10 space-y-2 print:hidden">
        <p className="font-semibold text-xs text-slate-300">
          <span className="font-bold text-white uppercase tracking-wide">{displayPropertyName}</span> · Resident Billing Portal
        </p>
        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
          <span>Powered by</span>
          <div className="w-5 h-5 rounded-md bg-white p-0.5 inline-flex items-center justify-center shadow-xs">
            <img src="/logo-centered.png" alt="Apatma" className="w-full h-full object-contain" />
          </div>
          <span className="font-bold text-white tracking-wide">Apatma</span>
        </div>
      </footer>

      {/* ------------------------------------------------------------- */}
      {/* SUBMIT PAYMENT MODAL */}
      {/* ------------------------------------------------------------- */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl p-5 sm:p-6 max-w-md w-full shadow-2xl relative space-y-4 text-slate-800">
            {/* Header with Title and Close Button */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#1e293b] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    Submit Payment
                  </h3>
                  <p className="text-xs text-slate-500 font-medium truncate">
                    Unit {portalData.unitNumber} · {portalData.tenantName}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {paySubmitted ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-3.5 shadow-xs">
                <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm sm:text-base">
                    Payment Details Submitted
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Your payment details have been forwarded to property management for confirmation.
                  </p>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200 text-left text-xs space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Reference:</span>
                    <span className="font-mono font-bold text-slate-900">
                      {detectedRef || payRef || 'Under Review'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Amount:</span>
                    <span className="font-mono font-bold text-slate-900">
                      {detectedAmount ? formatCurrency(detectedAmount) : (payAmount ? formatCurrency(parseFloat(payAmount)) : 'Awaiting confirmation')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Status:</span>
                    <span className="font-semibold text-amber-700 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>Pending Approval</span>
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 text-left">
                  Official receipt will automatically appear under Receipts once approved.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setShowPayModal(false);
                    setPaySubmitted(false);
                    setPastedMessage('');
                    setDetectedRef('');
                    setDetectedAmount(null);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#1e293b] hover:bg-slate-900 text-white text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitPayment} className="space-y-3.5">
                {payError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                    {payError}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Payment SMS or Text
                    </label>
                    <button
                      type="button"
                      onClick={handlePasteFromClipboard}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                    >
                      <Clipboard className="w-3 h-3 text-slate-500" />
                      <span>Paste</span>
                    </button>
                  </div>
                  <textarea
                    id="payment-sms-textarea"
                    rows={3}
                    value={pastedMessage}
                    onChange={(e) => handlePastedMessageChange(e.target.value)}
                    placeholder="Paste your M-Pesa or bank confirmation SMS here..."
                    required
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white focus:bg-white font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-400/20 resize-none transition-all shadow-2xs"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Paste raw SMS from M-Pesa or bank.
                  </p>
                </div>

                {/* Auto-extracted summary pill card */}
                {pastedMessage.trim().length > 0 && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 animate-fade-in">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-slate-600" />
                        Detected Details
                      </span>
                      <span className="text-[10px] uppercase font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded-md">
                        Auto-Extracted
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                          Reference
                        </span>
                        <span className="font-mono font-bold text-slate-900 truncate block mt-0.5">
                          {detectedRef || payRef || 'To be verified'}
                        </span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                          Amount
                        </span>
                        <span className="font-mono font-bold text-slate-900 truncate block mt-0.5">
                          {detectedAmount ? formatCurrency(detectedAmount) : (payAmount ? formatCurrency(parseFloat(payAmount)) : 'Pending review')}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPayModal(false);
                      setPastedMessage('');
                      setPayError(null);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPay || !pastedMessage.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#1e293b] hover:bg-slate-900 text-white text-xs font-bold shadow-xs hover:shadow transition-all active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submittingPay ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-white" />
                    )}
                    <span>Submit Payment</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Tactile Receipt Printer Modal */}
      {selectedReceipt && (
        <ReceiptViewModal
          receipt={{
            ...selectedReceipt,
            propertyName: (selectedReceipt.propertyName && !/apatma/i.test(selectedReceipt.propertyName))
              ? selectedReceipt.propertyName
              : (displayPropertyName || portalData?.propertyName || ''),
          }}
          isOpen={!!selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
        />
      )}
    </div>
  );
}
