import { createClient } from '@supabase/supabase-js';
import type {
  TenantPortalData,
  TenantPortalInvoice,
  TenantPortalInvoiceLineItem,
  TenantPortalReceipt,
} from './invoiceLinkService';
import { PaymentMethodConfig, formatPaymentMethodsText } from './settingsService';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://icjnbrqoplyygjqzuibd.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_4kjH6i9wpXvNjPyUJ5KGXQ_PRQn2d-7';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imljam5icnFvcGx5eWdqcXp1aWJkIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4ODc4NDg0NCwiZXhwIjoyMTA0MzYwODQ0fQ.1x6StLSU75W3ZJPb_orCSyVvwcEgfXmdpIxePRINw1k';

// Server-side admin client to bypass RLS when persisting public invoice portals
export const supabaseServer = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/**
 * Creates an authenticated Supabase client using the caller's JWT token if available.
 */
export function getSupabaseClient(token?: string) {
  if (token) {
    return createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}`,
        },
      },
    });
  }
  return supabaseServer;
}

/**
 * Merges existing invoices in the database with new incoming invoices.
 * Preserves past months and updates the current period without duplicates.
 */
export function mergeInvoicesList(existing: any[] = [], incoming: any[] = []): any[] {
  const map = new Map<string, any>();
  if (Array.isArray(existing)) {
    for (const inv of existing) {
      if (inv && inv.period) map.set(inv.period, inv);
    }
  }
  if (Array.isArray(incoming)) {
    for (const inv of incoming) {
      if (inv && inv.period) map.set(inv.period, inv);
    }
  }
  return Array.from(map.values()).sort((a, b) => (b.period || '').localeCompare(a.period || ''));
}

/**
 * Reconciles portal invoices with actual live payments in the payments table.
 * If live payments exist, dynamically updates paid, balance, status and currentBalance.
 */
export async function reconcilePortalRecordWithPayments(data: TenantPortalData): Promise<TenantPortalData> {
  if (!data || !data.invoices || data.invoices.length === 0) return data;

  try {
    let isModified = false;
    const unitNumber = (data.unitNumber || '').trim();
    const tenantName = (data.tenantName || '').trim();

    let tenantId: string | null = data.tenantId || null;
    let tenantMoveInDate: string | null = data.tenantMoveInDate || null;
    let unitId: string | null = data.unitId || null;

    const lookups: Array<Promise<any>> = [];
    if (unitId) {
      lookups.push(
        Promise.resolve(
          supabaseServer
            .from('units')
            .select('id, unit_number, rent_amount, garbage_amount, property_id, properties(id, name)')
            .eq('id', unitId)
            .maybeSingle()
        )
      );
    } else if (unitNumber) {
      lookups.push(
        Promise.resolve(
          supabaseServer
            .from('units')
            .select('id, unit_number, rent_amount, garbage_amount, property_id, properties(id, name)')
            .ilike('unit_number', unitNumber)
            .limit(5)
        )
      );
    } else {
      lookups.push(Promise.resolve({ data: null }));
    }

    if (tenantId) {
      lookups.push(
        Promise.resolve(
          supabaseServer
            .from('tenants')
            .select('id, name, unit_id, move_in_date, phone, email')
            .eq('id', tenantId)
            .maybeSingle()
        )
      );
    } else if (tenantName) {
      lookups.push(
        Promise.resolve(
          supabaseServer
            .from('tenants')
            .select('id, name, unit_id, move_in_date, phone, email')
            .ilike('name', tenantName)
            .limit(1)
            .maybeSingle()
        )
      );
    } else {
      lookups.push(Promise.resolve({ data: null }));
    }

    const [uRes, tRes] = await Promise.all(lookups);
    let dbPropertyName: string | null = null;
    let unitRent = 0;
    let unitGarbage = 300;

    // Pick best matching unit if multiple returned (prioritizing propertyName)
    let matchedUnit: any = null;
    if (uRes?.data) {
      if (Array.isArray(uRes.data)) {
        if (data.propertyName && data.propertyName.trim()) {
          matchedUnit = uRes.data.find(
            (u: any) =>
              (u.properties as any)?.name?.toLowerCase() === data.propertyName.toLowerCase()
          ) || uRes.data[0];
        } else {
          matchedUnit = uRes.data[0];
        }
      } else {
        matchedUnit = uRes.data;
      }
    }

    if (matchedUnit?.id) {
      unitId = matchedUnit.id;
      if (Number(matchedUnit.rent_amount) > 0) unitRent = Number(matchedUnit.rent_amount);
      if (Number(matchedUnit.garbage_amount) > 0) unitGarbage = Number(matchedUnit.garbage_amount);
      if ((matchedUnit.properties as any)?.name) {
        dbPropertyName = (matchedUnit.properties as any).name;
      }
    }

    if (tRes?.data?.id) {
      tenantId = tRes.data.id;
      tenantMoveInDate = tRes.data.move_in_date || tenantMoveInDate;
      if (tRes.data.unit_id && !unitId) {
        unitId = tRes.data.unit_id;
      }
      if (tRes.data.phone) {
        data.tenantPhone = tRes.data.phone;
      }
      data.tenantEmail = tRes.data.email || undefined;
    }

    // Fallback: if tenant wasn't found by name, try finding by unit_id
    if (!tenantId && unitId) {
      const { data: tByUnit } = await supabaseServer
        .from('tenants')
        .select('id, name, move_in_date, phone, email')
        .eq('unit_id', unitId)
        .limit(1)
        .maybeSingle();
      if (tByUnit) {
        tenantId = tByUnit.id;
        tenantMoveInDate = tByUnit.move_in_date || tenantMoveInDate;
        if (tByUnit.phone) {
          data.tenantPhone = tByUnit.phone;
        }
        data.tenantEmail = tByUnit.email || undefined;
      }
    }

    let resolvedPropertyId: string | null = data.propertyId || (matchedUnit?.property_id) || (matchedUnit?.properties as any)?.id || null;
    let resolvedOrgId: string | null = (matchedUnit?.properties as any)?.organization_id || null;

    // If dbPropertyName wasn't found yet but we have unitId, lookup unit's property
    if (unitId && (!dbPropertyName || !resolvedPropertyId)) {
      const { data: unitWithProp } = await supabaseServer
        .from('units')
        .select('property_id, properties(id, name, organization_id)')
        .eq('id', unitId)
        .maybeSingle();
      if ((unitWithProp?.properties as any)?.name) {
        dbPropertyName = (unitWithProp?.properties as any).name;
      }
      if (!resolvedPropertyId && unitWithProp?.property_id) {
        resolvedPropertyId = unitWithProp.property_id;
      }
      if (!resolvedOrgId && (unitWithProp?.properties as any)?.organization_id) {
        resolvedOrgId = (unitWithProp?.properties as any).organization_id;
      }
    }

    // Assign real property name if data.propertyName was missing or Apatma placeholder
    if (dbPropertyName && (!data.propertyName || data.propertyName.toLowerCase() === 'apatma' || data.propertyName === 'My Property' || data.propertyName === 'Apartment Management')) {
      data.propertyName = dbPropertyName;
    }

    // If still no propertyId, attempt lookup by propertyName in properties table
    if (!resolvedPropertyId && data.propertyName && !/^(apatma|my property|apartment management)$/i.test(data.propertyName.trim())) {
      const { data: propByName } = await supabaseServer
        .from('properties')
        .select('id, name, organization_id')
        .ilike('name', data.propertyName.trim())
        .limit(1)
        .maybeSingle();
      if (propByName) {
        resolvedPropertyId = propByName.id;
        resolvedOrgId = propByName.organization_id;
      }
    }

    // Sanitize purely fictitious or demo placeholder data only
    if (data.tenantEmail && (
      /grace\.mueni@gmail\.com/i.test(data.tenantEmail) ||
      /@example\.com/i.test(data.tenantEmail) ||
      /test@/i.test(data.tenantEmail)
    )) {
      data.tenantEmail = undefined;
    }

    if (data.companyEmail && (
      /info@apartments\.co\.ke/i.test(data.companyEmail) ||
      /@example\.com/i.test(data.companyEmail)
    )) {
      data.companyEmail = undefined;
    }

    if (data.companyAddress && /Argwings Kodhek/i.test(data.companyAddress)) {
      data.companyAddress = undefined;
    }

    if (data.companyPhone && (
      /\+254\s*700\s*000\s*000/.test(data.companyPhone) ||
      /\+254\s*712\s*345\s*678/.test(data.companyPhone)
    )) {
      data.companyPhone = undefined;
    }

    // Only remove placeholder payment instructions if it has no real account or bank information
    if (data.paymentInstructions && (
      /please contact.*management for payment instructions/i.test(data.paymentInstructions) &&
      !/(account|bank|paybill|till|kcb|mpesa|equity|coop|\d{5,})/i.test(data.paymentInstructions)
    )) {
      data.paymentInstructions = undefined;
    }

    // Dynamically resolve payment methods from app_settings for this property / organization
    let configuredPaymentMethods: PaymentMethodConfig[] = Array.isArray(data.paymentMethods) && data.paymentMethods.length > 0 ? data.paymentMethods : [];

    if (configuredPaymentMethods.length === 0 && (resolvedPropertyId || resolvedOrgId)) {
      const candidateSettingIds: string[] = [];
      if (resolvedPropertyId) candidateSettingIds.push(`settings_${resolvedPropertyId}`);
      if (resolvedOrgId) candidateSettingIds.push(`settings_${resolvedOrgId}`);

      const { data: settingsRows } = await supabaseServer
        .from('app_settings')
        .select('id, custom_unit_types')
        .in('id', candidateSettingIds);

      const propSetting = settingsRows?.find((s) => resolvedPropertyId && s.id === `settings_${resolvedPropertyId}`) || settingsRows?.[0];
      if (propSetting) {
        if (Array.isArray(propSetting.custom_unit_types)) {
          const meta = propSetting.custom_unit_types.find((x: any) => x?.key === '__APATMA_CONFIG__' || x?.key === '__APATMA_META__');
          if (Array.isArray(meta?.payment_methods) && meta.payment_methods.length > 0) {
            configuredPaymentMethods = meta.payment_methods;
          }
        }
      }
    }

    if (configuredPaymentMethods.length > 0) {
      data.paymentMethods = configuredPaymentMethods;

      const hasRealInstructions = data.paymentInstructions &&
        !/please contact.*management for payment instructions/i.test(data.paymentInstructions) &&
        /(account|bank|paybill|till|kcb|mpesa|equity|coop|\d{5,})/i.test(data.paymentInstructions);

      if (!hasRealInstructions) {
        data.paymentInstructions = formatPaymentMethodsText(configuredPaymentMethods, data.unitNumber, data.propertyName);
        isModified = true;
      }

      if (!data.paybillNumber) {
        const pmWithBiz = configuredPaymentMethods.find((m) => m.businessNumber);
        if (pmWithBiz?.businessNumber) {
          data.paybillNumber = pmWithBiz.businessNumber;
          isModified = true;
        }
      }

      const defaultPm = configuredPaymentMethods.find((m) => m.isDefault) || configuredPaymentMethods[0];
      if (defaultPm?.category === 'BANK' && defaultPm.accountNumber) {
        if (!data.accountNumber || data.accountNumber === data.unitNumber) {
          data.accountNumber = defaultPm.accountNumber;
          isModified = true;
        }
      }
    }

    const cleanUnit = (unitNumber || data.unitNumber || '').replace(/^(unit|house)\s*/i, '').trim();
    const orParts: string[] = [];
    if (unitId) orParts.push(`unit_id.eq.${unitId}`);
    if (tenantId) orParts.push(`tenant_id.eq.${tenantId}`);
    if (cleanUnit) {
      orParts.push(`notes.ilike.%Unit: ${cleanUnit}%`);
      orParts.push(`notes.ilike.%Unit:${cleanUnit}%`);
    }

    if (orParts.length === 0) {
      return data;
    }

    const billOrParts: string[] = [];
    if (unitId) billOrParts.push(`unit_id.eq.${unitId}`);
    if (tenantId) billOrParts.push(`tenant_id.eq.${tenantId}`);

    // Query payments and bills in parallel for authoritative live reconciliation
    const [pRes, bRes, pendingRes] = await Promise.all([
      supabaseServer
        .from('payments')
        .select('*')
        .eq('status', 'COMPLETED')
        .or(orParts.join(',')),
      billOrParts.length > 0
        ? supabaseServer.from('bills').select('*').or(billOrParts.join(','))
        : Promise.resolve({ data: [] }),
      supabaseServer
        .from('payments')
        .select('id, amount, reference, payment_date')
        .eq('status', 'PENDING')
        .or(orParts.join(',')),
    ]);

    const rawPayments = pRes.data || [];
    const isSecurityDeposit = (p: any) =>
      p.payment_type === 'SECURITY_DEPOSIT' ||
      (p.notes && (p.notes.includes('[SECURITY_DEPOSIT]') || p.notes.includes('[DEPOSIT]')));

    // Filter out security deposits so they do not settle monthly rent invoices or generate advance credit
    const payments = rawPayments.filter((p: any) => !isSecurityDeposit(p));
    const depositPayments = rawPayments.filter(isSecurityDeposit);
    const securityDepositHeld = depositPayments.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);

    const dbBills = bRes.data || [];
    const pendingPayments = pendingRes.data || [];
    const pendingPaymentsCount = pendingPayments.length;

    const billIdToPeriodMap = new Map<string, string>();
    for (const b of dbBills) {
      if (b.id && b.billing_period) {
        billIdToPeriodMap.set(b.id, b.billing_period.trim());
      }
    }

    const now = new Date();
    const currentCalendarPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const moveInPeriod = tenantMoveInDate
      ? tenantMoveInDate.slice(0, 7)
      : (data.tenantMoveInDate ? data.tenantMoveInDate.slice(0, 7) : null);

    // 1. Filter candidate invoices (never future, never before move in if unbilled/unpaid)
    const candidateInvoices: TenantPortalInvoice[] = [];
    for (const inv of data.invoices) {
      if (!inv.period) continue;
      // Filter out future calendar periods
      if (inv.period > currentCalendarPeriod) {
        isModified = true;
        continue;
      }
      // Filter out periods before tenant move-in only if unbilled and unpaid
      if (moveInPeriod && inv.period < moveInPeriod && Number(inv.billed || 0) === 0 && Number(inv.paid || 0) === 0) {
        isModified = true;
        continue;
      }
      candidateInvoices.push({ ...inv });
    }

    // 2. Ensure all billed periods from database bills table exist in candidateInvoices
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const monthShorts = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];

    const billsByPeriod = new Map<string, any[]>();
    for (const b of dbBills) {
      if (!b.billing_period) continue;
      const p = b.billing_period.trim();
      if (!billsByPeriod.has(p)) billsByPeriod.set(p, []);
      billsByPeriod.get(p)!.push(b);
    }

    // Helper to build cohesive line items for a period guaranteeing standard services (Rent & Garbage)
    const reconcileLineItemsForPeriod = (pBills: any[], period: string, initialItems?: TenantPortalInvoiceLineItem[]) => {
      const items: TenantPortalInvoiceLineItem[] = [];

      // 1. Rent Component
      const rentBill = pBills.find((b) => b.bill_type === 'RENT');
      const initialRent = initialItems?.find((l) => /rent/i.test(l.description) && !/credit|arrears/i.test(l.description));
      const rentAmt = rentBill ? Number(rentBill.amount) : (initialRent ? Number(initialRent.amount) : unitRent);
      if (rentAmt > 0) {
        items.push({
          description: rentBill?.description || initialRent?.description || 'Rent (Monthly Base Rent)',
          quantity: '1',
          unitPrice: rentAmt,
          amount: rentAmt,
        });
      }

      // 2. Garbage Component - Mandatory recurring service for occupied residential units
      const garbageBill = pBills.find((b) => b.bill_type === 'GARBAGE');
      const initialGarbage = initialItems?.find((l) => /garbage/i.test(l.description));
      const garbageAmt = garbageBill ? Number(garbageBill.amount) : (initialGarbage ? Number(initialGarbage.amount) : unitGarbage);
      if (garbageAmt > 0) {
        items.push({
          description: garbageBill?.description || initialGarbage?.description || 'Garbage (Garbage Collection Fee)',
          quantity: '1',
          unitPrice: garbageAmt,
          amount: garbageAmt,
        });
      }

      // 3. Water and other utility bills
      for (const b of pBills) {
        if (b.bill_type === 'RENT' || b.bill_type === 'GARBAGE') continue;
        const isWater = b.bill_type === 'WATER';
        items.push({
          description: b.description || (isWater ? 'Water Consumption' : `${b.bill_type} Charge`),
          quantity: b.consumption ? `${b.consumption} Units` : '1',
          unitPrice: Number(b.rate) || Number(b.amount) || 0,
          amount: Number(b.amount) || 0,
        });
      }

      // Preserve any custom utilities that were already on initialItems (e.g. WiFi, Parking)
      if (initialItems) {
        const hasWaterInItems = items.some((it) => /water/i.test(it.description));
        for (const init of initialItems) {
          if (/rent|garbage|credit|prepaid|overpayment/i.test(init.description)) continue;
          if (hasWaterInItems && /water/i.test(init.description)) continue;
          const exists = items.some(
            (it) => it.description.trim().toLowerCase() === init.description.trim().toLowerCase()
          );
          if (!exists && Number(init.amount) > 0) {
            items.push(init);
          }
        }
      }

      return items;
    };

    for (const [pPeriod, pBills] of billsByPeriod.entries()) {
      if (pPeriod > currentCalendarPeriod) continue;
      const existingInv = candidateInvoices.find((i) => i.period === pPeriod);

      const reconciledItems = reconcileLineItemsForPeriod(pBills, pPeriod, existingInv?.lineItems);
      const positiveTotal = reconciledItems.reduce((s, it) => s + (Number(it.amount) || 0), 0);

      if (!existingInv) {
        const [yStr, mStr] = pPeriod.split('-');
        const yNum = parseInt(yStr, 10) || 2026;
        const mIdx = (parseInt(mStr, 10) || 1) - 1;
        const mFull = `${monthNames[mIdx] || pPeriod} ${yNum}`;
        const mShort = `${monthShorts[mIdx] || pPeriod} ${yNum}`;
        const cleanU = (cleanUnit || 'U').replace(/[^a-zA-Z0-9]/g, '');
        const invNum = `INV-${yNum}-${cleanU}-${String(mIdx + 1).padStart(2, '0')}`;

        candidateInvoices.push({
          invoiceNumber: invNum,
          period: pPeriod,
          monthName: mFull,
          shortMonth: mShort,
          invoiceDate: `01 ${mShort}`,
          dueDate: `05 ${mShort}`,
          status: 'UNPAID',
          billed: positiveTotal,
          paid: 0,
          balance: positiveTotal,
          priorArrears: 0,
          creditApplied: 0,
          lineItems: reconciledItems,
        });
        isModified = true;
      } else {
        existingInv.lineItems = reconciledItems;
        if (existingInv.billed !== positiveTotal) {
          existingInv.billed = positiveTotal;
          isModified = true;
        }
      }
    }

    // 2b. Also inspect candidate invoices not matched in billsByPeriod (e.g. offline/manual)
    for (const inv of candidateInvoices) {
      if (inv.period && inv.period <= currentCalendarPeriod) {
        if (!inv.lineItems) inv.lineItems = [];
        const hasGarbage = inv.lineItems.some((l) => /garbage/i.test(l.description));
        if (!hasGarbage && unitGarbage > 0) {
          inv.lineItems.push({
            description: 'Garbage (Garbage Collection Fee)',
            quantity: '1',
            unitPrice: unitGarbage,
            amount: unitGarbage,
          });
          const positiveTotal = inv.lineItems
            .filter((l) => Number(l.amount) > 0)
            .reduce((s, l) => s + Number(l.amount), 0);
          inv.billed = positiveTotal;
          isModified = true;
        }
      }
    }

    // 3. Sort chronologically ASCENDING (oldest to newest) to correctly carry forward credit and arrears
    candidateInvoices.sort((a, b) => (a.period || '').localeCompare(b.period || ''));

    let runningCredit = 0;
    let runningArrears = 0;
    const cleanInvoices: TenantPortalInvoice[] = [];

    for (let idx = 0; idx < candidateInvoices.length; idx++) {
      const inv = candidateInvoices[idx];
      const pClean = inv.period.trim();
      const pCompact = pClean.replace('-', '');

      const periodPayments = payments.filter((p) => {
        if (p.period && p.period === pClean) return true;
        if (p.bill_id && billIdToPeriodMap.get(p.bill_id) === pClean) return true;
        if (p.payment_date && p.payment_date.startsWith(pClean)) return true;
        if (p.reference && p.reference.replace(/[^0-9]/g, '').includes(pCompact)) return true;
        if (p.notes && (p.notes.includes(pClean) || (inv.invoiceNumber && p.notes.includes(inv.invoiceNumber)))) return true;
        return false;
      });

      const totalPaidFromPayments = periodPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
      let effectiveDirectPaid = 0;
      if (payments && payments.length > 0) {
        effectiveDirectPaid = totalPaidFromPayments;
      } else {
        effectiveDirectPaid = Number(inv.paid) || 0;
      }

      // Ensure billed matches positive line items
      const positiveLineItemsSum = (inv.lineItems || [])
        .filter((l) => Number(l.amount) > 0)
        .reduce((s, l) => s + Number(l.amount), 0);
      const effectiveBilled = positiveLineItemsSum > 0 ? positiveLineItemsSum : (Number(inv.billed) || 0);

      // Prior arrears entering this period:
      // For the earliest invoice in history, use initial prior arrears if any.
      // For all subsequent invoices, prior arrears strictly equals the actual unpaid balance from previous months (runningArrears)!
      let monthPriorArrears = 0;
      if (idx === 0) {
        monthPriorArrears = Number(inv.priorArrears) || 0;
        runningArrears = monthPriorArrears;
      } else {
        monthPriorArrears = runningArrears;
      }

      // Apply accumulated credit from prior months
      const priorCredit = runningCredit;
      let creditApplied = 0;
      if (runningCredit > 0 && effectiveBilled > 0) {
        creditApplied = Math.min(effectiveBilled, runningCredit);
        runningCredit -= creditApplied;
      }

      // Net amount due after applying prior prepaid credit
      const netBilledAfterCredit = Math.max(0, effectiveBilled - creditApplied);

      // Total obligation entering this period (net bill + prior unpaid balance)
      const totalObligation = netBilledAfterCredit + monthPriorArrears;

      let monthOverpaid = 0;
      let effectiveBalance = 0;

      // If direct payments cover the total obligation (prior arrears + current bill)
      if (effectiveDirectPaid >= totalObligation) {
        monthOverpaid = effectiveDirectPaid - totalObligation;
        runningCredit += monthOverpaid;
        effectiveBalance = 0;
        runningArrears = 0;
      } else {
        effectiveBalance = totalObligation - effectiveDirectPaid;
        runningArrears = effectiveBalance;
        monthOverpaid = 0;
      }

      let effectiveStatus: 'PAID' | 'PARTIAL' | 'UNPAID' | 'OVERDUE' = 'UNPAID';
      if (effectiveBalance <= 0 && (effectiveBilled > 0 || effectiveDirectPaid > 0 || creditApplied > 0)) {
        effectiveStatus = 'PAID';
      } else if (effectiveDirectPaid > 0 || creditApplied > 0) {
        effectiveStatus = 'PARTIAL';
      }

      // Reconcile line items: Itemized charges strictly list billable services (Rent, Garbage, Water)
      const resolvedLineItems = (inv.lineItems || []).filter(
        (l) => !/prepaid credit applied|carried forward overpayment/i.test(l.description) && Number(l.amount) > 0
      );

      const isLineItemsChanged =
        !inv.lineItems ||
        inv.lineItems.length !== resolvedLineItems.length ||
        inv.lineItems.some((l, idx) => resolvedLineItems[idx]?.description !== l.description || resolvedLineItems[idx]?.amount !== l.amount);

      if (
        inv.paid !== effectiveDirectPaid ||
        inv.balance !== effectiveBalance ||
        inv.status !== effectiveStatus ||
        inv.priorArrears !== monthPriorArrears ||
        inv.credit !== priorCredit ||
        inv.creditApplied !== creditApplied ||
        inv.carriedCredit !== runningCredit ||
        inv.billed !== effectiveBilled ||
        isLineItemsChanged
      ) {
        isModified = true;
      }

      cleanInvoices.push({
        ...inv,
        billed: effectiveBilled,
        paid: effectiveDirectPaid,
        balance: effectiveBalance,
        status: effectiveStatus,
        priorArrears: monthPriorArrears,
        credit: priorCredit,
        creditApplied,
        overpaid: monthOverpaid,
        carriedCredit: runningCredit,
        lineItems: resolvedLineItems,
      });
    }

    // 4. Sort clean invoices descending (newest first for tenant statement display)
    cleanInvoices.sort((a, b) => (b.period || '').localeCompare(a.period || ''));

    const newCurrentBalance = cleanInvoices.reduce((sum, i) => sum + i.balance, 0);
    if (newCurrentBalance !== data.currentBalance || cleanInvoices.length !== data.invoices.length) {
      isModified = true;
    }

    // Format and construct official payment receipts (strictly confirmed payments)
    const receipts: TenantPortalReceipt[] = [];

    // Helper to format date & time nicely (e.g. "05 Oct 2026, 02:45 PM")
    const formatReceiptDateTime = (dateStr?: string): { formatted: string; iso: string } => {
      if (!dateStr) {
        const now = new Date();
        return {
          formatted: `${now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}, 12:00 PM`,
          iso: now.toISOString(),
        };
      }
      try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return { formatted: dateStr, iso: new Date().toISOString() };
        const dateFormatted = d.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        const timeFormatted = d.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
        return {
          formatted: `${dateFormatted}, ${timeFormatted}`,
          iso: d.toISOString(),
        };
      } catch {
        return { formatted: dateStr, iso: new Date().toISOString() };
      }
    };

    if (Array.isArray(rawPayments) && rawPayments.length > 0) {
      for (const p of rawPayments) {
        const { formatted, iso } = formatReceiptDateTime(p.payment_date || p.created_at);
        const pDate = (p.payment_date || p.created_at || '').slice(0, 7);
        const pRef = (p.reference || '').replace(/[^0-9]/g, '');
        const matchingBillPeriod = p.bill_id ? billIdToPeriodMap.get(p.bill_id) : null;

        const isDep = isSecurityDeposit(p);

        const matchingInv = !isDep
          ? cleanInvoices.find((inv) => {
              if (p.period && inv.period === p.period) return true;
              if (matchingBillPeriod && inv.period === matchingBillPeriod) return true;
              if (pRef && inv.period && pRef.includes(inv.period.replace('-', ''))) return true;
              if (pDate && inv.period === pDate) return true;
              if (inv.invoiceNumber && p.notes && p.notes.includes(inv.invoiceNumber)) return true;
              return false;
            })
          : undefined;

        const cleanUnit = (data.unitNumber || 'U').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        const periodStr = (p.period || matchingBillPeriod || matchingInv?.period || pDate || '202610').replace(/[^0-9]/g, '').slice(0, 6);
        const refSuffix =
          p.reference && !p.reference.startsWith('REC-')
            ? p.reference.trim().toUpperCase()
            : p.id
            ? p.id.replace(/-/g, '').slice(-5).toUpperCase()
            : `CONF${Math.abs((Number(p.amount) || 0) * 17).toString().slice(-4)}`;
        const receiptNum = isDep ? `DEP-${periodStr}-${cleanUnit}-${refSuffix}` : `REC-${periodStr}-${cleanUnit}-${refSuffix}`;

        const paymentType = isDep
          ? 'Security Deposit (Move-In Guarantee)'
          : p.payment_type || (matchingInv ? `Rent & Utilities (${matchingInv.shortMonth || matchingInv.monthName})` : 'Rent & Utilities');

        const items = isDep
          ? [{ description: 'Refundable Security Deposit Guarantee', amount: Number(p.amount) || 0 }]
          : matchingInv?.lineItems?.map((l) => ({ description: l.description, amount: l.amount })) || [
              { description: 'Rent & Utilities Payment', amount: Number(p.amount) || 0 },
            ];

        receipts.push({
          id: p.id || `rec-${p.reference || `${periodStr}-${cleanUnit}`}`,
          receiptNumber: receiptNum,
          reference: p.reference || `MPESA-${p.id ? p.id.slice(0, 8).toUpperCase() : 'CONFIRM'}`,
          paymentDate: iso,
          formattedDateTime: formatted,
          payerName: data.tenantName || 'Resident',
          payerPhone: data.tenantPhone || '',
          amount: Number(p.amount) || 0,
          paymentType,
          paymentMethod: p.payment_method || 'MPESA',
          unitNumber: data.unitNumber,
          propertyName: (data.propertyName && !/apatma|my property/i.test(data.propertyName)) ? data.propertyName : (dbPropertyName || ''),
          status: 'VERIFIED',
          invoiceNumber: matchingInv?.invoiceNumber,
          period: p.period || matchingBillPeriod || matchingInv?.period || pDate,
          notes: p.notes || undefined,
          items,
        });
      }
    }

    // Fallback: If no raw database payment rows exist but invoices have paid amounts (e.g. demo/seeded data)
    if (receipts.length === 0) {
      for (const inv of cleanInvoices) {
        if (Number(inv.paid) > 0) {
          const invDateStr = inv.dueDate || inv.invoiceDate || '05 Oct 2026';
          const { formatted, iso } = formatReceiptDateTime(invDateStr);
          const cleanRef = `QHK${Math.abs((inv.invoiceNumber || 'INV').split('').reduce((a, b) => a + b.charCodeAt(0), 0) * 31 % 90000 + 10000)}KL9`;
          const cleanUnit = (data.unitNumber || 'U').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
          const periodStr = (inv.period || '202610').replace(/[^0-9]/g, '').slice(0, 6);
          const invSuffix = Math.abs(
            (inv.invoiceNumber || 'INV').split('').reduce((a, b) => a + b.charCodeAt(0), 0) * 31 % 90000 + 10000
          ).toString().slice(-4);
          const receiptNum = `REC-${periodStr}-${cleanUnit}-${invSuffix}`;

          receipts.push({
            id: `rec-${inv.invoiceNumber || `${periodStr}-${cleanUnit}`}`,
            receiptNumber: receiptNum,
            reference: cleanRef,
            paymentDate: iso,
            formattedDateTime: formatted,
            payerName: data.tenantName || 'Resident',
            payerPhone: data.tenantPhone || '',
            amount: Number(inv.paid),
            paymentType: `Rent & Utilities (${inv.shortMonth || inv.monthName})`,
            paymentMethod: 'MPESA',
            unitNumber: data.unitNumber,
            propertyName: (data.propertyName && !/apatma|my property/i.test(data.propertyName)) ? data.propertyName : (dbPropertyName || ''),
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

    // Sort receipts chronologically descending (newest payment first)
    receipts.sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));

    const effectivePropName = (data.propertyName && !/apatma|my property/i.test(data.propertyName))
      ? data.propertyName
      : (dbPropertyName || '');

    const sanitizedReceipts = receipts.map((r) => ({
      ...r,
      propertyName: (r.propertyName && !/apatma|my property/i.test(r.propertyName))
        ? r.propertyName
        : effectivePropName,
    }));

    const reconciled: TenantPortalData = {
      ...data,
      propertyName: effectivePropName || data.propertyName,
      propertyId: resolvedPropertyId || data.propertyId,
      unitId: unitId || data.unitId,
      tenantId: tenantId || data.tenantId,
      paymentMethods: configuredPaymentMethods.length > 0 ? configuredPaymentMethods : data.paymentMethods,
      paymentInstructions: data.paymentInstructions,
      paybillNumber: data.paybillNumber,
      tillNumber: data.tillNumber,
      accountNumber: data.accountNumber,
      invoices: cleanInvoices,
      receipts: sanitizedReceipts,
      currentBalance: newCurrentBalance,
      carriedCredit: runningCredit,
      securityDepositHeld: securityDepositHeld > 0 ? securityDepositHeld : (data.securityDepositHeld || 0),
      pendingPaymentsCount,
      tenantMoveInDate: tenantMoveInDate || data.tenantMoveInDate,
    };

    // If modified, update Supabase portal_invoices in the background
    if (isModified && data.code) {
      const updatePayload: Record<string, any> = {
        invoices: cleanInvoices,
        current_balance: newCurrentBalance,
        updated_at: new Date().toISOString(),
      };
      if (data.paymentInstructions) updatePayload.payment_instructions = data.paymentInstructions;
      if (data.paybillNumber) updatePayload.paybill_number = data.paybillNumber;
      if (data.tillNumber) updatePayload.till_number = data.tillNumber;
      if (data.accountNumber) updatePayload.account_number = data.accountNumber;

      Promise.resolve(
        supabaseServer
          .from('portal_invoices')
          .update(updatePayload)
          .eq('code', data.code)
      )
        .then(() => {})
        .catch((e: any) => console.warn('Background sync portal error:', e));
    }

    return reconciled;
  } catch (err) {
    console.warn('reconcilePortalRecordWithPayments error:', err);
    return data;
  }
}

/**
 * Force synchronization of all portal invoices for a specific unit or tenant.
 * Call this whenever a payment is inserted, updated, or deleted.
 */
export async function syncPortalPaymentStatusForUnitOrTenant(
  unitIdOrNumber?: string | null,
  tenantIdOrName?: string | null
): Promise<void> {
  try {
    let query = supabaseServer.from('portal_invoices').select('code');
    const orClauses: string[] = [];

    if (unitIdOrNumber) {
      const raw = unitIdOrNumber.trim();
      const clean = raw.replace(/^(unit|house)\s*/i, '').trim();
      orClauses.push(`unit_number.ilike.${clean}`);
      orClauses.push(`unit_number.ilike.%${clean}%`);
    }
    if (tenantIdOrName && tenantIdOrName.trim()) {
      orClauses.push(`tenant_name.ilike.%${tenantIdOrName.trim()}%`);
    }

    if (orClauses.length > 0) {
      query = query.or(orClauses.join(','));
    }

    const { data: portals } = await query;
    if (portals && portals.length > 0) {
      for (const p of portals) {
        await getPortalRecordFromDb(p.code);
      }
    }
  } catch (e) {
    console.warn('syncPortalPaymentStatusForUnitOrTenant error:', e);
  }
}

/**
 * Fetch authoritative portal record directly from Supabase PostgreSQL table (public.portal_invoices).
 * Automatically reconciles payment status with live payments in the database.
 */
export async function getPortalRecordFromDb(code: string): Promise<TenantPortalData | null> {
  if (!code) return null;
  const cleanCode = code.trim();

  // Exact indexed match first (fastest)
  let row: any = null;
  const { data: exactData, error: exactErr } = await supabaseServer
    .from('portal_invoices')
    .select('*')
    .eq('code', cleanCode)
    .maybeSingle();

  if (!exactErr && exactData) {
    row = exactData;
  } else {
    const { data: fallbackData } = await supabaseServer
      .from('portal_invoices')
      .select('*')
      .ilike('code', cleanCode)
      .limit(1)
      .maybeSingle();
    row = fallbackData;
  }

  if (!row) {
    return null;
  }
  const invoices: TenantPortalInvoice[] = (row.invoices || []).map((inv: any) => ({
    invoiceNumber: inv.invoiceNumber || '',
    period: inv.period,
    monthName: inv.monthName || '',
    shortMonth: inv.shortMonth || '',
    invoiceDate: inv.invoiceDate || '',
    dueDate: inv.dueDate || '',
    status: inv.status || 'UNPAID',
    billed: Number(inv.billed) || 0,
    paid: Number(inv.paid) || 0,
    balance: Number(inv.balance) || 0,
    priorArrears: Number(inv.priorArrears) || 0,
    credit: Number(inv.credit) || 0,
    creditApplied: Number(inv.creditApplied) || 0,
    lineItems: inv.lineItems || [],
  }));

  const portalData: TenantPortalData = {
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
    invoices,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };

  return reconcilePortalRecordWithPayments(portalData);
}

/**
 * Save or update a portal record in Supabase PostgreSQL table (public.portal_invoices).
 */
export async function savePortalRecordToDb(data: TenantPortalData, authToken?: string): Promise<TenantPortalData | null> {
  if (!data || !data.code) return null;
  const client = getSupabaseClient(authToken);
  const cleanCode = data.code.trim();

  // 1. Fetch existing row to merge invoices across periods
  const existing = await getPortalRecordFromDb(cleanCode);

  const mergedInvoices = mergeInvoicesList(existing?.invoices || [], data.invoices || []);

  const rowToUpsert = {
    code: cleanCode,
    property_name: (!data.propertyName || /apatma|my property/i.test(data.propertyName))
      ? ((!existing?.propertyName || /apatma|my property/i.test(existing.propertyName)) ? '' : existing.propertyName)
      : data.propertyName,
    unit_number: data.unitNumber || existing?.unitNumber || '',
    unit_type: data.unitType || existing?.unitType || null,
    tenant_name: data.tenantName || existing?.tenantName || '',
    tenant_phone: data.tenantPhone !== undefined ? (data.tenantPhone || null) : (existing?.tenantPhone || null),
    tenant_email: data.tenantEmail !== undefined ? (data.tenantEmail || null) : (existing?.tenantEmail || null),
    payment_instructions: data.paymentInstructions !== undefined ? (data.paymentInstructions || null) : (existing?.paymentInstructions || null),
    paybill_number: data.paybillNumber !== undefined ? (data.paybillNumber || null) : (existing?.paybillNumber || null),
    till_number: data.tillNumber !== undefined ? (data.tillNumber || null) : (existing?.tillNumber || null),
    account_number: data.accountNumber || existing?.accountNumber || data.unitNumber || '',
    current_balance: data.currentBalance !== undefined ? data.currentBalance : (existing?.currentBalance ?? 0),
    invoices: mergedInvoices,
    updated_at: new Date().toISOString(),
  };

  // Strip any fictitious demo defaults from saving to database
  if (rowToUpsert.tenant_email && (/grace\.mueni@gmail\.com|@example\.com|test@/i.test(rowToUpsert.tenant_email))) {
    rowToUpsert.tenant_email = null;
  }
  // Clear only purely generic placeholder payment instructions that have no real payment info
  if (rowToUpsert.payment_instructions && (
    /please contact.*management for payment instructions/i.test(rowToUpsert.payment_instructions) &&
    !/(account|bank|paybill|till|kcb|mpesa|equity|coop|\d{5,})/i.test(rowToUpsert.payment_instructions)
  )) {
    rowToUpsert.payment_instructions = null;
  }

  let { error } = await client
    .from('portal_invoices')
    .upsert(rowToUpsert, { onConflict: 'code' });

  if (error) {
    console.warn('Initial save to portal_invoices encountered issue, retrying with supabaseServer admin:', error.message);
    const { error: serverError } = await supabaseServer.from('portal_invoices').upsert(rowToUpsert, { onConflict: 'code' });
    if (serverError) {
      console.error('Error saving to Supabase portal_invoices via admin client:', serverError);
    }
  }

  return {
    ...data,
    invoices: mergedInvoices,
    updatedAt: rowToUpsert.updated_at,
  };
}

/**
 * Batch save multiple portal records to Supabase.
 */
export async function savePortalRecordsBatchToDb(records: TenantPortalData[], authToken?: string): Promise<void> {
  if (!Array.isArray(records) || records.length === 0) return;
  for (const item of records) {
    await savePortalRecordToDb(item, authToken);
  }
}
