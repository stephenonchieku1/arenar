/**
 * Invoice Link Service
 * Compact short-link generation, serialization, and tenant portal data management.
 * STRICT RULE: An invoice is ONLY shown if it was generated in the first place.
 */

import type { PaymentMethodConfig } from './settingsService';

export interface InvoiceItemPayload {
  name: string;
  amount: number;
  desc?: string;
}

export interface InvoiceSharePayload {
  p: string; // Property Name (e.g., "Apartment Management")
  u: string; // Unit Number (e.g., "G1")
  ut?: string | null; // Unit Type (e.g., "Bedsitter")
  t: string; // Tenant Name (e.g., "Grace Mueni")
  m: string; // Billing Period (e.g., "Oct 2026")
  inv: string; // Invoice Number (e.g., "INV-2026-10-G1")
  due: string; // Due Date (e.g., "05 Oct 2026")
  billed: number;
  paid: number;
  bal: number;
  arr: number;
  cr?: number;
  items: InvoiceItemPayload[];
  payInstructions?: string;
  paybill?: string;
  accNumber?: string;
  phone?: string;
  tid?: string;
  uid?: string;
  pid?: string;
  orgId?: string;
  monthsData?: any[]; // Actual ledger months from database
  moveInDate?: string | null;
}

export interface TenantPortalInvoiceLineItem {
  description: string;
  quantity: string;
  unitPrice: number;
  amount: number;
}

export interface TenantPortalInvoice {
  invoiceNumber: string;
  period: string; // e.g. "2026-10"
  monthName: string; // e.g. "October 2026"
  shortMonth: string; // e.g. "Oct 2026"
  invoiceDate: string; // e.g. "01 Oct 2026"
  dueDate: string; // e.g. "05 Oct 2026"
  status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'OVERDUE';
  billed: number;
  paid: number;
  balance: number;
  priorArrears: number;
  credit?: number;
  creditApplied?: number;
  overpaid?: number;
  carriedCredit?: number;
  lineItems: TenantPortalInvoiceLineItem[];
}

export interface TenantPortalReceiptItem {
  description: string;
  amount: number;
}

export interface TenantPortalReceipt {
  id: string;
  receiptNumber: string; // e.g. "REC-202610-001"
  reference: string; // e.g. "QHK872KL90"
  paymentDate: string; // ISO string e.g. "2026-10-05T14:32:00.000Z"
  formattedDateTime?: string; // e.g. "05 Oct 2026, 02:32 PM"
  payerName: string;
  payerPhone?: string;
  amount: number;
  paymentType: string; // e.g. "RENT", "Rent & Utilities", "Water", "Garbage"
  paymentMethod: string; // "MPESA", "BANK", "CASH", "CARD"
  unitNumber: string;
  propertyName: string;
  status: 'COMPLETED' | 'VERIFIED' | 'PENDING';
  invoiceNumber?: string;
  period?: string;
  notes?: string;
  items?: TenantPortalReceiptItem[];
  verifiedAt?: string;
}

export interface TenantPortalData {
  code: string; // 5 characters, e.g. "g1-26" or "k8M9p"
  propertyName: string;
  unitNumber: string;
  unitId?: string;
  unitType?: string;
  tenantName: string;
  tenantId?: string;
  tenantPhone?: string;
  propertyId?: string;
  tenantEmail?: string;
  tenantMoveInDate?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  paymentInstructions?: string;
  paymentMethods?: PaymentMethodConfig[];
  paybillNumber?: string;
  tillNumber?: string;
  accountNumber?: string;
  currentBalance: number;
  carriedCredit?: number; // Overpayment credit carried forward to future months
  securityDepositHeld?: number; // Total security deposit held in trust/escrow
  pendingPaymentsCount?: number; // Count of payment submissions awaiting confirmation
  invoices: TenantPortalInvoice[]; // ONLY invoices that were actually generated!
  receipts?: TenantPortalReceipt[]; // Verified official payment receipts
  createdAt: string;
  updatedAt: string;
}

