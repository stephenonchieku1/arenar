import { supabase } from './supabase';
import { Property } from '../types/database';

const ACTIVE_PROPERTY_KEY = 'apatma_active_property_id';

/**
 * Resolve the organization_id for the currently authenticated user.
 * Returns null if the user is not authenticated or has no org membership.
 */
export async function getCurrentUserOrgId(): Promise<string | null> {
  let user: any = null;
  const { data: authData } = await supabase.auth.getUser();
  user = authData?.user;

  if (!user) {
    const { data: sessionData } = await supabase.auth.getSession();
    user = sessionData?.session?.user;
  }

  // Retry briefly if user is null to allow auth session to settle right after sign in
  if (!user) {
    await new Promise((res) => setTimeout(res, 120));
    const { data: retrySession } = await supabase.auth.getSession();
    user = retrySession?.session?.user;
  }

  if (!user) return null;

  // 1. Try public.users table by auth_user_id or id
  let pubUserId: string | null = null;
  const { data: pubUser } = await supabase
    .from('users')
    .select('id')
    .or(`auth_user_id.eq.${user.id},id.eq.${user.id}`)
    .limit(1)
    .maybeSingle();

  if (pubUser?.id) {
    pubUserId = pubUser.id;
  }

  // 2. Fetch active organization membership if pubUserId or user.id exists
  const targetCheckId = pubUserId || user.id;
  const { data: membership } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', targetCheckId)
    .eq('status', 'ACTIVE')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (membership?.organization_id) {
    return membership.organization_id;
  }

  // 3. Fallback: check properties table for an existing organization_id
  const { data: propData } = await supabase
    .from('properties')
    .select('organization_id')
    .not('organization_id', 'is', null)
    .limit(1)
    .maybeSingle();

  if (propData?.organization_id) {
    return propData.organization_id;
  }

  // 4. Fallback: Auto-provision missing public.users, organizations, and organization_members rows
  try {
    let targetUserId = pubUserId;
    if (!targetUserId) {
      const userPayload = {
        id: user.id,
        auth_user_id: user.id,
        email: user.email || 'user@example.com',
        name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Landlord',
      };
      const { data: newUser } = await supabase
        .from('users')
        .upsert([userPayload])
        .select('id')
        .maybeSingle();

      targetUserId = newUser?.id || user.id;
    }

    const orgId = user.id;
    // Auto-provision organization if missing
    await supabase.from('organizations').upsert([
      {
        id: orgId,
        name: `${user.user_metadata?.full_name || user.email?.split('@')[0] || 'My'} Portfolio`,
      },
    ]);

    await supabase.from('organization_members').upsert([
      {
        user_id: targetUserId,
        organization_id: orgId,
        role: 'OWNER',
        status: 'ACTIVE',
      },
    ]);

    return orgId;
  } catch (err) {
    return user.id;
  }
}

/**
 * Fetch all properties scoped to the current user's organization.
 * Returns an empty array if the user has no org or no properties.
 */
export async function fetchAllProperties(): Promise<Property[]> {
  try {
    const orgId = await getCurrentUserOrgId();
    if (!orgId) {
      console.warn('fetchAllProperties: no org_id for current user, returning []');
      return [];
    }

    const { data, error } = await supabase
      .from('properties')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching properties:', error);
      return [];
    }

    return (data || []) as Property[];
  } catch (err) {
    console.error('Error in fetchAllProperties:', err);
    return [];
  }
}

/**
 * Create a new property linked to the current user's organization.
 */
export async function createProperty({
  name,
  address,
  propertyType,
  imageUrl,
  organizationId,
}: {
  name: string;
  address?: string;
  propertyType?: string;
  imageUrl?: string;
  organizationId?: string;
}): Promise<Property> {
  // Use provided orgId, or resolve from current user
  let orgId = organizationId;
  if (!orgId) {
    const resolved = await getCurrentUserOrgId();
    if (!resolved) throw new Error('No organization found for current user. Please log in again.');
    orgId = resolved;
  }

  const { data, error } = await supabase
    .from('properties')
    .insert([
      {
        name,
        address: address || 'Nairobi, Kenya',
        property_type: propertyType || 'Residential Apartments',
        image_url: imageUrl || null,
        status: 'ACTIVE',
        organization_id: orgId,
      },
    ])
    .select('*')
    .single();

  if (error) throw error;
  return data as Property;
}

/**
 * Update an existing property
 */
