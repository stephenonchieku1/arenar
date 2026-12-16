import { supabase } from './supabase';
import { supabaseServer } from './portalDb';
import { Property, PropertyMember, PropertyTransfer, PropertyRole, TransferStatus } from '../types/database';
import { getCurrentUserOrgId } from './propertyService';

const COLLAB_ENTITY = 'PROPERTY_COLLABORATORS';
const TRANSFER_ENTITY = 'PROPERTY_TRANSFER';

/**
 * Safe localStorage setter helper that never throws QuotaExceededError
 */
function safeSetStorage(key: string, value: string) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch (err: any) {
    console.warn(`[safeSetStorage] Could not write to localStorage for key "${key}":`, err?.message);
  }
}

/**
 * Audit log helper: Records actions into audit_logs table
 */
export async function logPropertyAuditAction({
  propertyId,
  actorUserId,
  actorEmail,
  action,
  details,
}: {
  propertyId: string;
  actorUserId?: string;
  actorEmail?: string;
  action: string;
  details: Record<string, any>;
}) {
  try {
    await supabaseServer.from('audit_logs').insert([
      {
        action,
        entity_type: 'PROPERTY_ACTION',
        entity_id: propertyId,
        actor_user_id: actorUserId || null,
        metadata: {
          ...details,
          actor_email: actorEmail || 'system',
          timestamp: new Date().toISOString(),
        },
      },
    ]);
  } catch (err) {
    console.warn('Could not record audit log:', err);
  }
}

// ============================================================================
// 1. COLLABORATORS (MEMBERS) MANAGEMENT
// ============================================================================

/**
 * Fetch all collaborators for a specific property.
 */
export async function fetchPropertyCollaborators(propertyId: string): Promise<PropertyMember[]> {
  try {
    // 1. Check if public.property_members table exists in schema cache
    const { data: directMembers, error: directErr } = await supabase
      .from('property_members')
      .select('*')
      .eq('property_id', propertyId)
      .order('created_at', { ascending: true });

    if (!directErr && directMembers) {
      return directMembers as PropertyMember[];
    }

    // 2. Fallback to audit_logs metadata store for high reliability
    const { data: logEntry } = await supabaseServer
      .from('audit_logs')
      .select('metadata')
      .eq('entity_type', COLLAB_ENTITY)
      .eq('entity_id', propertyId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (logEntry?.metadata?.members) {
      return logEntry.metadata.members as PropertyMember[];
    }

    // 3. Fallback to localStorage cache
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem(`apatma_collabs_${propertyId}`);
      if (cached) {
        return JSON.parse(cached);
      }
    }

    return [];
  } catch (err) {
    console.error('Error fetching property collaborators:', err);
    return [];
  }
}

/**
 * Invite or add a collaborator to a property.
 */
