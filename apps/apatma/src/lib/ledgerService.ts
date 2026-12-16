import { supabase } from './supabase';
import { Unit, Tenant } from '../types/database';
import { resolveUnitFloor, compareUnitsOrRowsByFloor } from './floorService';
import { formatUnitTypeFull, formatWhatsAppNumber } from './formatters';
import { getCurrentUserOrgId } from './propertyService';
import { PaymentMethodConfig, formatPaymentMethodsText, getEffectiveUtilities, AppSettings, getAppSettings, getDefaultRentForUnitType } from './settingsService';
import { buildInvoiceShareUrl } from './invoiceLinkService';

export const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export interface MonthBill {
  id: string;
  tenant_id?: string | null;
  unit_id?: string | null;
  bill_type: 'RENT' | 'WATER' | 'ELECTRICITY' | 'GARBAGE' | 'SERVICE_CHARGE' | 'PARKING' | 'OTHER' | string;
  description?: string | null;
  amount: number;
  billing_period: string;
  due_date?: string | null;
  status?: string | null;
  previous_reading?: number | null;
  current_reading?: number | null;
  consumption?: number | null;
  rate?: number | null;
  created_at?: string | null;
}

export interface MonthPayment {
  id: string;
  bill_id?: string | null;
  amount: number;
  payment_method: string;
  reference?: string | null;
  payment_date?: string | null;
  status?: string | null;
  notes?: string | null;
  created_at?: string | null;
}

export interface MonthData {
  monthIndex: number; // 0-11
  monthName: string;  // Jan, Feb...
  period: string;     // 2026-01, etc.
  billed: number;
  paid: number;
  balance: number;
  status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'CLEAR';
  isOccupied?: boolean;
  isBeforeMoveIn?: boolean;
  isAfterMoveOut?: boolean;
  billIds: string[];
  paymentIds: string[];
  bills: MonthBill[];
  payments: MonthPayment[];
  creditApplied?: number;  // Overpayment credit applied from previous months to this month's bill
  overpaid?: number;       // Excess payment in this month carried forward
  carriedCredit?: number;  // Ending overpayment credit balance at end of this month
}

export interface TenantYearLedger {
  tenantId: string;
  year: number;
  months: MonthData[];
  totalBilled: number;
  totalPaid: number;
  totalBalance: number;
  securityDepositPaid?: number;
  securityDepositPayments?: MonthPayment[];
}

/**
 * Detect whether a payment is a dedicated Security Deposit rather than regular monthly rent/utilities
 */
export function isSecurityDepositPayment(p: any): boolean {
  if (!p) return false;
  if (p.payment_type === 'SECURITY_DEPOSIT' || p.type === 'SECURITY_DEPOSIT') return true;
  const notes = String(p.notes || '').toUpperCase();
  if (notes.includes('[SECURITY_DEPOSIT]') || notes.includes('[DEPOSIT]')) return true;
  return false;
}

/**
 * Fetch bills and payments for a tenant for a specific year,
 * mapping into 12 months (Jan - Dec) with Paid and Balance.
 */
export async function getTenantYearLedger(tenantId: string, year: number): Promise<TenantYearLedger> {
  const startPeriod = `${year}-01`;
  const endPeriod = `${year}-12`;

  // 1. Fetch bills for this tenant in this year
  const { data: bills, error: billsErr } = await supabase
    .from('bills')
    .select('*')
    .eq('tenant_id', tenantId)
    .gte('billing_period', startPeriod)
    .lte('billing_period', endPeriod)
    .order('created_at', { ascending: true });

  if (billsErr) {
    console.error('Error fetching bills:', billsErr);
  }

  // 2. Fetch payments for this tenant in this year
  const startDate = `${year}-01-01T00:00:00.000Z`;
  const endDate = `${year}-12-31T23:59:59.999Z`;

  const { data: payments, error: paymentsErr } = await supabase
    .from('payments')
    .select('*')
    .eq('tenant_id', tenantId)
    .gte('payment_date', startDate)
    .lte('payment_date', endDate)
    .order('payment_date', { ascending: true });

  if (paymentsErr) {
    console.error('Error fetching payments:', paymentsErr);
  }

  // Filter out cancelled or rejected payments, and separate Security Deposits from regular rent settlement
  const validPayments = (payments || []).filter((p) => {
    if (p.status === 'REJECTED' || p.status === 'CANCELLED' || p.status === 'FAILED') return false;
    if (p.notes && p.notes.includes('[REJECTED_BY_ADMIN]')) return false;
    if (isSecurityDepositPayment(p)) return false; // Security Deposits do NOT settle monthly rent bills or create advance rent credit
    return true;
  });

  const depositPayments: MonthPayment[] = (payments || []).filter((p) => {
    if (p.status === 'REJECTED' || p.status === 'CANCELLED' || p.status === 'FAILED') return false;
    if (p.notes && p.notes.includes('[REJECTED_BY_ADMIN]')) return false;
    return isSecurityDepositPayment(p);
  });
  const securityDepositPaid = depositPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

  const billIdToPeriodMap = new Map<string, string>();
  (bills || []).forEach((b) => {
    if (b.id && b.billing_period) billIdToPeriodMap.set(b.id, b.billing_period);
  });

  const months: MonthData[] = [];
  let totalBilled = 0;
  let totalPaid = 0;
  let runningCredit = 0;

  for (let i = 0; i < 12; i++) {
    const monthNum = String(i + 1).padStart(2, '0');
    const period = `${year}-${monthNum}`;

    const matchingBills = (bills || []).filter((b) => b.billing_period === period);
    const monthBilled = matchingBills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);
    const billIds = matchingBills.map((b) => b.id);

    const matchingPayments = validPayments.filter((p) => {
      let targetPeriod = '';
      if (p.period && /^\d{4}-\d{2}$/.test(p.period.trim())) {
        targetPeriod = p.period.trim();
      } else if (p.bill_id && billIdToPeriodMap.has(p.bill_id)) {
        targetPeriod = billIdToPeriodMap.get(p.bill_id)!;
      } else if (p.payment_date) {
        targetPeriod = p.payment_date.slice(0, 7);
      }
      return targetPeriod === period;
    });

    const monthPaid = matchingPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const paymentIds = matchingPayments.map((p) => p.id);

    // Apply accumulated overpayment credit to current month's bill
    let creditApplied = 0;
    if (runningCredit > 0 && monthBilled > 0) {
      creditApplied = Math.min(monthBilled, runningCredit);
      runningCredit -= creditApplied;
    }

    const netBilledAfterCredit = Math.max(0, monthBilled - creditApplied);
    let monthOverpaid = 0;
    let balance = 0;

    if (monthPaid > netBilledAfterCredit) {
      monthOverpaid = monthPaid - netBilledAfterCredit;
      runningCredit += monthOverpaid;
      balance = 0;
    } else {
      balance = netBilledAfterCredit - monthPaid;
    }

    let status: MonthData['status'] = 'CLEAR';
    if (monthBilled > 0) {
      if (balance <= 0) {
        status = 'PAID';
      } else if (monthPaid > 0 || creditApplied > 0) {
        status = 'PARTIAL';
      } else {
        status = 'UNPAID';
      }
    } else if (monthPaid > 0 || runningCredit > 0) {
      status = 'PAID';
    }

    totalBilled += monthBilled;
    totalPaid += monthPaid;

    months.push({
      monthIndex: i,
      monthName: MONTH_NAMES[i],
      period,
      billed: monthBilled,
      paid: monthPaid,
      balance,
      status,
      billIds,
      paymentIds,
      bills: matchingBills as MonthBill[],
      payments: matchingPayments as MonthPayment[],
      creditApplied,
      overpaid: monthOverpaid,
      carriedCredit: runningCredit,
    });
  }

  return {
    tenantId,
    year,
    months,
    totalBilled,
    totalPaid,
    totalBalance: Math.max(0, totalBilled - totalPaid),
    securityDepositPaid,
    securityDepositPayments: depositPayments,
  };
}

/**
 * Create a specific itemized bill (e.g. RENT, WATER, GARBAGE, ELECTRICITY)
 */
