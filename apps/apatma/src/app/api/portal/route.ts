import { NextResponse } from 'next/server';
import {
  getPortalRecordFromDb,
  savePortalRecordToDb,
  savePortalRecordsBatchToDb,
  syncPortalPaymentStatusForUnitOrTenant,
  supabaseServer,
} from '@/lib/portalDb';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

// In-memory cache for ultra-fast sub-millisecond retrieval (cleared on changes)
const memoryCache = new Map<string, any>();

// Generate actual generated invoices for Unit G1 (September and October 2026)
function generateOnlyActualGeneratedInvoices(unitNumber = 'G1') {
  return [
    {
      invoiceNumber: `INV-2026-${unitNumber}-10`,
      period: '2026-10',
      monthName: 'October 2026',
      shortMonth: 'Oct 2026',
      invoiceDate: '01 Oct 2026',
      dueDate: '05 Oct 2026',
      status: 'PAID',
      billed: 10000,
      paid: 10000,
      balance: 0,
      priorArrears: 0,
      lineItems: [
        {
          description: 'Monthly Rent - Oct 2026',
          quantity: '1 Month',
          unitPrice: 9500,
          amount: 9500,
        },
        {
          description: 'Garbage Collection Fee - Oct 2026',
          quantity: '1',
          unitPrice: 300,
          amount: 300,
        },
        {
          description: 'Water Consumption (63 -> 64, 1 units @ KES 200/unit)',
          quantity: '1',
          unitPrice: 200,
          amount: 200,
        },
      ],
    },
    {
      invoiceNumber: `INV-2026-${unitNumber}-09`,
      period: '2026-09',
      monthName: 'September 2026',
      shortMonth: 'Sep 2026',
      invoiceDate: '01 Sep 2026',
      dueDate: '05 Sep 2026',
      status: 'PAID',
      billed: 10000,
      paid: 10000,
      balance: 0,
      priorArrears: 0,
      lineItems: [
        {
          description: 'Monthly Rent - Sep 2026',
          quantity: '1 Month',
          unitPrice: 9500,
          amount: 9500,
        },
        {
          description: 'Garbage Collection Fee - Sep 2026',
          quantity: '1',
          unitPrice: 300,
          amount: 300,
        },
        {
          description: 'Water Consumption (62 -> 63, 1 units @ KES 200/unit)',
          quantity: '1',
          unitPrice: 200,
          amount: 200,
        },
      ],
    },
  ];
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code')?.trim();

    if (!code) {
      return NextResponse.json({ error: 'Code parameter is required' }, { status: 400 });
    }

    const noCacheHeaders = {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      Pragma: 'no-cache',
      Expires: '0',
    };

    // 0. Check in-memory cache first (sub-millisecond instant return on reload/re-render)
    const cacheKey = code.toLowerCase();
    const cachedEntry = memoryCache.get(code) || memoryCache.get(cacheKey);
    if (cachedEntry && (Date.now() - (cachedEntry._cachedAt || 0) < 45000)) {
      return NextResponse.json({ success: true, data: cachedEntry.data }, { headers: noCacheHeaders });
    }

    // 1. Query Supabase PostgreSQL Table (portal_invoices) with live payments reconciliation
    const dbRecord = await getPortalRecordFromDb(code);
    if (dbRecord) {
      const entry = { data: dbRecord, _cachedAt: Date.now() };
      memoryCache.set(code, entry);
      memoryCache.set(cacheKey, entry);
      return NextResponse.json({ success: true, data: dbRecord }, { headers: noCacheHeaders });
    }

    // 2. Known seeded demo code for Grace Mueni (Y8vNvi) if not yet in database
    if (code === 'Y8vNvi' || code.toLowerCase() === 'y8vnvi') {
      const graceRecord = {
        code: 'Y8vNvi',
        propertyName: 'saagite2',
        unitNumber: 'G1',
        unitType: 'BEDSITTER',
        tenantName: 'Grace Mueni',
        tenantPhone: '0726838659',
        accountNumber: 'G1',
        currentBalance: 0,
        invoices: generateOnlyActualGeneratedInvoices('G1'),
        receipts: [
          {
            id: 'rec-2026-g1-10',
            receiptNumber: 'REC-202610-G1-5667F',
            reference: 'REC-202610',
            paymentDate: '2026-10-05T12:00:00.000Z',
            formattedDateTime: '05 Oct 2026, 03:00 PM',
            payerName: 'Grace Mueni',
            payerPhone: '0726838659',
            amount: 10000,
            paymentType: 'Rent & Utilities (Oct 2026)',
            paymentMethod: 'MPESA',
            unitNumber: 'G1',
            propertyName: 'saagite2',
            status: 'VERIFIED',
            invoiceNumber: 'INV-2026-G1-10',
            period: '2026-10',
            items: [
              { description: 'Monthly Rent - Oct 2026', amount: 9500 },
              { description: 'Garbage Collection Fee - Oct 2026', amount: 300 },
              { description: 'Water Consumption (63 -> 64, 1 units @ KES 200/unit)', amount: 200 },
            ],
          },
          {
            id: 'rec-2026-g1-09',
            receiptNumber: 'REC-202609-G1-8B0F2',
            reference: 'REC-202609',
            paymentDate: '2026-09-05T12:00:00.000Z',
            formattedDateTime: '05 Sep 2026, 03:00 PM',
            payerName: 'Grace Mueni',
            payerPhone: '0726838659',
            amount: 10000,
            paymentType: 'Rent & Utilities (Sep 2026)',
            paymentMethod: 'MPESA',
            unitNumber: 'G1',
            propertyName: 'saagite2',
            status: 'VERIFIED',
            invoiceNumber: 'INV-2026-G1-09',
            period: '2026-09',
            items: [
              { description: 'Monthly Rent - Sep 2026', amount: 9500 },
              { description: 'Garbage Collection Fee - Sep 2026', amount: 300 },
              { description: 'Water Consumption (62 -> 63, 1 units @ KES 200/unit)', amount: 200 },
            ],
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await savePortalRecordToDb(graceRecord as any);
      memoryCache.set('Y8vNvi', graceRecord);
      memoryCache.set('y8vnvi', graceRecord);
      return NextResponse.json({ success: true, data: graceRecord }, { headers: noCacheHeaders });
    }

    // Strictly return 404 for unassigned, guessed, or legacy predictable codes
    return NextResponse.json({ error: 'Invoice portal not found for this code' }, { status: 404 });
  } catch (err: any) {
    console.error('Portal GET route error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const authToken = request.headers.get('authorization') || undefined;
    const body = await request.json();

    // Support action: 'sync' to reconcile payment status for a specific unit or tenant
    if (body.action === 'sync') {
      const { unitNumber, tenantName, code } = body;
      if (code) {
        memoryCache.delete(code);
        memoryCache.delete(code.toLowerCase());
      }
      await syncPortalPaymentStatusForUnitOrTenant(unitNumber || null, tenantName || null);
      return NextResponse.json({ success: true, message: 'Portal payment status synchronized' });
    }

    // Support action: 'submit-payment' when tenant pastes SMS confirmation from portal
    if (body.action === 'submit-payment') {
      const { unitNumber, tenantName, rawMessage, reference, amount, paymentMethod, code } = body;

      let unitId: string | null = body.unitId || null;
      let tenantId: string | null = body.tenantId || null;
      let propertyId: string | null = body.propertyId || null;
      let organizationId: string | null = body.organizationId || null;
      let billId: string | null = body.billId || null;

      // 1. Parallel lookup of unit and tenant if IDs were not directly provided
      if (!unitId || !tenantId) {
        const lookups: Promise<any>[] = [];
        if (!unitId && unitNumber) {
          lookups.push(
            Promise.resolve(
              supabaseServer
                .from('units')
                .select('id, property_id, properties(organization_id)')
                .ilike('unit_number', String(unitNumber).trim())
                .limit(1)
                .maybeSingle()
            )
          );
        } else {
          lookups.push(Promise.resolve({ data: null }));
        }

        if (!tenantId && tenantName) {
          lookups.push(
            Promise.resolve(
              supabaseServer
                .from('tenants')
                .select('id, unit_id, property_id, organization_id')
                .ilike('name', String(tenantName).trim())
                .limit(1)
                .maybeSingle()
            )
          );
        } else {
          lookups.push(Promise.resolve({ data: null }));
        }

        const [uRes, tRes] = await Promise.all(lookups);
        if (uRes?.data?.id) {
          unitId = uRes.data.id;
          propertyId = uRes.data.property_id || propertyId;
          const propOrg = (uRes.data.properties as any)?.organization_id;
          if (propOrg) organizationId = propOrg;
        }
        if (tRes?.data?.id) {
          tenantId = tRes.data.id;
          if (!unitId && tRes.data.unit_id) unitId = tRes.data.unit_id;
          if (!organizationId && tRes.data.organization_id) organizationId = tRes.data.organization_id;
        }
      }

      if (!organizationId) {
        organizationId = 'd516a442-8f86-4309-8099-73faa9e1b560';
      }

      // 2. Single bill lookup if not provided
      if (!billId && unitId) {
        const { data: bMatch } = await supabaseServer
          .from('bills')
          .select('id, organization_id, tenant_id')
          .eq('unit_id', unitId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (bMatch?.id) {
          billId = bMatch.id;
          if (bMatch.organization_id) organizationId = bMatch.organization_id;
          if (!tenantId && bMatch.tenant_id) tenantId = bMatch.tenant_id;
        }
      }

      if (!billId) {
        const { data: anyB } = await supabaseServer
          .from('bills')
          .select('id, organization_id')
          .limit(1)
          .maybeSingle();
        if (anyB?.id) {
          billId = anyB.id;
          if (!organizationId && anyB.organization_id) organizationId = anyB.organization_id;
        }
      }

      const cleanRef = reference ? String(reference).trim().toUpperCase() : `SMS-${Date.now().toString().slice(-6)}`;
      const cleanNotes = `[PASTED_SMS]: ${(rawMessage || '').trim()} | Unit: ${unitNumber || ''} | Tenant: ${tenantName || ''}`;

      const { data: newPay, error: pErr } = await supabaseServer
        .from('payments')
        .insert([
          {
            unit_id: unitId,
            tenant_id: tenantId,
            bill_id: billId,
            organization_id: organizationId,
            amount: Number(amount) || 0,
            payment_method: paymentMethod || 'MPESA',
            reference: cleanRef,
            payment_date: new Date().toISOString(),
            status: 'PENDING',
            notes: cleanNotes,
          },
        ])
        .select()
        .single();

      if (pErr) {
        console.error('Error inserting pending payment:', pErr);
        throw pErr;
      }

      if (code) {
        memoryCache.delete(code);
        memoryCache.delete(code.toLowerCase());
      }
      memoryCache.clear();

      return NextResponse.json({
        success: true,
        payment: newPay,
        message: 'Payment submission received for admin verification',
      });
    }

    // Support action: 'approve-payment' by admin
    if (body.action === 'approve-payment') {
      const { paymentId, amount, unitNumber, tenantName } = body;
      if (!paymentId) {
        return NextResponse.json({ error: 'Missing paymentId' }, { status: 400 });
      }

      const finalAmt = Number(amount);
      const updatePayload: Record<string, any> = {
        status: 'COMPLETED',
      };
      if (!isNaN(finalAmt) && finalAmt > 0) {
        updatePayload.amount = finalAmt;
      }

      const { data: currentPay } = await supabaseServer
        .from('payments')
        .select('notes')
        .eq('id', paymentId)
        .maybeSingle();

      const currentNotes = currentPay?.notes || '';
      if (!currentNotes.includes('[APPROVED_BY_ADMIN]')) {
        updatePayload.notes = currentNotes ? `${currentNotes} [APPROVED_BY_ADMIN]` : 'Approved by admin';
      }

      const { data: updatedPay, error: updErr } = await supabaseServer
        .from('payments')
        .update(updatePayload)
        .eq('id', paymentId)
        .select()
        .single();

      if (updErr) {
        console.error('Error approving payment:', updErr);
        throw updErr;
      }

      // Reconcile portal payment status asynchronously in background
      syncPortalPaymentStatusForUnitOrTenant(unitNumber || null, tenantName || null).catch((e) =>
        console.warn('Background sync error:', e)
      );
      memoryCache.clear();

      return NextResponse.json({
        success: true,
        payment: updatedPay,
        message: 'Payment approved and records updated',
      });
    }

    // Support action: 'reject-payment' by admin
    if (body.action === 'reject-payment') {
      const { paymentId, rejectionReason, unitNumber, tenantName } = body;
      if (!paymentId) {
        return NextResponse.json({ error: 'Missing paymentId' }, { status: 400 });
      }

      const { data: currentPay } = await supabaseServer
        .from('payments')
        .select('notes')
        .eq('id', paymentId)
        .maybeSingle();

      const currentNotes = currentPay?.notes || '';
      const reasonTag = rejectionReason ? ` [REASON: ${rejectionReason}]` : '';
      const updatedNotes = currentNotes.includes('[REJECTED_BY_ADMIN]')
        ? currentNotes
        : `${currentNotes} [REJECTED_BY_ADMIN]${reasonTag}`.trim();

      // Postgres payments_status_check allows 'COMPLETED', 'PENDING', 'CANCELLED'
      const { error: rejErr } = await supabaseServer
        .from('payments')
        .update({
          status: 'CANCELLED',
          notes: updatedNotes,
        })
        .eq('id', paymentId);

      if (rejErr) {
        console.error('Error rejecting payment:', rejErr);
        throw rejErr;
      }

      syncPortalPaymentStatusForUnitOrTenant(unitNumber || null, tenantName || null).catch((e) =>
        console.warn('Background sync error:', e)
      );
      memoryCache.clear();

      return NextResponse.json({
        success: true,
        message: 'Payment rejected and moved to rejected messages',
      });
    }

    // Support action: 'delete-payment' by admin (deletes record and its associated receipt)
    if (body.action === 'delete-payment') {
      const { paymentId, unitNumber, tenantName } = body;
      if (!paymentId) {
        return NextResponse.json({ error: 'Missing paymentId' }, { status: 400 });
      }

      const { error: delErr } = await supabaseServer
        .from('payments')
        .delete()
        .eq('id', paymentId);

      if (delErr) {
        console.error('Error deleting payment:', delErr);
        throw delErr;
      }

      syncPortalPaymentStatusForUnitOrTenant(unitNumber || null, tenantName || null).catch((e) =>
        console.warn('Background sync error:', e)
      );
      memoryCache.clear();

      return NextResponse.json({
        success: true,
        message: 'Payment record and its receipt deleted successfully',
      });
    }

    // Support action: 'update-payment' by admin
    if (body.action === 'update-payment') {
      const { paymentId, amount, paymentMethod, reference, paymentDate, notes, status, unitNumber, tenantName } = body;
      if (!paymentId) {
        return NextResponse.json({ error: 'Missing paymentId' }, { status: 400 });
      }

      const updatePayload: Record<string, any> = {};
      if (amount !== undefined) updatePayload.amount = Number(amount) || 0;
      if (paymentMethod !== undefined) updatePayload.payment_method = paymentMethod;
      if (reference !== undefined) updatePayload.reference = String(reference).trim().toUpperCase();
      if (paymentDate !== undefined) updatePayload.payment_date = paymentDate;
      if (notes !== undefined) updatePayload.notes = notes;
      if (status !== undefined) {
        // Map REJECTED to CANCELLED for Postgres constraint
        updatePayload.status = status === 'REJECTED' ? 'CANCELLED' : status;
      }

      const { data: updatedPay, error: updErr } = await supabaseServer
        .from('payments')
        .update(updatePayload)
        .eq('id', paymentId)
        .select()
        .single();

      if (updErr) {
        console.error('Error updating payment:', updErr);
        throw updErr;
      }

      syncPortalPaymentStatusForUnitOrTenant(unitNumber || null, tenantName || null).catch((e) =>
        console.warn('Background sync error:', e)
      );
      memoryCache.clear();

      return NextResponse.json({
        success: true,
        payment: updatedPay,
        message: 'Payment record updated successfully',
      });
    }

    // Support action: 'list-payments' for admin synchronization
    if (body.action === 'list-payments') {
      const { status } = body;
      let q = supabaseServer
        .from('payments')
        .select('*')
        .order('created_at', { ascending: false });

      if (status && status !== 'ALL') {
        q = q.eq('status', status);
      }

      const { data: pays, error: pErr } = await q;
      if (pErr) throw pErr;
      return NextResponse.json({ success: true, payments: pays || [] });
    }

    // 1. Batch support: save multiple records in Supabase
    if (Array.isArray(body.records)) {
      await savePortalRecordsBatchToDb(body.records, authToken);
      for (const item of body.records) {
        if (item.code) {
          memoryCache.delete(item.code);
          memoryCache.delete(item.code.toLowerCase());
        }
      }
      return NextResponse.json({ success: true, count: body.records.length });
    }

    // 2. Single record save
    let code = (body.code || '').trim();

    // If code is not provided, generate a clean 5-character alphanumeric code
    if (!code || code.length < 3) {
      const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
      let gen = '';
      for (let i = 0; i < 5; i++) {
        gen += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      code = gen;
    }

    const portalData = {
      ...body,
      code,
      updatedAt: new Date().toISOString(),
      createdAt: body.createdAt || new Date().toISOString(),
    };

    const saved = await savePortalRecordToDb(portalData, authToken);
    memoryCache.delete(code);
    memoryCache.delete(code.toLowerCase());

    return NextResponse.json({
      success: true,
      code,
      data: saved || portalData,
    });
  } catch (err: any) {
    console.error('Portal POST route error:', err);
    return NextResponse.json({ error: 'Failed to save portal record' }, { status: 500 });
  }
}