export async function addPropertyCollaborator({
  propertyId,
  userEmail,
  role,
  invitedBy,
}: {
  propertyId: string;
  userEmail: string;
  role: 'ADMIN' | 'VIEWER';
  invitedBy?: string;
}): Promise<PropertyMember> {
  const cleanEmail = userEmail.trim().toLowerCase();

  // Check if user exists in public.users
  const { data: foundUser } = await supabaseServer
    .from('users')
    .select('id, name, email')
    .ilike('email', cleanEmail)
    .limit(1)
    .maybeSingle();

  const newMember: PropertyMember = {
    id: `collab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    property_id: propertyId,
    user_id: foundUser?.id || null,
    user_email: cleanEmail,
    role,
    status: foundUser ? 'ACTIVE' : 'INVITED',
    invited_by: invitedBy,
    created_at: new Date().toISOString(),
    user_name: foundUser?.name || cleanEmail.split('@')[0],
  };

  // Try direct table insert first
  try {
    const { data: directInsert, error } = await supabase
      .from('property_members')
      .insert([
        {
          property_id: propertyId,
          user_id: newMember.user_id,
          user_email: cleanEmail,
          role,
          status: newMember.status,
          invited_by: invitedBy || null,
        },
      ])
      .select('*')
      .maybeSingle();

    if (!error && directInsert) {
      return directInsert as PropertyMember;
    }
  } catch {}

  // Fallback: Persist in audit_logs metadata
  const existing = await fetchPropertyCollaborators(propertyId);
  const updated = [
    ...existing.filter((m) => m.user_email.toLowerCase() !== cleanEmail),
    newMember,
  ];

  await supabaseServer.from('audit_logs').insert([
    {
      action: 'ADD_COLLABORATOR',
      entity_type: COLLAB_ENTITY,
      entity_id: propertyId,
      metadata: { members: updated },
    },
  ]);

  safeSetStorage(`apatma_collabs_${propertyId}`, JSON.stringify(updated));

  // Audit log
  await logPropertyAuditAction({
    propertyId,
    actorUserId: invitedBy,
    action: 'INVITE_COLLABORATOR',
    details: { invitedEmail: cleanEmail, role },
  });

  return newMember;
}

/**
 * Remove / Revoke a collaborator from a property.
 */
export async function removePropertyCollaborator(propertyId: string, memberEmail: string, actorUserId?: string): Promise<boolean> {
  const cleanEmail = memberEmail.trim().toLowerCase();

  // Try direct table delete
  try {
    const { error } = await supabase
      .from('property_members')
      .delete()
      .eq('property_id', propertyId)
      .eq('user_email', cleanEmail);

    if (!error) return true;
  } catch {}

  // Fallback: Update audit_logs metadata store
  const existing = await fetchPropertyCollaborators(propertyId);
  const updated = existing.filter((m) => m.user_email.toLowerCase() !== cleanEmail);

  await supabaseServer.from('audit_logs').insert([
    {
      action: 'REMOVE_COLLABORATOR',
      entity_type: COLLAB_ENTITY,
      entity_id: propertyId,
      metadata: { members: updated },
    },
  ]);

  safeSetStorage(`apatma_collabs_${propertyId}`, JSON.stringify(updated));

  await logPropertyAuditAction({
    propertyId,
    actorUserId,
    action: 'REVOKE_COLLABORATOR',
    details: { revokedEmail: cleanEmail },
  });

  return true;
}

// ============================================================================
// 2. PROPERTY TRANSFERS (HANDSHAKE)
// ============================================================================

/**
 * Initiate a property transfer to another user.
 */
export async function initiatePropertyTransfer({
  propertyId,
  senderUserId,
  senderEmail,
  fromOrganizationId,
  recipientEmail,
  transferNotes,
  revokeCollaborators = true,
}: {
  propertyId: string;
  senderUserId: string;
  senderEmail: string;
  fromOrganizationId: string;
  recipientEmail: string;
  transferNotes?: string;
  revokeCollaborators?: boolean;
}): Promise<PropertyTransfer> {
  const cleanRecipient = recipientEmail.trim().toLowerCase();

  if (cleanRecipient === senderEmail.trim().toLowerCase()) {
    throw new Error('You cannot transfer a property to your own email address.');
  }

  const transferRecord: PropertyTransfer = {
    id: `transfer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    property_id: propertyId,
    from_organization_id: fromOrganizationId,
    to_organization_id: null,
    initiated_by: senderUserId,
    initiated_by_email: senderEmail,
    recipient_email: cleanRecipient,
    status: 'PENDING',
    transfer_notes: transferNotes || null,
    revoke_collaborators: revokeCollaborators,
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days
  };

  // Try direct table insert first
  try {
    const { data: directInsert, error } = await supabase
      .from('property_transfers')
      .insert([
        {
          property_id: propertyId,
          from_organization_id: fromOrganizationId,
          initiated_by: senderUserId,
          recipient_email: cleanRecipient,
          status: 'PENDING',
          transfer_notes: transferNotes || null,
          revoke_collaborators: revokeCollaborators,
        },
      ])
      .select('*')
      .maybeSingle();

    if (!error && directInsert) {
      return directInsert as PropertyTransfer;
    }
  } catch {}

  // Fallback: Persist in audit_logs metadata store
  await supabaseServer.from('audit_logs').insert([
    {
      action: 'INITIATE_TRANSFER',
      entity_type: TRANSFER_ENTITY,
      entity_id: transferRecord.id,
      metadata: transferRecord,
    },
  ]);

  if (typeof window !== 'undefined') {
    try {
      const existingTransfers: PropertyTransfer[] = JSON.parse(
        localStorage.getItem('apatma_pending_transfers') || '[]'
      );
      existingTransfers.push(transferRecord);
      safeSetStorage('apatma_pending_transfers', JSON.stringify(existingTransfers));
    } catch {}
  }

  await logPropertyAuditAction({
    propertyId,
    actorUserId: senderUserId,
    actorEmail: senderEmail,
    action: 'TRANSFER_INITIATED',
    details: { recipientEmail: cleanRecipient, revokeCollaborators },
  });

  return transferRecord;
}

/**
 * Fetch all incoming transfer requests for the logged-in user.
 */