export async function createBillItem({
  tenantId,
  unitId,
  organizationId,
  propertyId,
  period,
  billType,
  amount,
  description,
  dueDate,
  previousReading,
  currentReading,
  rate,
}: {
  tenantId: string;
  unitId?: string | null;
  organizationId: string;
  propertyId?: string | null;
  period: string;
  billType: string;
  amount: number;
  description?: string;
  dueDate?: string;
  previousReading?: number;
  currentReading?: number;
  rate?: number;
}): Promise<void> {
  const [yearStr, monthStr] = period.split('-');
  const computedDueDate = dueDate || `${yearStr}-${monthStr}-15`;

  // Strict guard: Never create or update bills for future calendar periods
  const now = new Date();
  const currentCalendarPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (period > currentCalendarPeriod) {
    console.warn(`[createBillItem] Suppressed bill creation for future period ${period}`);
    return;
  }

  // Strict guard: Never create or update bills for a tenant prior to their move-in date
  if (tenantId && !tenantId.startsWith('00000000-')) {
    try {
      const { data: tData } = await supabase
        .from('tenants')
        .select('move_in_date')
        .eq('id', tenantId)
        .maybeSingle();
      if (tData?.move_in_date) {
        const moveInPeriod = tData.move_in_date.slice(0, 7);
        if (period < moveInPeriod) {
          console.warn(`[createBillItem] Suppressed bill creation for period ${period} before tenant move-in ${tData.move_in_date}`);
          return;
        }
      }
    } catch {}
  }

  const consumption = (currentReading !== undefined && previousReading !== undefined)
    ? Math.max(0, currentReading - previousReading)
    : null;

  let computedAmount = amount;
  if ((billType === 'WATER' || billType === 'ELECTRICITY') && consumption !== null && rate && rate > 0) {
    computedAmount = consumption * rate;
  }

  const filterUnitId = unitId && !unitId.startsWith('00000000-') ? unitId : null;
  const { data: existing } = await supabase
    .from('bills')
    .select('id')
    .eq('bill_type', billType)
    .eq('billing_period', period)
    .or(`tenant_id.eq.${tenantId}${filterUnitId ? `,unit_id.eq.${filterUnitId}` : ''}`);

  if (existing && existing.length > 0) {
    const { error } = await supabase
      .from('bills')
      .update({
        amount: computedAmount,
        description: description || null,
        due_date: computedDueDate,
        previous_reading: previousReading !== undefined ? previousReading : null,
        current_reading: currentReading !== undefined ? currentReading : null,
        consumption,
        rate: rate !== undefined ? rate : null,
        unit_id: unitId || '00000000-0000-0000-0000-000000000001',
      })
      .eq('id', existing[0].id);

    if (error) throw error;

    if (existing.length > 1) {
      const extraIds = existing.slice(1).map((b) => b.id);
      await supabase.from('bills').delete().in('id', extraIds);
    }
    return;
  }

  const { error } = await supabase.from('bills').insert([
    {
      organization_id: organizationId,
      property_id: propertyId || '00000000-0000-0000-0000-000000000001',
      unit_id: unitId || '00000000-0000-0000-0000-000000000001',
      tenant_id: tenantId,
      bill_type: billType,
      amount: computedAmount,
      description: description || null,
      billing_period: period,
      due_date: computedDueDate,
      status: 'SENT',
      previous_reading: previousReading !== undefined ? previousReading : null,
      current_reading: currentReading !== undefined ? currentReading : null,
      consumption,
      rate: rate !== undefined ? rate : null,
    },
  ]);

  if (error) throw error;
  notifyLedgerUpdated();
}

export interface CreateBillItemInput {
  tenantId: string;
  unitId?: string | null;
  organizationId: string;
  propertyId?: string | null;
  period: string; // e.g. 2026-09
  billType: string;
  amount: number;
  description?: string;
  dueDate?: string;
  previousReading?: number;
  currentReading?: number;
  rate?: number;
}

/**
 * Bulk create or update bills in a single database transaction with 1 real-time notification
 * Drastically reduces Supabase network roundtrips, CPU usage, and egress.
 */
export async function batchCreateBillItems(items: CreateBillItemInput[]): Promise<number> {
  if (!items || items.length === 0) return 0;

  const now = new Date();
  const currentCalendarPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const validItems = items.filter((item) => {
    if (!item.period || item.period > currentCalendarPeriod) return false;
    if (!item.tenantId || item.tenantId.startsWith('00000000-')) return false;
    return true;
  });

  if (validItems.length === 0) return 0;

  const period = validItems[0].period;
  const tenantIds = [...new Set(validItems.map((i) => i.tenantId))];

  // Fetch existing bills for these tenants for this period in a single query
  const { data: existingBills } = await supabase
    .from('bills')
    .select('id, tenant_id, unit_id, bill_type, billing_period')
    .eq('billing_period', period)
    .in('tenant_id', tenantIds);

  const existingMap = new Map<string, string>();
  if (existingBills) {
    for (const b of existingBills) {
      existingMap.set(`${b.tenant_id}_${b.bill_type}_${b.billing_period}`, b.id);
    }
  }

  const rowsToInsert: any[] = [];
  const rowsToUpdate: any[] = [];

  for (const item of validItems) {
    const [yearStr, monthStr] = item.period.split('-');
    const computedDueDate = item.dueDate || `${yearStr}-${monthStr}-15`;

    const consumption = (item.currentReading !== undefined && item.previousReading !== undefined)
      ? Math.max(0, item.currentReading - item.previousReading)
      : null;

    let computedAmount = item.amount;
    if ((item.billType === 'WATER' || item.billType === 'ELECTRICITY') && consumption !== null && item.rate && item.rate > 0) {
      computedAmount = consumption * item.rate;
    }

    const key = `${item.tenantId}_${item.billType}_${item.period}`;
    const existingId = existingMap.get(key);

    const row = {
      organization_id: item.organizationId,
      property_id: item.propertyId || '00000000-0000-0000-0000-000000000001',
      unit_id: item.unitId || '00000000-0000-0000-0000-000000000001',
      tenant_id: item.tenantId,
      bill_type: item.billType,
      amount: computedAmount,
      description: item.description || null,
      billing_period: item.period,
      due_date: computedDueDate,
      status: 'SENT',
      previous_reading: item.previousReading !== undefined ? item.previousReading : null,
      current_reading: item.currentReading !== undefined ? item.currentReading : null,
      consumption,
      rate: item.rate !== undefined ? item.rate : null,
    };

    if (existingId) {
      rowsToUpdate.push({ id: existingId, ...row });
    } else {
      rowsToInsert.push(row);
    }
  }

  if (rowsToInsert.length > 0) {
    const { error: insErr } = await supabase.from('bills').insert(rowsToInsert);
    if (insErr) console.error('Bulk insert bills error:', insErr);
  }

  if (rowsToUpdate.length > 0) {
    await Promise.all(
      rowsToUpdate.map((r) =>
        supabase
          .from('bills')
          .update(r)
          .eq('id', r.id)
      )
    );
  }

  notifyLedgerUpdated();
  return rowsToInsert.length + rowsToUpdate.length;
}

/**
 * Delete a specific bill item
 */
export async function deleteBillItem(billId: string): Promise<void> {
  const { error } = await supabase.from('bills').delete().eq('id', billId);
  if (error) throw error;
  notifyLedgerUpdated();
}

/**
 * Update or upsert a specific itemized bill item (e.g. RENT, WATER, GARBAGE, ELECTRICITY)
 */
export async function updateBillItem({
  billId,
  tenantId,
  unitId,
  organizationId,
  propertyId,
  period,
  billType,
  amount,
  description,
  previousReading,
  currentReading,
  rate,
}: {
  billId?: string | null;
  tenantId: string;
  unitId?: string | null;
  organizationId: string;
  propertyId?: string | null;
  period: string;
  billType: string;
  amount: number;
  description?: string | null;
  previousReading?: number | null;
  currentReading?: number | null;
  rate?: number | null;
}): Promise<void> {
  const consumption = (currentReading !== undefined && currentReading !== null && previousReading !== undefined && previousReading !== null)
    ? Math.max(0, currentReading - previousReading)
    : null;

  let computedAmount = amount;
  if ((billType === 'WATER' || billType === 'ELECTRICITY') && consumption !== null && rate && rate > 0) {
    computedAmount = consumption * rate;
  }

  if (billId) {
    const { error } = await supabase
      .from('bills')
      .update({
        amount: computedAmount,
        description: description || null,
        previous_reading: previousReading !== undefined ? previousReading : null,
        current_reading: currentReading !== undefined ? currentReading : null,
        consumption,
        rate: rate !== undefined ? rate : null,
      })
      .eq('id', billId);

    if (error) throw error;
    notifyLedgerUpdated();
  } else {
    // If no billId present, create or upsert bill item
    await createBillItem({
      tenantId,
      unitId,
      organizationId,
      propertyId,
      period,
      billType,
      amount: computedAmount,
      description: description || undefined,
      previousReading: previousReading !== undefined && previousReading !== null ? previousReading : undefined,
      currentReading: currentReading !== undefined && currentReading !== null ? currentReading : undefined,
      rate: rate !== undefined && rate !== null ? rate : undefined,
    });
  }
}

