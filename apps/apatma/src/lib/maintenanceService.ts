/**
 * Maintenance & Work Orders Service
 * Handles persistence for maintenance requests, tenant-reported issues,
 * contractor assignments, and repair costs.
 * Integrates with Supabase when available and caches with LocalStorage & event bus.
 */

import { supabase } from './supabase';
import { MaintenanceRequest, MaintenanceStatus, MaintenancePriority, MaintenanceCategory, Unit, Tenant } from '../types/database';

const LOCAL_STORAGE_KEY_PREFIX = 'apatma_maintenance_requests_';

/**
 * Helper to get the localStorage key for a specific property
 */
export function getMaintenanceStorageKey(propertyId?: string | null): string {
  return propertyId ? `${LOCAL_STORAGE_KEY_PREFIX}${propertyId}` : `${LOCAL_STORAGE_KEY_PREFIX}default`;
}

/**
 * Fetch maintenance requests for a property
 */
export async function getMaintenanceRequests(propertyId?: string | null): Promise<MaintenanceRequest[]> {
  const resolvedPropId = propertyId || (typeof window !== 'undefined' ? localStorage.getItem('apatma_active_property_id') : null) || 'default';
  const storageKey = getMaintenanceStorageKey(resolvedPropId);

  // 1. Check local storage cache first for zero-latency retrieval
  let cached: MaintenanceRequest[] = [];
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        cached = JSON.parse(raw);
      }
    } catch (e) {
      console.warn('Error reading local maintenance requests:', e);
    }
  }

  // 2. Try fetching from Supabase table if it exists
  try {
    let query = supabase.from('maintenance_requests').select('*');
    if (resolvedPropId && resolvedPropId !== 'default') {
      query = query.eq('property_id', resolvedPropId);
    }
    const { data, error } = await query.order('reported_at', { ascending: false });

    if (!error && data && data.length > 0) {
      // Sync to local storage
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(storageKey, JSON.stringify(data));
        } catch {}
      }
      return data as MaintenanceRequest[];
    }
  } catch {
    // Table doesn't exist yet, fall back to local storage
  }

  return cached;
}

/**
 * Save or create a maintenance request
 */