export async function fetchIncomingTransfers(userEmail: string): Promise<PropertyTransfer[]> {
  const cleanEmail = userEmail.trim().toLowerCase();

  try {
    // 1. Try direct table query
    const { data: directTransfers, error } = await supabase
      .from('property_transfers')
      .select('*, properties(*)')
      .ilike('recipient_email', cleanEmail)
      .eq('status', 'PENDING');

    if (!error && directTransfers && directTransfers.length > 0) {
      return directTransfers as PropertyTransfer[];
    }
  } catch {}

  // 2. Fallback: Query audit_logs store
  try {
    const { data: logs } = await supabaseServer
      .from('audit_logs')
      .select('metadata')
      .eq('entity_type', TRANSFER_ENTITY)
      .order('created_at', { ascending: false });

    if (logs) {
      const activePending: PropertyTransfer[] = [];
      const seenIds = new Set<string>();

      for (const log of logs) {
        const t: PropertyTransfer = log.metadata;
        if (
          t &&
          t.recipient_email?.toLowerCase() === cleanEmail &&
          t.status === 'PENDING' &&
          !seenIds.has(t.id)
        ) {
          seenIds.add(t.id);
          activePending.push(t);
        }
      }

      if (activePending.length > 0) {
        // Hydrate property details
        const propIds = activePending.map((p) => p.property_id);
        const { data: props } = await supabaseServer
          .from('properties')
          .select('*')
          .in('id', propIds);

        if (props) {
          for (const item of activePending) {
            item.property = props.find((p) => p.id === item.property_id);
          }
        }
        return activePending;
      }
    }
  } catch (err) {
    console.error('Error querying transfers from audit_logs:', err);
  }

  // 3. Fallback: Check localStorage
  if (typeof window !== 'undefined') {
    const stored: PropertyTransfer[] = JSON.parse(
      localStorage.getItem('apatma_pending_transfers') || '[]'
    );
    return stored.filter(
      (t) => t.recipient_email.toLowerCase() === cleanEmail && t.status === 'PENDING'
    );
  }

  return [];
}

/**
 * Fetch active outgoing transfer for a property (if any).
 */
export async function fetchOutgoingPropertyTransfer(propertyId: string): Promise<PropertyTransfer | null> {
  try {
    // 1. Direct table
    const { data: direct, error } = await supabase
      .from('property_transfers')
      .select('*')
      .eq('property_id', propertyId)
      .eq('status', 'PENDING')
      .maybeSingle();

    if (!error && direct) return direct as PropertyTransfer;
  } catch {}

  // 2. Audit logs
  try {
    const { data: logs } = await supabaseServer
      .from('audit_logs')
      .select('metadata')
      .eq('entity_type', TRANSFER_ENTITY)
      .order('created_at', { ascending: false });

    if (logs) {
      for (const log of logs) {
        const t: PropertyTransfer = log.metadata;
        if (t && t.property_id === propertyId && t.status === 'PENDING') {
          return t;
        }
      }
    }
  } catch {}

  // 3. LocalStorage
  if (typeof window !== 'undefined') {
    const stored: PropertyTransfer[] = JSON.parse(
      localStorage.getItem('apatma_pending_transfers') || '[]'
    );
    const found = stored.find((t) => t.property_id === propertyId && t.status === 'PENDING');
    if (found) return found;
  }

  return null;
}

/**
 * Cancel a pending outgoing transfer by sender.
 */
export async function cancelPropertyTransfer(transferId: string, propertyId: string, actorUserId?: string): Promise<boolean> {
  try {
    // 1. Direct table
    await supabase.from('property_transfers').update({ status: 'CANCELLED' }).eq('id', transferId);
  } catch {}

  // 2. Audit logs
  await supabaseServer.from('audit_logs').insert([
    {
      action: 'CANCEL_TRANSFER',
      entity_type: TRANSFER_ENTITY,
      entity_id: transferId,
      metadata: { id: transferId, property_id: propertyId, status: 'CANCELLED' },
    },
  ]);

  if (typeof window !== 'undefined') {
    try {
      const stored: PropertyTransfer[] = JSON.parse(
        localStorage.getItem('apatma_pending_transfers') || '[]'
      );
      const updated = stored.map((t) => (t.id === transferId ? { ...t, status: 'CANCELLED' as TransferStatus } : t));
      safeSetStorage('apatma_pending_transfers', JSON.stringify(updated));
    } catch {}
  }

  await logPropertyAuditAction({
    propertyId,
    actorUserId,
    action: 'TRANSFER_CANCELLED',
    details: { transferId },
  });

  return true;
}

/**
 * Accept an incoming property transfer.
 * Atomically updates the property's organization_id to the recipient's organization!
 */