/**
 * Dispatch real-time ledger update event to all active UI listeners and components
 */
export function notifyLedgerUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('apatma_ledger_updated'));
    window.dispatchEvent(new Event('storage'));
  }
}

/**
 * Update or save month record:
 * Updates or creates a bill and/or payment for the specified billing period.
 */
export async function updateMonthRecord({
  tenantId,
  unitId,
  organizationId,
  propertyId,
  period,
  paid,
  balance,
  paymentMethod,
  reference,
}: {
  tenantId: string;
  unitId?: string | null;
  organizationId?: string;
  propertyId?: string | null;
  period: string; // e.g. 2026-09
  paid: number;
  balance: number;
  paymentMethod?: string;
  reference?: string;
}): Promise<void> {
  // 1. Resolve real property_id and organization_id if missing or default fallback
  let resolvedPropertyId = propertyId;
  let resolvedOrgId = organizationId;

  if (!resolvedPropertyId || resolvedPropertyId.startsWith('00000000-')) {
    if (unitId) {
      const { data: uData } = await supabase.from('units').select('property_id').eq('id', unitId).maybeSingle();
      if (uData?.property_id) resolvedPropertyId = uData.property_id;
    }
    if (!resolvedPropertyId || resolvedPropertyId.startsWith('00000000-')) {
      const { data: pData } = await supabase.from('properties').select('id').limit(1).maybeSingle();
      if (pData?.id) resolvedPropertyId = pData.id;
    }
  }

  if (!resolvedOrgId || resolvedOrgId.startsWith('00000000-')) {
    const { data: tData } = await supabase.from('tenants').select('organization_id').eq('id', tenantId).maybeSingle();
    if (tData?.organization_id) resolvedOrgId = tData.organization_id;
    if (!resolvedOrgId || resolvedOrgId.startsWith('00000000-')) {
      resolvedOrgId = (await getCurrentUserOrgId()) || undefined;
    }
  }
  resolvedPropertyId = resolvedPropertyId || '00000000-0000-0000-0000-000000000001';

  // 1.5 Dynamically fetch unit & unit type to get exact attached base rent amount
  let configuredRent = 15000;
  let targetUnitId = unitId;

  if (tenantId) {
    const { data: tData } = await supabase
      .from('tenants')
      .select('unit_id, units(id, rent_amount, unit_type)')
      .eq('id', tenantId)
      .maybeSingle();

    if (tData) {
      if (!targetUnitId && tData.unit_id) {
        targetUnitId = tData.unit_id;
      }
      const u = tData.units as any;
      if (u) {
        const uRent = Number(u.rent_amount) || 0;
        if (uRent > 0) {
          configuredRent = uRent;
        } else if (u.unit_type) {
          const appSettings = await getAppSettings();
          configuredRent = getDefaultRentForUnitType(u.unit_type, appSettings);
        }
      }
    }
  }

  if ((!configuredRent || configuredRent === 15000) && targetUnitId) {
    const { data: uData } = await supabase
      .from('units')
      .select('rent_amount, unit_type')
      .eq('id', targetUnitId)
      .maybeSingle();
    if (uData) {
      const uRent = Number(uData.rent_amount) || 0;
      if (uRent > 0) {
        configuredRent = uRent;
      } else if (uData.unit_type) {
        const appSettings = await getAppSettings();
        configuredRent = getDefaultRentForUnitType(uData.unit_type, appSettings);
      }
    }
  }

  // 2. Check if a rent bill exists for this period
  const { data: existingBills } = await supabase
    .from('bills')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('billing_period', period)
    .eq('bill_type', 'RENT');

  let billId: string | null = null;
  const billStatus = balance <= 0 && paid > 0 ? 'PAID' : paid > 0 ? 'PARTIAL_PAID' : 'SENT';

  if (existingBills && existingBills.length > 0) {
    billId = existingBills[0].id;
    await supabase
      .from('bills')
      .update({
        amount: configuredRent,
        status: billStatus,
      })
      .eq('id', billId);
  } else {
    const [yearStr, monthStr] = period.split('-');
    const dueDate = `${yearStr}-${monthStr}-15`;

    const { data: newBill, error: insertBillErr } = await supabase
      .from('bills')
      .insert([
        {
          organization_id: resolvedOrgId,
          property_id: resolvedPropertyId,
          unit_id: targetUnitId || '00000000-0000-0000-0000-000000000001',
          tenant_id: tenantId,
          bill_type: 'RENT',
          amount: configuredRent,
          billing_period: period,
          due_date: dueDate,
          status: billStatus,
        },
      ])
      .select()
      .maybeSingle();

    if (insertBillErr) {
      console.error('Error inserting RENT bill:', insertBillErr);
    }
    if (newBill) {
      billId = newBill.id;
    }
  }

  // 3. Calculate exact month start and end dates (e.g. Feb has 28 days, Apr has 30 days)
  const [yStr, mStr] = period.split('-');
  const yearNum = parseInt(yStr, 10);
  const monthNum = parseInt(mStr, 10);
  const lastDay = new Date(yearNum, monthNum, 0).getDate(); // 28, 29, 30, or 31

  const monthStartDate = `${period}-01T00:00:00.000Z`;
  const monthEndDate = `${period}-${String(lastDay).padStart(2, '0')}T23:59:59.999Z`;

  // 4. Query existing payments for this month / bill
  let existingPayments: any[] = [];
  if (billId) {
    const { data: pByBill } = await supabase.from('payments').select('*').eq('bill_id', billId);
    if (pByBill && pByBill.length > 0) existingPayments = pByBill;
  }
  if (existingPayments.length === 0) {
    const { data: pByDate } = await supabase
      .from('payments')
      .select('*')
      .eq('tenant_id', tenantId)
      .gte('payment_date', monthStartDate)
      .lte('payment_date', monthEndDate);
    if (pByDate) existingPayments = pByDate;
  }

  // 4. Ensure bill_id exists (payments table requires a non-null bill_id)
  if (!billId && tenantId) {
    const { data: anyBill } = await supabase
      .from('bills')
      .select('id')
      .eq('tenant_id', tenantId)
      .limit(1)
      .maybeSingle();
    if (anyBill?.id) {
      billId = anyBill.id;
    }
  }

  if (existingPayments && existingPayments.length > 0) {
    const paymentToUpdate = existingPayments[0];
    if (paid > 0) {
      const refToSave = reference && reference.trim() ? reference.trim() : paymentToUpdate.reference || `REC-${period.replace('-', '')}`;
      const { error: payUpdateErr } = await supabase
        .from('payments')
        .update({
          amount: paid,
          bill_id: billId || paymentToUpdate.bill_id,
          unit_id: targetUnitId || unitId || paymentToUpdate.unit_id,
          tenant_id: tenantId || paymentToUpdate.tenant_id,
          payment_method: paymentMethod || paymentToUpdate.payment_method || 'MPESA',
          reference: refToSave,
          status: 'COMPLETED',
        })
        .eq('id', paymentToUpdate.id);

      if (payUpdateErr) {
        console.error('Error updating payment record:', payUpdateErr);
      }
    } else {
      await supabase.from('payments').delete().eq('id', paymentToUpdate.id);
    }
  } else if (paid > 0) {
    const refToSave = reference && reference.trim() ? reference.trim() : `REC-${period.replace('-', '')}`;
    const { error: payInsertErr } = await supabase.from('payments').insert([
      {
        organization_id: resolvedOrgId,
        bill_id: billId,
        tenant_id: tenantId,
        unit_id: targetUnitId || unitId || '00000000-0000-0000-0000-000000000001',
        amount: paid,
        payment_method: paymentMethod || 'MPESA',
        reference: refToSave,
        payment_date: `${period}-05T12:00:00.000Z`,
        status: 'COMPLETED',
      },
    ]);
    if (payInsertErr) {
      console.error('Error inserting payment record:', payInsertErr);
    }
  }
  notifyLedgerUpdated();
}

/**
 * Water bill reading helper
 */
export interface WaterBillEntryInput {
  unitId: string;
  unitNumber?: string;
  floorName?: string;
  tenantId?: string | null;
  period?: string; // YYYY-MM
  previousReading?: number;
  currentReading?: number;
  consumption?: number;
  rate?: number;
  amount?: number;
  description?: string;
  organizationId?: string;
  propertyId?: string;
}