export async function saveMaintenanceRequest(req: Partial<MaintenanceRequest>): Promise<MaintenanceRequest> {
  const propertyId = req.property_id || (typeof window !== 'undefined' ? localStorage.getItem('apatma_active_property_id') : null) || 'default';
  const storageKey = getMaintenanceStorageKey(propertyId);

  const newRecord: MaintenanceRequest = {
    id: req.id || `maint_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    property_id: propertyId,
    unit_id: req.unit_id || null,
    tenant_id: req.tenant_id || null,
    tenant_name: req.tenant_name || 'Anonymous Tenant',
    tenant_phone: req.tenant_phone || '',
    unit_number: req.unit_number || 'Unassigned',
    title: req.title || 'Maintenance Request',
    description: req.description || '',
    category: req.category || 'GENERAL',
    priority: req.priority || 'MEDIUM',
    status: req.status || 'OPEN',
    estimated_cost: Number(req.estimated_cost) || 0,
    actual_cost: Number(req.actual_cost) || 0,
    assigned_to: req.assigned_to || '',
    assigned_phone: req.assigned_phone || '',
    scheduled_date: req.scheduled_date || null,
    reported_at: req.reported_at || new Date().toISOString(),
    resolved_at: req.resolved_at || null,
    notes: req.notes || '',
    images: req.images || [],
    created_at: req.created_at || new Date().toISOString(),
  };

  // 1. Update local storage immediately for 0ms reactivity
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(storageKey);
      let list: MaintenanceRequest[] = raw ? JSON.parse(raw) : [];
      const idx = list.findIndex((m) => m.id === newRecord.id);
      if (idx >= 0) {
        list[idx] = newRecord;
      } else {
        list.unshift(newRecord);
      }
      localStorage.setItem(storageKey, JSON.stringify(list));
      window.dispatchEvent(new Event('apatma_maintenance_changed'));
    } catch (e) {
      console.warn('Error saving maintenance to localStorage:', e);
    }
  }

  // 2. Try persisting to Supabase
  try {
    await supabase.from('maintenance_requests').upsert([newRecord]);
  } catch {}

  return newRecord;
}

/**
 * Update request status (e.g. Open -> In Progress -> Resolved)
 */
export async function updateMaintenanceStatus(
  id: string,
  newStatus: MaintenanceStatus,
  extraUpdates?: Partial<MaintenanceRequest>
): Promise<void> {
  const propertyId = typeof window !== 'undefined' ? localStorage.getItem('apatma_active_property_id') || 'default' : 'default';
  const storageKey = getMaintenanceStorageKey(propertyId);

  const updates: Partial<MaintenanceRequest> = {
    status: newStatus,
    ...extraUpdates,
  };

  if (newStatus === 'RESOLVED' && !updates.resolved_at) {
    updates.resolved_at = new Date().toISOString();
  }

  // Local storage update
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        let list: MaintenanceRequest[] = JSON.parse(raw);
        list = list.map((item) => (item.id === id ? { ...item, ...updates } : item));
        localStorage.setItem(storageKey, JSON.stringify(list));
        window.dispatchEvent(new Event('apatma_maintenance_changed'));
      }
    } catch {}
  }

  // Cloud update
  try {
    await supabase.from('maintenance_requests').update(updates).eq('id', id);
  } catch {}
}

/**
 * Delete a maintenance request
 */
export async function deleteMaintenanceRequest(id: string): Promise<void> {
  const propertyId = typeof window !== 'undefined' ? localStorage.getItem('apatma_active_property_id') || 'default' : 'default';
  const storageKey = getMaintenanceStorageKey(propertyId);

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        let list: MaintenanceRequest[] = JSON.parse(raw);
        list = list.filter((item) => item.id !== id);
        localStorage.setItem(storageKey, JSON.stringify(list));
        window.dispatchEvent(new Event('apatma_maintenance_changed'));
      }
    } catch {}
  }

  try {
    await supabase.from('maintenance_requests').delete().eq('id', id);
  } catch {}
}

/**
 * Seed realistic starter maintenance requests for a property if empty
 */
export function seedDefaultMaintenance(
  propertyId: string,
  units: Unit[],
  tenants: Tenant[]
): MaintenanceRequest[] {
  const storageKey = getMaintenanceStorageKey(propertyId);

  // Pick up to 3 units & tenants
  const sample1 = units[0];
  const tenant1 = tenants.find((t) => t.unit_id === sample1?.id) || tenants[0];

  const sample2 = units[1] || sample1;
  const tenant2 = tenants.find((t) => t.unit_id === sample2?.id) || tenants[1] || tenant1;

  const sample3 = units[2] || sample2;
  const tenant3 = tenants.find((t) => t.unit_id === sample3?.id) || tenants[2] || tenant2;

  const seeds: MaintenanceRequest[] = [
    {
      id: `seed_maint_1_${propertyId}`,
      property_id: propertyId,
      unit_id: sample1?.id || null,
      tenant_id: tenant1?.id || null,
      tenant_name: tenant1?.name || 'Mercy Wanjiku',
      tenant_phone: tenant1?.phone || '0712345678',
      unit_number: sample1?.unit_number || 'A1',
      title: 'Water leak under kitchen sink',
      description: 'The PVC pipe underneath the double kitchen sink is dripping water whenever the tap is run, pooling in the cabinet.',
      category: 'PLUMBING',
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      estimated_cost: 2500,
      actual_cost: 0,
      assigned_to: 'John Fundi (Plumber)',
      assigned_phone: '0722113344',
      scheduled_date: new Date(Date.now() + 86400000).toISOString().substring(0, 10),
      reported_at: new Date(Date.now() - 2 * 86400000).toISOString(),
      notes: 'Plumber inspected on Monday and will replace the P-trap seal tomorrow morning.',
    },
    {
      id: `seed_maint_2_${propertyId}`,
      property_id: propertyId,
      unit_id: sample2?.id || null,
      tenant_id: tenant2?.id || null,
      tenant_name: tenant2?.name || 'David Kiprono',
      tenant_phone: tenant2?.phone || '0723456789',
      unit_number: sample2?.unit_number || 'B4',
      title: 'Water heater / geyser tripping circuit breaker',
      description: 'Whenever the instant bathroom water shower is switched on, the main electrical MCB trips and cuts off power to the unit.',
      category: 'ELECTRICAL',
      priority: 'EMERGENCY',
      status: 'OPEN',
      estimated_cost: 4500,
      actual_cost: 0,
      assigned_to: 'Apex Electricians',
      assigned_phone: '0799887766',
      scheduled_date: new Date().toISOString().substring(0, 10),
      reported_at: new Date(Date.now() - 14400000).toISOString(),
      notes: 'Urgent: Tenant has no hot water and cannot use the shower without tripping power.',
    },
    {
      id: `seed_maint_3_${propertyId}`,
      property_id: propertyId,
      unit_id: sample3?.id || null,
      tenant_id: tenant3?.id || null,
      tenant_name: tenant3?.name || 'Grace Atieno',
      tenant_phone: tenant3?.phone || '0734567890',
      unit_number: sample3?.unit_number || 'C2',
      title: 'Master bedroom door lock cylinder jammed',
      description: 'The key struggles to turn in the cylinder lock from the outside. Needs lubrication or replacement of the 3-lever mortice lock.',
      category: 'CARPENTRY',
      priority: 'MEDIUM',
      status: 'RESOLVED',
      estimated_cost: 1800,
      actual_cost: 1650,
      assigned_to: 'Peter Carpenter',
      assigned_phone: '0711223344',
      scheduled_date: new Date(Date.now() - 3 * 86400000).toISOString().substring(0, 10),
      reported_at: new Date(Date.now() - 5 * 86400000).toISOString(),
      resolved_at: new Date(Date.now() - 2 * 86400000).toISOString(),
      notes: 'Installed brand new Union brass cylinder lock. Two keys handed to tenant.',
    },
  ];

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(storageKey, JSON.stringify(seeds));
      window.dispatchEvent(new Event('apatma_maintenance_changed'));
    } catch {}
  }

  return seeds;
}