export async function acceptPropertyTransfer({
  transfer,
  recipientUserId,
  recipientEmail,
}: {
  transfer: PropertyTransfer;
  recipientUserId: string;
  recipientEmail: string;
}): Promise<boolean> {
  try {
    // 1. Resolve recipient's organization_id
    const targetOrgId = await getCurrentUserOrgId();
    if (!targetOrgId) {
      throw new Error('Could not resolve your organization. Please ensure you are logged in.');
    }

    // 2. Atomic Update of the Property Record to the new organization!
    const { error: propUpdateErr } = await supabaseServer
      .from('properties')
      .update({ organization_id: targetOrgId })
      .eq('id', transfer.property_id);

    if (propUpdateErr) {
      console.error('Failed to update property organization_id:', propUpdateErr);
      throw new Error(`Failed to transfer property: ${propUpdateErr.message}`);
    }

    // 3. Mark transfer as ACCEPTED
    try {
      await supabase
        .from('property_transfers')
        .update({
          status: 'ACCEPTED',
          to_organization_id: targetOrgId,
          completed_at: new Date().toISOString(),
        })
        .eq('id', transfer.id);
    } catch {}

    // 4. If revoke_collaborators is true, clear old collaborators
    if (transfer.revoke_collaborators) {
      try {
        await supabase.from('property_members').delete().eq('property_id', transfer.property_id);
      } catch {}

      await supabaseServer.from('audit_logs').insert([
        {
          action: 'REVOKE_ALL_COLLABORATORS',
          entity_type: COLLAB_ENTITY,
          entity_id: transfer.property_id,
          metadata: { members: [] },
        },
      ]);

      if (typeof window !== 'undefined') {
        localStorage.removeItem(`apatma_collabs_${transfer.property_id}`);
      }
    }

    // 5. Update transfer in audit_logs store
    await supabaseServer.from('audit_logs').insert([
      {
        action: 'ACCEPT_TRANSFER',
        entity_type: TRANSFER_ENTITY,
        entity_id: transfer.id,
        metadata: {
          ...transfer,
          status: 'ACCEPTED',
          to_organization_id: targetOrgId,
          completed_at: new Date().toISOString(),
        },
      },
    ]);

    if (typeof window !== 'undefined') {
      try {
        const stored: PropertyTransfer[] = JSON.parse(
          localStorage.getItem('apatma_pending_transfers') || '[]'
        );
        const updated = stored.map((t) =>
          t.id === transfer.id
            ? { ...t, status: 'ACCEPTED' as TransferStatus, completed_at: new Date().toISOString() }
            : t
        );
        safeSetStorage('apatma_pending_transfers', JSON.stringify(updated));
      } catch {}
    }

    // 6. Audit log entry
    await logPropertyAuditAction({
      propertyId: transfer.property_id,
      actorUserId: recipientUserId,
      actorEmail: recipientEmail,
      action: 'TRANSFER_ACCEPTED',
      details: {
        fromOrganization: transfer.from_organization_id,
        toOrganization: targetOrgId,
        collaboratorsRevoked: transfer.revoke_collaborators,
      },
    });

    return true;
  } catch (err: any) {
    console.error('Error accepting property transfer:', err);
    throw err;
  }
}

/**
 * Reject an incoming property transfer.
 */
export async function rejectPropertyTransfer({
  transferId,
  propertyId,
  recipientUserId,
  recipientEmail,
}: {
  transferId: string;
  propertyId: string;
  recipientUserId: string;
  recipientEmail: string;
}): Promise<boolean> {
  try {
    await supabase.from('property_transfers').update({ status: 'REJECTED' }).eq('id', transferId);
  } catch {}

  await supabaseServer.from('audit_logs').insert([
    {
      action: 'REJECT_TRANSFER',
      entity_type: TRANSFER_ENTITY,
      entity_id: transferId,
      metadata: { id: transferId, property_id: propertyId, status: 'REJECTED' },
    },
  ]);

  if (typeof window !== 'undefined') {
    try {
      const stored: PropertyTransfer[] = JSON.parse(
        localStorage.getItem('apatma_pending_transfers') || '[]'
      );
      const updated = stored.map((t) => (t.id === transferId ? { ...t, status: 'REJECTED' as TransferStatus } : t));
      safeSetStorage('apatma_pending_transfers', JSON.stringify(updated));
    } catch {}
  }

  await logPropertyAuditAction({
    propertyId,
    actorUserId: recipientUserId,
    actorEmail: recipientEmail,
    action: 'TRANSFER_REJECTED',
    details: { transferId },
  });

  return true;
}