/**
 * Fetch all WATER bills for a specific period (e.g. '2026-09') across all units
 */
export async function fetchWaterBillsForPeriod(period: string, propertyId?: string): Promise<MonthBill[]> {
  let query = supabase
    .from('bills')
    .select('*')
    .eq('bill_type', 'WATER')
    .eq('billing_period', period);

  if (propertyId && propertyId !== 'ALL') {
    query = query.eq('property_id', propertyId);
  }

  const { data, error } = await query;
  if (error) {
    console.error('Error fetching water bills for period:', error);
    return [];
  }
  return data || [];
}

export async function batchSaveWaterBills(
  input: { period: string; entries: WaterBillEntryInput[]; propertyId?: string; organizationId?: string; silent?: boolean } | string,
  entriesArg?: WaterBillEntryInput[],
  propertyIdArg?: string,
  organizationIdArg?: string,
  silentArg?: boolean
): Promise<void> {
  if (typeof input === 'object') {
    return saveWaterBillReadings(input.period, input.entries, input.propertyId, input.organizationId, input.silent);
  }
  return saveWaterBillReadings(input, entriesArg || [], propertyIdArg, organizationIdArg, silentArg);
}

/**
 * Save / update water meter readings for a period in bulk (Optimized Batch Pipeline)
 */