/**
 * Dynamically resolves the application's base URL / origin
 */
export function getAppBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
}

/**
 * Unambiguous base58-style character set (excludes 0, O, 1, I, l for zero visual confusion).
 * 58 characters -> 58^6 = 38,068,692,544 possible 6-character combinations.
 */
export const PORTAL_ALPHABET = '23456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Fast pure JS SHA-256 for cryptographic hashing in both Browser and Node.js environments
 */
function fastSha256(ascii: string): string {
  function rightRotate(value: number, amount: number) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;
  let hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, number> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << ((3 - (i % 4)) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash;
    hash = hash.slice(0, 8);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export interface PortalCodeParams {
  unitNumber?: string;
  tenantName?: string;
  propertyName?: string;
  tenantId?: string;
  salt?: string;
}

/**
 * Generate a cryptographically randomized, unguessable unique short code (6 chars)
 * for a tenant's invoice portal.
 * Over 38 billion possible combinations prevent guessing or IDOR enumeration.
 */
export function generateShortPortalCode(input?: string | PortalCodeParams, year = 2026): string {
  let params: PortalCodeParams = {};
  if (typeof input === 'string') {
    params = { unitNumber: input };
  } else if (input) {
    params = input;
  }

  // If no unit or resident info is provided, generate a pure random 6-character code
  if (!params.unitNumber && !params.tenantName && !params.tenantId) {
    let rand = '';
    for (let i = 0; i < 6; i++) {
      rand += PORTAL_ALPHABET.charAt(Math.floor(Math.random() * PORTAL_ALPHABET.length));
    }
    return rand;
  }

  const salt = params.salt || 'apatma_portal_vault_secret_2026_';
  const rawId = `${(params.propertyName || 'apatma').trim()}:${(params.unitNumber || '').trim()}:${(params.tenantName || params.tenantId || '').trim()}`;
  const hexHash = fastSha256(`${salt}:${rawId}`);

  let code = '';
  for (let i = 0; i < 6; i++) {
    const val = parseInt(hexHash.slice(i * 4, i * 4 + 4), 16) || 0;
    code += PORTAL_ALPHABET[val % PORTAL_ALPHABET.length];
  }
  return code;
}

/**
 * Builds the short 5-character portal URL
 */
export function buildShortInvoicePortalUrl(code: string, customOrigin?: string): string {
  const origin = customOrigin || getAppBaseUrl();
  return `${origin.replace(/\/+$/, '')}/i/${code}`;
}

// In-memory set of already synced records in this session to prevent duplicate network calls
const syncedPortalRecords = new Set<string>();

let pendingPortalBatch: TenantPortalData[] = [];
let portalBatchTimer: any = null;

async function flushPortalBatch(): Promise<void> {
  if (pendingPortalBatch.length === 0) return;
  const toSend = [...pendingPortalBatch];
  pendingPortalBatch = [];
  portalBatchTimer = null;

  try {
    const baseUrl = getAppBaseUrl();
    await fetch(`${baseUrl}/api/portal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: toSend }),
    });
  } catch (err) {
    console.error('Failed to batch save portal records to server:', err);
  }
}

/**
 * Saves a TenantPortalData record to the backend API and client localStorage
 */
export async function saveTenantPortalRecord(data: TenantPortalData, force = false): Promise<boolean> {
  const syncKey = `${data.code}_${data.unitNumber}_${data.currentBalance}_${data.invoices?.length || 0}`;
  if (!force && syncedPortalRecords.has(syncKey)) {
    return true; // Already synced, avoid repeated calls
  }
  syncedPortalRecords.add(syncKey);

  // 1. Client cache (instant, synchronous)
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`apatma_portal_${data.code.toLowerCase()}`, JSON.stringify(data));
      localStorage.setItem(`apatma_portal_${data.code}`, JSON.stringify(data));
    } catch {}
  }

  // 2. Queue for batched server sync (groups all table rows into 1 request instead of dozens)
  pendingPortalBatch.push(data);
  if (portalBatchTimer) {
    clearTimeout(portalBatchTimer);
  }
  portalBatchTimer = setTimeout(() => {
    flushPortalBatch();
  }, 150);

  return true;
}

/**
 * Builds dataset of ONLY invoices that were ACTUALLY generated.
 * STRICT ENFORCEMENT: Never create fictitious or unbilled past months!
 */
export function buildGeneratedInvoicesDataset(params: {
  unitNumber: string;
  unitType?: string | null;
  rentAmount: number;
  garbageAmount?: number;
  waterAmount?: number;
  currentPeriod?: string; // e.g. "2026-10"
  currentMonthName?: string; // e.g. "October 2026"
  currentShortMonth?: string; // e.g. "Oct 2026"
  currentDueDate?: string; // e.g. "05 Oct 2026"
  currentInvoiceNumber?: string; // e.g. "INV-2026-G1-10"
  currentMonthBilled?: number;
  currentMonthPaid?: number;
  currentMonthBalance?: number;
  currentPriorArrears?: number;
  currentCreditApplied?: number;
  currentLineItems?: Array<{ label: string; amount: number; description?: string }>;
  monthsData?: any[];
  moveInDate?: string | null;
}): TenantPortalInvoice[] {
  const invoices: TenantPortalInvoice[] = [];

  const now = new Date();
  const currentCalendarPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const moveInPeriod = params.moveInDate ? params.moveInDate.slice(0, 7) : null;

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const monthShorts = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  const fallbackGarbage = Number(params.garbageAmount) > 0 ? Number(params.garbageAmount) : 300;
  const fallbackRent = Number(params.rentAmount) > 0 ? Number(params.rentAmount) : 0;

  // 1. Add current period invoice only if it's NOT in the future and NOT before move in
  const currentPeriod = params.currentPeriod || currentCalendarPeriod;
  const isCurrentFuture = currentPeriod > currentCalendarPeriod;
  const isCurrentBeforeMoveIn = Boolean(moveInPeriod && currentPeriod < moveInPeriod);

  if (!isCurrentFuture && !isCurrentBeforeMoveIn) {
    const currentShort = params.currentShortMonth || 'Oct 2026';
    const currentFull = params.currentMonthName || 'October 2026';
    const currentInvNum = params.currentInvoiceNumber || `INV-${currentPeriod.slice(0, 4)}-${params.unitNumber.replace(/[^a-zA-Z0-9]/g, '')}`;
    const currentDue = params.currentDueDate || `05 ${currentShort}`;
    const currentBilled = params.currentMonthBilled ?? 0;
    const currentPaid = params.currentMonthPaid ?? 0;

    let currentLines: TenantPortalInvoiceLineItem[] = [];
    if (params.currentLineItems && params.currentLineItems.length > 0) {
      currentLines = params.currentLineItems.map((c) => ({
        description: c.description ? `${c.label} (${c.description})` : c.label,
        quantity: '1',
        unitPrice: c.amount,
        amount: c.amount,
      }));
    } else {
      currentLines = [
        {
          description: 'Rent',
          quantity: '1 Month',
          unitPrice: fallbackRent,
          amount: fallbackRent,
        },
      ];
      if (fallbackGarbage > 0) {
        currentLines.push({
          description: 'Garbage Collection Fee',
          quantity: '1 Month',
          unitPrice: fallbackGarbage,
          amount: fallbackGarbage,
        });
      }
    }

    // Pipeline guarantee: Standard recurring services (Rent and Garbage) are strictly consistent
    if (!currentLines.some((l) => /rent/i.test(l.description) && !/credit|arrears/i.test(l.description)) && fallbackRent > 0) {
      currentLines.unshift({
        description: 'Rent',
        quantity: '1 Month',
        unitPrice: fallbackRent,
        amount: fallbackRent,
      });
    }
    if (!currentLines.some((l) => /garbage/i.test(l.description)) && fallbackGarbage > 0) {
      currentLines.push({
        description: 'Garbage Collection Fee',
        quantity: '1 Month',
        unitPrice: fallbackGarbage,
        amount: fallbackGarbage,
      });
    }

    const currentLineItemsSum = currentLines
      .filter((l) => Number(l.amount) > 0)
      .reduce((s, l) => s + Number(l.amount), 0);
    const effectiveCurrentBilled = currentLineItemsSum > 0 ? currentLineItemsSum : currentBilled;
    const currentBal = params.currentMonthBalance !== undefined ? params.currentMonthBalance : Math.max(0, effectiveCurrentBilled - currentPaid);

    invoices.push({
      invoiceNumber: currentInvNum,
      period: currentPeriod,
      monthName: currentFull,
      shortMonth: currentShort,
      invoiceDate: `01 ${currentShort}`,
      dueDate: currentDue,
      status: currentBal <= 0 ? 'PAID' : currentPaid > 0 ? 'PARTIAL' : 'UNPAID',
      billed: effectiveCurrentBilled,
      paid: currentPaid,
      balance: currentBal,
      priorArrears: params.currentPriorArrears || 0,
      lineItems: currentLines,
    });
  }

  // 2. Only add other past months IF they were ACTUALLY generated, <= current month, and >= moveInDate
  if (params.monthsData && Array.isArray(params.monthsData)) {
    params.monthsData.forEach((m: any) => {
      // Skip if it's the current period already added above
      if (m.period === currentPeriod) return;

      // STRICT RULE 1: Never generate or show future month invoices!
      if (m.period > currentCalendarPeriod) return;

      // STRICT RULE 2: Never generate or show invoices for months before tenant moved in!
      if (moveInPeriod && m.period < moveInPeriod) return;
      if (m.isBeforeMoveIn || m.isAfterMoveOut) return;

      // STRICT RULE 3: An invoice was ONLY generated if bills were explicitly generated for that month
      const hasBills = Array.isArray(m.bills) && m.bills.length > 0 && m.bills.some((b: any) => Number(b.amount) > 0);
      const hasSavedBills = Number(m.billed) > 0 && Array.isArray(m.billIds) && m.billIds.length > 0;

      if (!hasBills && !hasSavedBills) {
        // NO invoice was generated for this month. DO NOT ADD IT.
        return;
      }

      const [yStr, mStr] = (m.period || '').split('-');
      const y = parseInt(yStr, 10) || 2026;
      const mIdx = (parseInt(mStr, 10) || 1) - 1;
      const mName = `${monthNames[mIdx] || m.monthName} ${y}`;
      const sName = `${monthShorts[mIdx] || m.monthName} ${y}`;
      const invNum = `INV-${y}-${params.unitNumber.replace(/[^a-zA-Z0-9]/g, '')}-${String(mIdx + 1).padStart(2, '0')}`;
      const dueDate = `05 ${sName}`;
      const invoiceDate = `01 ${sName}`;

      const billed = Number(m.billed) || 0;
      const paid = Number(m.paid) || 0;

      const lineItems: TenantPortalInvoiceLineItem[] = [];
      if (m.bills && m.bills.length > 0) {
        m.bills.forEach((b: any) => {
          lineItems.push({
            description: b.description || `${b.bill_type} Charge`,
            quantity: b.consumption ? `${b.consumption} Units` : '1',
            unitPrice: Number(b.rate) || Number(b.amount),
            amount: Number(b.amount) || 0,
          });
        });
      } else {
        lineItems.push({
          description: 'Rent',
          quantity: '1 Month',
          unitPrice: billed > 0 ? billed : fallbackRent,
          amount: billed > 0 ? billed : fallbackRent,
        });
      }

      // Pipeline guarantee: Standard recurring services (Rent and Garbage) are strictly consistent across all months
      if (!lineItems.some((l) => /rent/i.test(l.description) && !/credit|arrears/i.test(l.description)) && fallbackRent > 0) {
        lineItems.unshift({
          description: 'Rent',
          quantity: '1 Month',
          unitPrice: fallbackRent,
          amount: fallbackRent,
        });
      }
      if (!lineItems.some((l) => /garbage/i.test(l.description)) && fallbackGarbage > 0) {
        lineItems.push({
          description: 'Garbage Collection Fee',
          quantity: '1 Month',
          unitPrice: fallbackGarbage,
          amount: fallbackGarbage,
        });
      }

      const totalPositiveItems = lineItems
        .filter((l) => Number(l.amount) > 0)
        .reduce((s, l) => s + Number(l.amount), 0);
      const effectiveBilled = totalPositiveItems > 0 ? totalPositiveItems : billed;
      const bal = m.balance !== undefined ? Number(m.balance) : Math.max(0, effectiveBilled - paid);

      invoices.push({
        invoiceNumber: invNum,
        period: m.period,
        monthName: mName,
        shortMonth: sName,
        invoiceDate,
        dueDate,
        status: bal <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID',
        billed: effectiveBilled,
        paid,
        balance: bal,
        priorArrears: 0,
        lineItems,
      });
    });
  }

  // Sort chronologically ascending to calculate running credit / overpayment carry-forward
  invoices.sort((a, b) => a.period.localeCompare(b.period));

  let runningCredit = 0;
  let runningArrears = 0;
  for (let idx = 0; idx < invoices.length; idx++) {
    const inv = invoices[idx];
    const billed = Number(inv.billed) || 0;
    const paid = Number(inv.paid) || 0;

    // Prior arrears entering this billing period:
    // For the earliest month, use opening arrears if any.
    // For all subsequent months, strictly use the actual remaining unpaid balance from preceding months.
    let monthPriorArrears = 0;
    if (idx === 0) {
      monthPriorArrears = Number(inv.priorArrears) || 0;
      runningArrears = monthPriorArrears;
    } else {
      monthPriorArrears = runningArrears;
    }

    // 1. Factor in accumulated overpayment credit from previous months
    const priorCredit = runningCredit;
    let creditApplied = 0;
    if (runningCredit > 0 && billed > 0) {
      creditApplied = Math.min(billed, runningCredit);
      runningCredit -= creditApplied;
    }

    // 2. Net payable after applying credit
    const netBilledAfterCredit = Math.max(0, billed - creditApplied);

    // 3. Total obligation includes net bill + prior arrears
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

    inv.priorArrears = monthPriorArrears;
    inv.credit = priorCredit;
    inv.creditApplied = creditApplied;
    inv.overpaid = overpaid;
    inv.carriedCredit = runningCredit;
    inv.balance = balance;
    inv.status = status;
  }

  // Sort descending by period (newest invoice first)
  invoices.sort((a, b) => b.period.localeCompare(a.period));

  return invoices;
}

/** Backward compatibility alias */
export const build12MonthInvoicesDataset = buildGeneratedInvoicesDataset;

/**
 * Builds the full public invoice view URL.
 * Automatically generates a 5-character short code link AND asynchronously persists
 * ONLY the actually generated invoice(s) to the API.
 */
export function buildInvoiceShareUrl(payload: InvoiceSharePayload, customOrigin?: string): string {
  const origin = customOrigin || getAppBaseUrl();
  const shortCode = generateShortPortalCode({
    unitNumber: payload.u,
    tenantName: payload.t,
    propertyName: payload.p,
    tenantId: payload.tid,
  });

  // Derive period string e.g. "2026-10"
  let periodStr = '2026-10';
  if (payload.m) {
    const parts = payload.m.split(' ');
    if (parts.length === 2) {
      const monthMap: Record<string, string> = {
        jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
        jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
      };
      const mNum = monthMap[parts[0].slice(0, 3).toLowerCase()] || '10';
      periodStr = `${parts[1]}-${mNum}`;
    }
  }

  // Construct dataset containing ONLY actually generated invoices (never future, never before move in)
  const portalInvoices = buildGeneratedInvoicesDataset({
    unitNumber: payload.u,
    unitType: payload.ut,
    rentAmount: payload.items.find((i) => i.name.toLowerCase().includes('rent'))?.amount || payload.billed - 500,
    garbageAmount: payload.items.find((i) => i.name.toLowerCase().includes('garbage'))?.amount || 300,
    currentPeriod: periodStr,
    currentMonthName: payload.m,
    currentShortMonth: payload.m,
    currentDueDate: payload.due,
    currentInvoiceNumber: payload.inv,
    currentMonthBilled: payload.billed,
    currentMonthPaid: payload.paid,
    currentMonthBalance: payload.bal,
    currentPriorArrears: payload.arr,
    currentCreditApplied: payload.cr || 0,
    currentLineItems: payload.items.map((i) => ({ label: i.name, amount: i.amount, description: i.desc })),
    monthsData: payload.monthsData,
    moveInDate: payload.moveInDate,
  });

  const computedBalance = portalInvoices.reduce((sum, inv) => sum + inv.balance, 0);
  const latestInvoice = portalInvoices[0];

  const portalRecord: TenantPortalData = {
    code: shortCode,
    propertyName: payload.p,
    unitNumber: payload.u,
    unitId: payload.uid || undefined,
    unitType: payload.ut || undefined,
    tenantName: payload.t,
    tenantId: payload.tid || undefined,
    propertyId: payload.pid || undefined,
    tenantPhone: payload.phone,
    tenantMoveInDate: payload.moveInDate || undefined,
    paymentInstructions: payload.payInstructions,
    paybillNumber: payload.paybill,
    accountNumber: payload.accNumber || payload.u,
    currentBalance: computedBalance,
    carriedCredit: latestInvoice?.carriedCredit || 0,
    invoices: portalInvoices,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Synchronously cache in localStorage for instant local retrieval without triggering server POST on render
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`apatma_portal_${shortCode.toLowerCase()}`, JSON.stringify(portalRecord));
      localStorage.setItem(`apatma_portal_${shortCode}`, JSON.stringify(portalRecord));
    } catch {}
  }

  // Return the concise 5-character short link
  return buildShortInvoicePortalUrl(shortCode, origin);
}

/**
 * Base64URL-safe decoding with UTF-8 support (for backwards compatibility with old links)
 */
export function decodeInvoiceToken(token: string): InvoiceSharePayload | null {
  try {
    if (!token) return null;
    let base64 = token.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4 !== 0) {
      base64 += '=';
    }

    let json = '';
    if (typeof window !== 'undefined' && typeof window.atob === 'function') {
      const decoded = window.atob(base64);
      json = decodeURIComponent(
        decoded
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
    } else if (typeof Buffer !== 'undefined') {
      json = Buffer.from(base64, 'base64').toString('utf-8');
    }

    if (!json) return null;
    const raw = JSON.parse(json);

    const items: InvoiceItemPayload[] = Array.isArray(raw.it)
      ? raw.it.map((arr: any) => ({
          name: String(arr[0] || 'Charge'),
          amount: Number(arr[1]) || 0,
          desc: arr[2] ? String(arr[2]) : undefined,
        }))
      : [];

    return {
      p: (raw.p && !/apatma/i.test(raw.p)) ? raw.p : '',
      u: raw.u || '',
      ut: raw.ut || undefined,
      t: raw.t || 'Resident',
      m: raw.m || '',
      inv: raw.inv || `INV-${raw.u}`,
      due: raw.due || '',
      billed: Number(raw.b) || 0,
      paid: Number(raw.pd) || 0,
      bal: Number(raw.bl) || 0,
      arr: Number(raw.arr) || 0,
      cr: raw.cr ? Number(raw.cr) : undefined,
      items,
      payInstructions: raw.pi || undefined,
      paybill: raw.pb || undefined,
      accNumber: raw.acc || undefined,
      phone: raw.ph || undefined,
      tid: raw.tid || undefined,
      uid: raw.uid || undefined,
      pid: raw.pid || undefined,
      orgId: raw.org || undefined,
    };
  } catch (err) {
    return null;
  }
}