export async function updateProperty(
  id: string,
  updates: {
    name?: string;
    address?: string;
    property_type?: string;
    image_url?: string | null;
    status?: 'ACTIVE' | 'ARCHIVED';
  }
): Promise<void> {
  const { error } = await supabase
    .from('properties')
    .update(updates)
    .eq('id', id);

  if (error) throw error;
}

/**
 * Delete an existing property only if it has 0 units and 0 tenants.
 * Throws an error if any units or tenants are associated to protect data integrity.
 */
export async function deleteProperty(propertyId: string): Promise<void> {
  // 1. Check if there are any units associated with this property
  const { data: associatedUnits, error: unitCheckErr } = await supabase
    .from('units')
    .select('id, unit_number')
    .eq('property_id', propertyId);

  if (unitCheckErr) throw unitCheckErr;

  if (associatedUnits && associatedUnits.length > 0) {
    const unitIds = associatedUnits.map((u) => u.id);

    // Check if any tenants are assigned to these units
    const { data: associatedTenants } = await supabase
      .from('tenants')
      .select('id, name')
      .in('unit_id', unitIds);

    const tenantCount = associatedTenants?.length || 0;
    const unitCount = associatedUnits.length;

    if (tenantCount > 0) {
      throw new Error(
        `Cannot delete this property because it contains ${unitCount} unit(s) and ${tenantCount} registered tenant(s). To protect records from accidental deletion, please remove or reassign all tenants and units first.`
      );
    }

    throw new Error(
      `Cannot delete this property because it contains ${unitCount} unit(s). Please delete all units before deleting the property.`
    );
  }

  // 2. Delete empty property record
  const { error } = await supabase
    .from('properties')
    .delete()
    .eq('id', propertyId);

  if (error) throw error;

  // 3. Clear active stored property ID if it matched the deleted property
  if (typeof window !== 'undefined') {
    const currentActive = getStoredActivePropertyId();
    if (currentActive === propertyId) {
      localStorage.removeItem(ACTIVE_PROPERTY_KEY);
      localStorage.removeItem(ACTIVE_PROPERTY_NAME_KEY);
      localStorage.removeItem(LAST_ACTIVE_PROPERTY_KEY);
      localStorage.removeItem(LAST_ACTIVE_PROPERTY_NAME_KEY);
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('apatma_property_change', { detail: { id: null, name: null } }));
    }
  }
}

/**
 * Persistence helpers for Active Property ID and Name
 */
const ACTIVE_PROPERTY_NAME_KEY = 'apatma_active_property_name';
const LAST_ACTIVE_PROPERTY_KEY = 'apatma_last_active_property_id';
const LAST_ACTIVE_PROPERTY_NAME_KEY = 'apatma_last_active_property_name';

export function getStoredActivePropertyId(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem(ACTIVE_PROPERTY_KEY) ||
    localStorage.getItem(LAST_ACTIVE_PROPERTY_KEY) ||
    null
  );
}

export function getStoredActivePropertyName(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem(ACTIVE_PROPERTY_NAME_KEY) ||
    localStorage.getItem(LAST_ACTIVE_PROPERTY_NAME_KEY) ||
    null
  );
}

export function setStoredActiveProperty(propertyId: string, propertyName?: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ACTIVE_PROPERTY_KEY, propertyId);
  localStorage.setItem(LAST_ACTIVE_PROPERTY_KEY, propertyId);
  if (propertyName) {
    localStorage.setItem(ACTIVE_PROPERTY_NAME_KEY, propertyName);
    localStorage.setItem(LAST_ACTIVE_PROPERTY_NAME_KEY, propertyName);
  }

  // Persist preference to authenticated user session and metadata asynchronously
  try {
    supabase.auth.getUser().then(({ data: authData }) => {
      const user = authData?.user;
      if (user) {
        localStorage.setItem(`apatma_user_last_property_${user.id}`, propertyId);
        if (propertyName) {
          localStorage.setItem(`apatma_user_last_property_name_${user.id}`, propertyName);
        }
        supabase.auth.updateUser({
          data: {
            last_active_property_id: propertyId,
            last_active_property_name: propertyName,
          },
        }).catch(() => {});
      }
    }).catch(() => {});
  } catch {}

  window.dispatchEvent(new Event('storage'));
  window.dispatchEvent(new CustomEvent('apatma_property_change', { detail: { id: propertyId, name: propertyName } }));
  window.dispatchEvent(new CustomEvent('apatma_property_changed', { detail: { id: propertyId, name: propertyName } }));
}

export function setStoredActivePropertyId(propertyId: string, propertyName?: string): void {
  setStoredActiveProperty(propertyId, propertyName);
}