export async function saveWaterBillReadings(
  period: string,
  entries: WaterBillEntryInput[],
  propertyId?: string,
  organizationId?: string,
  silent?: boolean
): Promise<void> {
  if (!entries || entries.length === 0) return;

  const [yearStr, monthStr] = period.split('-');
  const y = parseInt(yearStr, 10);
  const m = parseInt(monthStr, 10);
  const computedDueDate = `${yearStr}-${monthStr}-15`;
  const priorPeriod = (y && m) ? (m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`) : '';

  // Extract non-empty unit IDs
  const validEntries = entries.filter((e) => Boolean(e.unitId));
  const unitIds = validEntries.map((e) => e.unitId);

  // Phase 1: Parallel Pre-fetching (~50ms total for all building units)
  const [
    orgIdRes,
    propRes,
    tenantsRes,
    billsRes,
    fallbackTenantRes,
  ] = await Promise.all([
    (!organizationId || organizationId.startsWith('00000000-')) ? getCurrentUserOrgId() : Promise.resolve(organizationId),
    (!propertyId || propertyId.startsWith('00000000-')) ? supabase.from('properties').select('id').limit(1).maybeSingle() : Promise.resolve({ data: { id: propertyId } }),
    supabase.from('tenants').select('id, unit_id, move_in_date').in('unit_id', unitIds),
    supabase.from('bills').select('*').eq('bill_type', 'WATER').in('billing_period', [period, priorPeriod]).in('unit_id', unitIds),
    supabase.from('tenants').select('id').limit(1).maybeSingle(),
  ]);

  const targetOrgId = typeof orgIdRes === 'string' ? orgIdRes : organizationId;
  const targetPropertyId = propRes?.data?.id || propertyId || 'b68f5645-aae8-4d31-9b69-52774c1cf4fb';
  const fallbackTenantId = fallbackTenantRes?.data?.id || '00000000-0000-0000-0000-000000000302';

  const tenantMap = new Map<string, string>();
  const tenantMoveInMap = new Map<string, string>();
  (tenantsRes.data || []).forEach((t) => {
    if (t.unit_id && t.id) {
      tenantMap.set(t.unit_id, t.id);
      if (t.move_in_date) tenantMoveInMap.set(t.id, t.move_in_date);
    }
  });

  const currentBillsMap = new Map<string, any[]>();
  const priorBillsMap = new Map<string, any[]>();

  (billsRes.data || []).forEach((b) => {
    if (b.billing_period === period) {
      const list = currentBillsMap.get(b.unit_id) || [];
      list.push(b);
      currentBillsMap.set(b.unit_id, list);
    } else if (b.billing_period === priorPeriod) {
      const list = priorBillsMap.get(b.unit_id) || [];
      list.push(b);
      priorBillsMap.set(b.unit_id, list);
    }
  });

  const dbOperations: Array<Promise<any>> = [];
  const extraIdsToDelete: string[] = [];

  // Phase 2: In-Memory Pipeline Assembly
  for (const entry of validEntries) {
    const prevR = entry.previousReading ?? 0;
    const currR = entry.currentReading ?? 0;
    const rateVal = entry.rate ?? 200;
    const consumption = entry.consumption !== undefined && entry.consumption !== null
      ? Number(entry.consumption)
      : Math.max(0, currR - prevR);
    const amt = entry.amount !== undefined ? entry.amount : consumption * rateVal;
    const defaultDesc = prevR > 0 || currR > 0
      ? `Water Consumption (${prevR} -> ${currR}, ${consumption} units @ KES ${rateVal}/unit)`
      : `Water Consumption (${consumption} units @ KES ${rateVal}/unit)`;

    const targetUnitId = entry.unitId;
    const targetTenantId = entry.tenantId || tenantMap.get(targetUnitId) || fallbackTenantId;

    const existingCurrent = currentBillsMap.get(targetUnitId) || [];
    if (existingCurrent.length > 0) {
      // Update primary current water bill
      dbOperations.push(
        Promise.resolve(
          supabase
            .from('bills')
            .update({
              amount: amt,
              previous_reading: prevR,
              current_reading: currR,
              consumption,
              rate: rateVal,
              description: entry.description || defaultDesc,
              unit_id: targetUnitId,
              tenant_id: targetTenantId,
            })
            .eq('id', existingCurrent[0].id)
        )
      );

      if (existingCurrent.length > 1) {
        existingCurrent.slice(1).forEach((b) => extraIdsToDelete.push(b.id));
      }
    } else {
      // Insert new current water bill
      dbOperations.push(
        Promise.resolve(
          supabase.from('bills').insert([
            {
              organization_id: targetOrgId || organizationId,
              property_id: targetPropertyId,
              unit_id: targetUnitId,
              tenant_id: targetTenantId,
              bill_type: 'WATER',
              amount: amt,
              description: entry.description || defaultDesc,
              billing_period: period,
              due_date: computedDueDate,
              status: 'SENT',
              previous_reading: prevR,
              current_reading: currR,
              consumption,
              rate: rateVal,
            },
          ])
        )
      );
    }

    // Sync prior period water bill
    if (prevR > 0 && priorPeriod) {
      const existingPrior = priorBillsMap.get(targetUnitId) || [];
      if (existingPrior.length > 0) {
        const priorBill = existingPrior[0];
        if (Number(priorBill.current_reading) !== prevR) {
          const priorPrev = Number(priorBill.previous_reading || 0);
          const priorCons = Math.max(0, prevR - priorPrev);
          const priorRate = Number(priorBill.rate || rateVal);
          const priorAmt = priorCons * priorRate;
          const priorDesc = priorPrev > 0 || prevR > 0
            ? `Water Consumption (${priorPrev} -> ${prevR}, ${priorCons} units @ KES ${priorRate}/unit)`
            : `Water Consumption (${priorCons} units @ KES ${priorRate}/unit)`;

          dbOperations.push(
            Promise.resolve(
              supabase
                .from('bills')
                .update({
                  current_reading: prevR,
                  consumption: priorCons,
                  amount: priorAmt,
                  description: priorDesc,
                })
                .eq('id', priorBill.id)
            )
          );
        }
      } else {
        const tenantMoveIn = tenantMoveInMap.get(targetTenantId);
        const isPriorBeforeMoveIn = tenantMoveIn ? priorPeriod < tenantMoveIn.slice(0, 7) : false;

        // Never fabricate prior bills for a tenant before their move-in date
        if (!isPriorBeforeMoveIn) {
          const [pYear, pMonth] = priorPeriod.split('-');
          const priorDueDate = `${pYear}-${pMonth}-15`;
          dbOperations.push(
            Promise.resolve(
              supabase.from('bills').insert([
                {
                  organization_id: targetOrgId || organizationId,
                  property_id: targetPropertyId,
                  unit_id: targetUnitId,
                  tenant_id: targetTenantId,
                  bill_type: 'WATER',
                  amount: prevR * rateVal,
                  description: `Water Consumption (0 -> ${prevR}, ${prevR} units @ KES ${rateVal}/unit)`,
                  billing_period: priorPeriod,
                  due_date: priorDueDate,
                  status: 'SENT',
                  previous_reading: 0,
                  current_reading: prevR,
                  consumption: prevR,
                  rate: rateVal,
                },
              ])
            )
          );
        }
      }
    }
  }

  if (extraIdsToDelete.length > 0) {
    dbOperations.push(
      Promise.resolve(supabase.from('bills').delete().in('id', extraIdsToDelete))
    );
  }

  // Phase 3: Concurrent Execution (~100ms total)
  await Promise.all(dbOperations);

  if (!silent) {
    notifyLedgerUpdated();
  }
}

export interface UnitYearLedgerRow {
  unitId: string;
  unitNumber: string;
  floorNumber: string;
  unitType: string;
  rentAmount: number;
  garbageAmount: number;
  unitStatus: string;
  tenantId: string | null;
  tenantName: string | null;
  tenantPhone: string | null;
  tenantEmail: string | null;
  tenantWhatsapp: string | null;
  tenantMoveInDate: string | null;
  months: MonthData[];
  totalBilled: number;
  totalPaid: number;
  totalBalance: number;
}

/**
 * Helper to check if a month (0-11) in a given year is strictly BEFORE a tenant's move-in date.
 */
export function isMonthBeforeMoveIn(
  moveInDateStr: string | null | undefined,
  year: number,
  monthIndex: number
): boolean {
  if (!moveInDateStr || !moveInDateStr.trim()) return false;
  const cleanStr = moveInDateStr.split('T')[0];
  const parts = cleanStr.split(/[-/.]/);
  if (parts.length === 3) {
    let moveInYear: number, moveInMonthIndex: number;
    if (parts[0].length === 4) {
      moveInYear = parseInt(parts[0], 10);
      moveInMonthIndex = parseInt(parts[1], 10) - 1;
    } else {
      moveInYear = parseInt(parts[2], 10);
      moveInMonthIndex = parseInt(parts[1], 10) - 1;
    }

    if (!isNaN(moveInYear) && !isNaN(moveInMonthIndex)) {
      if (year < moveInYear) return true;
      if (year === moveInYear && monthIndex < moveInMonthIndex) return true;
      return false;
    }
  }

  const d = new Date(moveInDateStr);
  if (isNaN(d.getTime())) return false;

  const moveInYear = d.getUTCFullYear();
  const moveInMonthIndex = d.getUTCMonth();

  if (year < moveInYear) return true;
  if (year === moveInYear && monthIndex < moveInMonthIndex) return true;
  return false;
}

/**
 * Helper to check if a month (0-11) in a given year is strictly AFTER a tenant's move-out date.
 */
export function isMonthAfterMoveOut(
  moveOutDateStr: string | null | undefined,
  year: number,
  monthIndex: number
): boolean {
  if (!moveOutDateStr || !moveOutDateStr.trim()) return false;
  const cleanStr = moveOutDateStr.split('T')[0];
  const parts = cleanStr.split(/[-/.]/);
  if (parts.length === 3) {
    let moveOutYear: number, moveOutMonthIndex: number;
    if (parts[0].length === 4) {
      moveOutYear = parseInt(parts[0], 10);
      moveOutMonthIndex = parseInt(parts[1], 10) - 1;
    } else {
      moveOutYear = parseInt(parts[2], 10);
      moveOutMonthIndex = parseInt(parts[1], 10) - 1;
    }

    if (!isNaN(moveOutYear) && !isNaN(moveOutMonthIndex)) {
      if (year > moveOutYear) return true;
      if (year === moveOutYear && monthIndex > moveOutMonthIndex) return true;
      return false;
    }
  }

  const d = new Date(moveOutDateStr);
  if (isNaN(d.getTime())) return false;

  const moveOutYear = d.getUTCFullYear();
  const moveOutMonthIndex = d.getUTCMonth();

  if (year > moveOutYear) return true;
  if (year === moveOutYear && monthIndex > moveOutMonthIndex) return true;
  return false;
}

/**
 * Helper to check if a tenant was actively occupying a unit during a specific year and month (0-11)
 * based on move_in_date and move_out_date.
 */
export function isTenantActiveInMonth(tenant: any, year: number, monthIndex: number): boolean {
  if (!tenant) return false;

  const monthStart = new Date(year, monthIndex, 1);
  const monthEnd = new Date(year, monthIndex + 1, 0, 23, 59, 59);

  // Check Move-In Date
  if (tenant.move_in_date) {
    const moveIn = new Date(tenant.move_in_date);
    if (!isNaN(moveIn.getTime()) && moveIn > monthEnd) {
      return false;
    }
  }

  // Check Move-Out Date
  if (tenant.move_out_date) {
    const moveOut = new Date(tenant.move_out_date);
    if (!isNaN(moveOut.getTime()) && moveOut < monthStart) {
      return false;
    }
  }

  return true;
}

/**
 * Fetch all units and their 12-month Jan - Dec billing matrix for a specific year.
 */
export async function getAllUnitsYearLedger(
  year: number,
  propertyId?: string,
  cachedUnits?: Unit[],
  cachedTenants?: Tenant[],
  cachedSettings?: any
): Promise<UnitYearLedgerRow[]> {
  const startPeriod = `${year}-01`;
  const endPeriod = `${year}-12`;
  const startDate = `${year}-01-01T00:00:00.000Z`;
  const endDate = `${year}-12-31T23:59:59.999Z`;

  let billsQuery = supabase.from('bills').select('*').gte('billing_period', startPeriod).lte('billing_period', endPeriod);
  let paymentsQuery = supabase
    .from('payments')
    .select('*')
    .gte('payment_date', startDate)
    .lte('payment_date', endDate)
    .neq('status', 'CANCELLED')
    .neq('status', 'REJECTED');

  if (propertyId && propertyId !== 'ALL') {
    billsQuery = billsQuery.eq('property_id', propertyId);
  }

  const queries: PromiseLike<any>[] = [billsQuery, paymentsQuery];

  const hasUnits = Boolean(cachedUnits && cachedUnits.length > 0);
  const hasTenants = Boolean(cachedTenants && cachedTenants.length > 0);
  const hasSettings = Boolean(cachedSettings);

  if (!hasUnits) {
    let unitsQuery = supabase.from('units').select('*').order('unit_number', { ascending: true });
    if (propertyId && propertyId !== 'ALL') {
      unitsQuery = unitsQuery.eq('property_id', propertyId);
    }
    queries.push(unitsQuery);
  }

  if (!hasTenants) {
    queries.push(supabase.from('tenants').select('*'));
  }

  if (!hasSettings) {
    queries.push(getAppSettings());
  }

  const results = await Promise.all(queries);
  const bills: any[] = results[0]?.data || [];
  const rawPayments: any[] = results[1]?.data || [];

  // Filter out cancelled or rejected payments, and exclude security deposits from rent matrix
  const payments: any[] = rawPayments.filter((p: any) => {
    if (p.status === 'CANCELLED' || p.status === 'REJECTED' || p.status === 'FAILED') return false;
    if (p.notes && p.notes.includes('[REJECTED_BY_ADMIN]')) return false;
    if (isSecurityDepositPayment(p)) return false; // Security Deposits do not settle monthly rent
    return true;
  });

  const billIdToPeriodMap = new Map<string, string>();
  bills.forEach((b: any) => {
    if (b.id && b.billing_period) {
      billIdToPeriodMap.set(b.id, b.billing_period);
    }
  });

  let nextIdx = 2;
  const units: Unit[] = hasUnits ? cachedUnits! : (results[nextIdx++]?.data || []);
  const tenants: Tenant[] = hasTenants ? cachedTenants! : (results[nextIdx++]?.data || []);
  const appSettings: any = hasSettings ? cachedSettings : (results[nextIdx++] || {});

  const rows: UnitYearLedgerRow[] = units.map((u) => {
    // Find all tenants assigned to this unit
    const unitTenants = tenants.filter((t) => t.unit_id === u.id);
    const activeTenant = unitTenants.find((t) => t.status === 'ACTIVE') || unitTenants[0] || null;

    const derivedStatus: 'OCCUPIED' | 'VACANT' | 'MAINTENANCE' = activeTenant
      ? 'OCCUPIED'
      : u.status === 'MAINTENANCE'
      ? 'MAINTENANCE'
      : 'VACANT';

    const defaultRent = getDefaultRentForUnitType(u.unit_type, appSettings);
    const defaultGarbage = appSettings.defaultGarbageFee || 200;
    const effectiveRent = Number(u.rent_amount) > 0 ? Number(u.rent_amount) : defaultRent;
    const effectiveGarbage = Number(u.garbage_amount) > 0 ? Number(u.garbage_amount) : defaultGarbage;

    const months: MonthData[] = [];
    let totalBilled = 0;
    let totalPaid = 0;
    let unitRunningCredit = 0;

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIndex = now.getMonth();

    for (let m = 0; m < 12; m++) {
      const monthNum = String(m + 1).padStart(2, '0');
      const period = `${year}-${monthNum}`;
      const monthName = MONTH_NAMES[m];

      const isFutureMonth = year > currentYear || (year === currentYear && m > currentMonthIndex);

      // Find tenant active specifically during this month
      const monthTenant = unitTenants.find((t) => isTenantActiveInMonth(t, year, m));
      const targetTenantForMonth = monthTenant || activeTenant;

      const isBeforeMoveIn = isMonthBeforeMoveIn(targetTenantForMonth?.move_in_date || targetTenantForMonth?.created_at, year, m);
      const isAfterMoveOut = isMonthAfterMoveOut(targetTenantForMonth?.move_out_date, year, m);

      const mBills = bills.filter((b) => {
        if (b.billing_period !== period) return false;
        if (isBeforeMoveIn && targetTenantForMonth && b.tenant_id === targetTenantForMonth.id) return false;
        return b.unit_id === u.id || (targetTenantForMonth && b.tenant_id === targetTenantForMonth.id);
      });

      const hasRentBill = mBills.some((b) => b.bill_type === 'RENT');
      const hasGarbageBill = mBills.some((b) => b.bill_type === 'GARBAGE');

      let mBilledSum = 0;
      const hasSavedBills = mBills.some((b) => {
        const amt = Number(b.amount) || 0;
        const currR = Number(b.current_reading) || 0;
        const cons = Number(b.consumption) || 0;
        return amt > 0 || currR > 0 || cons > 0;
      });

      if (monthTenant && !isBeforeMoveIn && !isAfterMoveOut) {
        // For future months, only calculate actual saved bills, NEVER auto-bill rent or garbage
        if (isFutureMonth) {
          mBilledSum = mBills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);
        } else {
          const rentComponent = hasRentBill
            ? Number(mBills.find((b) => b.bill_type === 'RENT')?.amount) || effectiveRent
            : effectiveRent;

          const garbageComponent = hasGarbageBill
            ? Number(mBills.find((b) => b.bill_type === 'GARBAGE')?.amount) || effectiveGarbage
            : effectiveGarbage;

          const otherBillsSum = mBills
            .filter((b) => !['RENT', 'GARBAGE'].includes(b.bill_type))
            .reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

          // Automatically include configured custom fixed utilities if not explicitly billed
          const effectiveUtilities = getEffectiveUtilities(appSettings);
          const customFixedUtilitiesSum = effectiveUtilities
            .filter((util) => util.type === 'fixed' && util.id !== 'util_garbage' && !util.name.toLowerCase().includes('garbage'))
            .reduce((sum, util) => {
              const hasExplicitBill = mBills.some(
                (b) => b.bill_type.toLowerCase() === util.name.toLowerCase() || b.description?.toLowerCase().includes(util.name.toLowerCase())
              );
              return hasExplicitBill ? sum : sum + util.rate;
            }, 0);

          mBilledSum = rentComponent + garbageComponent + customFixedUtilitiesSum + otherBillsSum;
        }
      } else if (isBeforeMoveIn || isAfterMoveOut) {
        // Do not auto-bill rent/garbage for months before tenant moved in or after move-out
        mBilledSum = 0;
      } else {
        mBilledSum = mBills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);
      }

      const mPayments = payments.filter((p) => {
        const matchUnit = p.unit_id === u.id;
        const matchTenant = (monthTenant && p.tenant_id === monthTenant.id) || (activeTenant && p.tenant_id === activeTenant.id);
        if (!matchUnit && !matchTenant) return false;

        let targetPeriod = '';
        if (p.period && /^\d{4}-\d{2}$/.test(p.period.trim())) {
          targetPeriod = p.period.trim();
        } else if (p.bill_id && billIdToPeriodMap.has(p.bill_id)) {
          targetPeriod = billIdToPeriodMap.get(p.bill_id)!;
        } else if (p.payment_date) {
          targetPeriod = p.payment_date.slice(0, 7);
        }
        return targetPeriod === period;
      });

      const mPaidSum = mPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

      // Apply accumulated overpayment credit to current month's bill
      let creditApplied = 0;
      if (unitRunningCredit > 0 && mBilledSum > 0) {
        creditApplied = Math.min(mBilledSum, unitRunningCredit);
        unitRunningCredit -= creditApplied;
      }

      const netBilledAfterCredit = Math.max(0, mBilledSum - creditApplied);
      let monthOverpaid = 0;
      let mBalance = 0;

      if (mPaidSum > netBilledAfterCredit) {
        monthOverpaid = mPaidSum - netBilledAfterCredit;
        unitRunningCredit += monthOverpaid;
        mBalance = 0;
      } else {
        mBalance = netBilledAfterCredit - mPaidSum;
      }

      let status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'CLEAR' = 'CLEAR';
      if (mBilledSum > 0) {
        if (mBalance <= 0) {
          status = 'PAID';
        } else if (mPaidSum > 0 || creditApplied > 0) {
          status = 'PARTIAL';
        } else {
          status = 'UNPAID';
        }
      } else if (mPaidSum > 0 || unitRunningCredit > 0) {
        status = 'PAID';
      }

      totalBilled += mBilledSum;
      totalPaid += mPaidSum;

      months.push({
        monthIndex: m,
        monthName,
        period,
        billed: mBilledSum,
        paid: mPaidSum,
        balance: mBalance,
        status,
        isOccupied: Boolean(monthTenant) && !isBeforeMoveIn && !isAfterMoveOut,
        isBeforeMoveIn,
        isAfterMoveOut,
        billIds: mBills.map((b) => b.id),
        paymentIds: mPayments.map((p) => p.id),
        bills: mBills as MonthBill[],
        payments: mPayments,
        creditApplied,
        overpaid: monthOverpaid,
        carriedCredit: unitRunningCredit,
      });
    }

    const totalBalance = Math.max(0, totalBilled - totalPaid);

    return {
      unitId: u.id,
      unitNumber: u.unit_number,
      floorNumber: resolveUnitFloor(u, appSettings.buildingFloors),
      unitType: u.unit_type || 'ONE_BEDROOM',
      rentAmount: effectiveRent,
      garbageAmount: effectiveGarbage,
      unitStatus: derivedStatus,
      tenantId: activeTenant ? activeTenant.id : null,
      tenantName: activeTenant ? activeTenant.name : null,
      tenantPhone: activeTenant ? activeTenant.phone : null,
      tenantEmail: activeTenant ? activeTenant.email || null : null,
      tenantWhatsapp: activeTenant ? activeTenant.whatsapp_number || activeTenant.phone : null,
      tenantMoveInDate: activeTenant ? activeTenant.move_in_date || activeTenant.created_at || null : null,
      months,
      totalBilled,
      totalPaid,
      totalBalance,
    };
  });

  return rows.sort((a, b) => compareUnitsOrRowsByFloor(a.floorNumber, a.unitNumber, b.floorNumber, b.unitNumber));
}

export interface GenerateStatementInput {
  propertyName: string;
  monthName: string;
  year: number;
  unitNumber: string;
  unitType?: string | null;
  tenantName?: string | null;
  itemizedCharges: Array<{ label: string; amount: number; description?: string }>;
  currentMonthBilled: number;
  previousArrears: number;
  priorArrearsBreakdownText?: string;
  creditApplied?: number;
  overpaidCredit?: number;
  carriedCredit?: number;
  totalPayable: number;
  totalPaid: number;
  remainingBalance: number;
  isPaid: boolean;
  isPartial: boolean;
  reference?: string | null;
  paymentMethods?: PaymentMethodConfig[];
  paymentInstructionsText?: string;
  invoiceLink?: string;
  tenantId?: string | null;
  unitId?: string | null;
  propertyId?: string | null;
  organizationId?: string | null;
  dueDate?: string;
  invoiceNumber?: string;
  moveInDate?: string | null;
  monthsData?: any[];
}

/**
 * Generate formatted, aesthetic invoice statement text for copy/WhatsApp/SMS/Email
 */
export function generateStatementTextMessage(input: GenerateStatementInput): string {
  const {
    propertyName,
    monthName,
    year,
    unitNumber,
    unitType,
    tenantName,
    itemizedCharges,
    currentMonthBilled,
    previousArrears,
    priorArrearsBreakdownText,
    creditApplied = 0,
    overpaidCredit = 0,
    carriedCredit = 0,
    totalPayable,
    totalPaid,
    remainingBalance,
    paymentMethods,
    paymentInstructionsText,
  } = input;

  const propHeader = `*${propertyName.toUpperCase()} MANAGEMENT*`;
  const periodStr = `${monthName} ${year}`;
  const unitDesc = unitType ? `Unit ${unitNumber} (${formatUnitTypeFull(unitType)})` : `Unit ${unitNumber}`;
  const resident = tenantName || 'Resident';

  const chargesList =
    itemizedCharges.length > 0
      ? itemizedCharges
          .map((c) => `• ${c.label}: KES ${c.amount.toLocaleString()}${c.description ? ` (${c.description})` : ''}`)
          .join('\n')
      : `• Base Rent & Services: KES ${currentMonthBilled.toLocaleString()}`;

  const arrearsSection =
    previousArrears > 0
      ? `• Prior Arrears: KES ${previousArrears.toLocaleString()}\n${
          priorArrearsBreakdownText ? `${priorArrearsBreakdownText}\n` : ''
        }`
      : `• Prior Arrears: KES 0\n`;

  let carryForwardLine = `• Carry Forward Credit: KES 0`;
  if (carriedCredit > 0 && creditApplied > 0) {
    carryForwardLine = `• Carry Forward Credit: +KES ${carriedCredit.toLocaleString()} (-KES ${creditApplied.toLocaleString()} Applied)`;
  } else if (carriedCredit > 0) {
    carryForwardLine = `• Carry Forward Credit: +KES ${carriedCredit.toLocaleString()}`;
  } else if (overpaidCredit > 0) {
    carryForwardLine = `• Carry Forward Credit: +KES ${overpaidCredit.toLocaleString()} (Overpayment)`;
  } else if (creditApplied > 0) {
    carryForwardLine = `• Carry Forward Credit: -KES ${creditApplied.toLocaleString()} (Prepaid Credit Applied)`;
  }

  const paymentInstructionsBlock = paymentInstructionsText
    ? paymentInstructionsText
    : formatPaymentMethodsText(paymentMethods, unitNumber, propertyName);

  // Generate public invoice URL
  const onlineInvoiceUrl =
    input.invoiceLink ||
    buildInvoiceShareUrl({
      p: propertyName,
      u: unitNumber,
      ut: unitType,
      t: resident,
      m: periodStr,
      inv: input.invoiceNumber || `INV-${year}-${unitNumber.replace(/[^a-zA-Z0-9]/g, '')}`,
      due: input.dueDate || `05 ${monthName} ${year}`,
      billed: currentMonthBilled,
      paid: totalPaid,
      bal: remainingBalance,
      arr: previousArrears,
      cr: (creditApplied || 0) + (carriedCredit || 0),
      items: itemizedCharges.map((c) => ({
        name: c.label,
        amount: c.amount,
        desc: c.description,
      })),
      payInstructions: paymentInstructionsBlock,
      paybill: paymentMethods?.find((m) => m.category === 'MPESA_PAYBILL' || m.category === 'MPESA_TILL')?.businessNumber,
      accNumber: unitNumber,
      tid: input.tenantId || undefined,
      uid: input.unitId || undefined,
      pid: input.propertyId || undefined,
      orgId: input.organizationId || undefined,
      moveInDate: input.moveInDate || undefined,
      monthsData: input.monthsData,
    });

  const onlineLinkSection = onlineInvoiceUrl
    ? `\n*View & Download Invoice Statements Online:*\n${onlineInvoiceUrl}\n`
    : '';

  return `${propHeader}
*OFFICIAL INVOICE STATEMENT — ${periodStr.toUpperCase()}*
---------------------------------------------
*Unit:* ${unitDesc}
*Resident:* ${resident}
*Billing Period:* ${periodStr}

*CHARGES BREAKDOWN*
${chargesList}

*ACCOUNT SUMMARY*
${arrearsSection}• Current Month Billed: KES ${currentMonthBilled.toLocaleString()}
${carryForwardLine}
• Total Amount Payable: KES ${totalPayable.toLocaleString()}
• Total Amount Paid: KES ${totalPaid.toLocaleString()}
---------------------------------------------
*REMAINING BALANCE DUE:* KES ${remainingBalance.toLocaleString()}

*PAYMENT INSTRUCTIONS:*
${paymentInstructionsBlock}
${onlineLinkSection}
Thank you for your prompt payment!`;
}

export interface InvoiceDispatchData {
  row: UnitYearLedgerRow;
  month: MonthData;
  priorMonths: MonthData[];
  previousArrears: number;
  creditApplied: number;
  overpaidCredit: number;
  carriedCredit: number;
  itemizedCurrent: Array<{ bill_type: string; label: string; amount: number; description?: string }>;
  rentAmt: number;
  garbageAmt: number;
  waterAmt: number;
  waterBill?: MonthBill;
  utilityAmounts: Record<string, number>;
  isWaterBillMissing: boolean;
  isWaterBillEntered: boolean;
  monthBilledActual: number;
  totalPayableWithArrears: number;
  netBalanceWithArrears: number;
  isPaid: boolean;
  isPartial: boolean;
  isVacant: boolean;
  isFutureMonth: boolean;
  hasActualBills: boolean;
  textMessage: string;
  whatsappUrl: string;
  smsUrl: string;
  emailSubject: string;
  mailtoUrl: string;
  invoiceNumber: string;
  dueDate: string;
}

export function generateInvoiceDataForRow(
  row: UnitYearLedgerRow,
  selectedMonthIndex: number,
  year: number,
  propertyName: string,
  appSettings: AppSettings
): InvoiceDispatchData {
  const month = row.months[selectedMonthIndex] || row.months[0];
  const activeMonthName = MONTH_NAMES[selectedMonthIndex] || 'Month';

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIndex = now.getMonth();
  const isFutureMonth =
    year > currentYear || (year === currentYear && selectedMonthIndex > currentMonthIndex);

  const priorMonths = row.months.filter(
    (m) =>
      m.monthIndex < selectedMonthIndex &&
      m.balance > 0 &&
      !isMonthBeforeMoveIn(row.tenantMoveInDate, year, m.monthIndex)
  );
  const previousArrears = priorMonths.reduce((acc, m) => acc + m.balance, 0);

  // Deduplicate current month water bills
  let seenWater = false;
  const cleanBills: MonthBill[] = [];
  for (const b of month.bills || []) {
    if (b.bill_type === 'WATER') {
      if (seenWater) continue;
      seenWater = true;
    }
    cleanBills.push(b);
  }

  const waterBill = cleanBills.find((b) => b.bill_type === 'WATER');
  const garbageBill = cleanBills.find((b) => b.bill_type === 'GARBAGE');
  const rentBill = cleanBills.find((b) => b.bill_type === 'RENT');
  const otherBills = cleanBills.filter(
    (b) => !['RENT', 'GARBAGE', 'WATER'].includes(b.bill_type)
  );

  const defaultRentForType = getDefaultRentForUnitType(row.unitType, appSettings);
  const defaultGarbageFee = appSettings.defaultGarbageFee || 200;

  const effectiveUnitRent = Number(row.rentAmount) > 0 ? Number(row.rentAmount) : defaultRentForType;
  const effectiveUnitGarbage = Number(row.garbageAmount) > 0 ? Number(row.garbageAmount) : defaultGarbageFee;

  let waterAmt = 0;
  let isWaterBillEntered = false;
  if (waterBill) {
    let amt = Number(waterBill.amount) || 0;
    if (
      waterBill.current_reading !== undefined &&
      waterBill.current_reading !== null &&
      waterBill.previous_reading !== undefined &&
      waterBill.previous_reading !== null
    ) {
      const prevR = Number(waterBill.previous_reading) || 0;
      const currR = Number(waterBill.current_reading) || 0;
      const rRate = Number(waterBill.rate) || appSettings.defaultWaterRate || 150;
      amt = Math.max(0, currR - prevR) * rRate;
    }
    waterAmt = amt;
    isWaterBillEntered =
      (waterBill.current_reading !== undefined && waterBill.current_reading !== null && Number(waterBill.current_reading) > 0) ||
      (waterBill.consumption !== undefined && waterBill.consumption !== null && Number(waterBill.consumption) > 0) ||
      Number(waterBill.amount) > 0;
  }

  const rentAmt = rentBill ? (Number(rentBill.amount) || 0) : effectiveUnitRent;
  const garbageAmt = garbageBill ? (Number(garbageBill.amount) || 0) : effectiveUnitGarbage;

  const hasActualBills = cleanBills.some((b) => {
    const amt = Number(b.amount) || 0;
    const currR = Number(b.current_reading) || 0;
    const cons = Number(b.consumption) || 0;
    return amt > 0 || currR > 0 || cons > 0;
  });
  const isBeforeMoveIn = isMonthBeforeMoveIn(row.tenantMoveInDate, year, selectedMonthIndex);
  const isVacant = !row.tenantName || row.unitStatus === 'VACANT' || isBeforeMoveIn;
  const isWaterBillMissing = !isVacant && !isFutureMonth && !isWaterBillEntered;

  const itemizedCurrent: Array<{
    bill_type: string;
    label: string;
    amount: number;
    description?: string;
  }> = [];

  if (!isVacant && (!isFutureMonth || hasActualBills)) {
    if (rentAmt > 0 || rentBill) {
      itemizedCurrent.push({
        bill_type: 'RENT',
        label: 'Rent',
        amount: rentAmt,
        description: rentBill?.description || 'Monthly Base Rent',
      });
    }

    if (garbageAmt > 0 || garbageBill) {
      itemizedCurrent.push({
        bill_type: 'GARBAGE',
        label: 'Garbage',
        amount: garbageAmt,
        description: garbageBill?.description || 'Garbage collection fee',
      });
    }

    if (waterAmt > 0 || waterBill || isWaterBillMissing) {
      itemizedCurrent.push({
        bill_type: 'WATER',
        label: isWaterBillMissing ? 'Water (Pending)' : 'Water',
        amount: waterAmt,
        description:
          waterBill?.description ||
          (isWaterBillMissing
            ? 'Water bill pending entry'
            : waterAmt === 0
            ? 'No water consumption logged'
            : 'Water consumption bill'),
      });
    }

    const allUtils = getEffectiveUtilities(appSettings);
    allUtils.forEach((u) => {
      if (
        u.id !== 'util_garbage' &&
        u.id !== 'util_water' &&
        !u.name.toLowerCase().includes('garbage') &&
        !u.name.toLowerCase().includes('water')
      ) {
        const explicitBill = otherBills.find(
          (b) =>
            b.bill_type.toLowerCase() === u.name.toLowerCase() ||
            b.description?.toLowerCase().includes(u.name.toLowerCase())
        );
        const amt = explicitBill ? (Number(explicitBill.amount) || 0) : (u.type === 'fixed' ? u.rate : 0);
        if (amt > 0) {
          itemizedCurrent.push({
            bill_type: u.name.toUpperCase().replace(/[^A-Z0-9]/g, '_'),
            label: u.name,
            amount: amt,
            description: explicitBill?.description || `${u.name} fee`,
          });
        }
      }
    });

    otherBills.forEach((b) => {
      const isConfiguredUtil = allUtils.some(
        (u) =>
          b.bill_type.toLowerCase() === u.name.toLowerCase() ||
          b.description?.toLowerCase().includes(u.name.toLowerCase())
      );
      if (!isConfiguredUtil) {
        itemizedCurrent.push({
          bill_type: b.bill_type,
          label: b.bill_type,
          amount: Number(b.amount) || 0,
          description: b.description || undefined,
        });
      }
    });
  }

  const utilityAmounts: Record<string, number> = {};
  const allActiveUtils = getEffectiveUtilities(appSettings);
  allActiveUtils.forEach((u) => {
    if (u.id === 'util_garbage' || u.name.toLowerCase().includes('garbage')) {
      utilityAmounts[u.id] = garbageAmt;
    } else if (u.id === 'util_water' || u.name.toLowerCase().includes('water')) {
      utilityAmounts[u.id] = waterAmt;
    } else {
      const explicitBill = otherBills.find(
        (b) =>
          b.bill_type.toLowerCase() === u.name.toLowerCase() ||
          b.description?.toLowerCase().includes(u.name.toLowerCase())
      );
      if (explicitBill) {
        utilityAmounts[u.id] = Number(explicitBill.amount) || 0;
      } else if (u.type === 'fixed') {
        utilityAmounts[u.id] = isVacant ? 0 : u.rate;
      } else {
        utilityAmounts[u.id] = 0;
      }
    }
  });

  const monthBilledActual = isVacant ? 0 : (isFutureMonth && !hasActualBills ? 0 : month.billed);
  const effectiveArrears = (isVacant || (isFutureMonth && !hasActualBills)) ? 0 : previousArrears;
  const creditApplied = isVacant ? 0 : (month.creditApplied || 0);
  const overpaidCredit = isVacant ? 0 : (month.overpaid || 0);

  const totalPayableWithArrears = isVacant ? 0 : Math.max(0, monthBilledActual + effectiveArrears - creditApplied);
  const netBalanceWithArrears = isVacant ? 0 : Math.max(0, totalPayableWithArrears - month.paid);
  const isPaid = !isVacant && netBalanceWithArrears === 0 && (monthBilledActual > 0 || month.paid > 0 || creditApplied > 0);
  const isPartial = !isVacant && netBalanceWithArrears > 0 && (month.paid > 0 || creditApplied > 0);

  if (creditApplied > 0) {
    itemizedCurrent.push({
      bill_type: 'CREDIT',
      label: 'Prepaid Credit Applied',
      amount: -creditApplied,
      description: 'Carried forward overpayment credit from prior billing',
    });
  }

  const priorArrearsText =
    priorMonths.length > 0
      ? priorMonths
          .map((pm) => {
            const yr = pm.period ? pm.period.split('-')[0] : year;
            const mLabel = `${pm.monthName} ${yr}`;
            const isPartialPrior = pm.paid && pm.paid > 0 && pm.billed && pm.billed > pm.paid;

            if (isPartialPrior) {
              const pPaid = pm.paid ?? 0;
              const pBilled = pm.billed ?? 0;
              return `  - ${mLabel}: KES ${pm.balance.toLocaleString()} (Paid KES ${pPaid.toLocaleString()} of KES ${pBilled.toLocaleString()})`;
            }

            return `  - ${mLabel}: KES ${pm.balance.toLocaleString()}`;
          })
          .join('\n')
      : '';

  const cleanUnitCode = row.unitNumber.replace(/[^a-zA-Z0-9]/g, '');
  const invoiceNumber = `INV-${year}-${String(selectedMonthIndex + 1).padStart(2, '0')}-${cleanUnitCode}`;
  const dueDay = appSettings.rentDueDay || 5;
  const dueDate = `${String(dueDay).padStart(2, '0')} ${activeMonthName} ${year}`;

  const textMessage = generateStatementTextMessage({
    propertyName,
    monthName: activeMonthName,
    year,
    unitNumber: row.unitNumber,
    unitType: row.unitType,
    tenantName: row.tenantName,
    itemizedCharges: itemizedCurrent,
    currentMonthBilled: monthBilledActual,
    previousArrears,
    priorArrearsBreakdownText: priorArrearsText,
    creditApplied,
    overpaidCredit,
    carriedCredit: month.carriedCredit || 0,
    totalPayable: totalPayableWithArrears,
    totalPaid: month.paid,
    remainingBalance: netBalanceWithArrears,
    isPaid,
    isPartial,
    paymentMethods: appSettings?.paymentMethods,
    tenantId: row.tenantId,
    unitId: row.unitId,
    propertyId: (month.bills?.[0] as any)?.property_id,
    invoiceNumber,
    dueDate,
    moveInDate: row.tenantMoveInDate || undefined,
    monthsData: row.months,
  });

  const cleanPhone = formatWhatsAppNumber(row.tenantPhone || row.tenantWhatsapp);
  const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(textMessage)}` : '#';
  const smsUrl = cleanPhone ? `sms:${cleanPhone}?body=${encodeURIComponent(textMessage)}` : '#';
  const emailSubject = `${propertyName} Monthly Rent & Billing Statement - Unit ${row.unitNumber} (${activeMonthName} ${year})`;
  const mailtoUrl = `mailto:${row.tenantEmail || ''}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(textMessage)}`;

  return {
    row,
    month,
    priorMonths,
    previousArrears,
    creditApplied,
    overpaidCredit,
    carriedCredit: month.carriedCredit || 0,
    itemizedCurrent,
    rentAmt,
    garbageAmt,
    waterAmt,
    waterBill,
    utilityAmounts,
    isWaterBillMissing,
    isWaterBillEntered,
    monthBilledActual,
    totalPayableWithArrears,
    netBalanceWithArrears,
    isPaid,
    isPartial,
    isVacant,
    isFutureMonth,
    hasActualBills,
    textMessage,
    whatsappUrl,
    smsUrl,
    emailSubject,
    mailtoUrl,
    invoiceNumber,
    dueDate,
  };
}
