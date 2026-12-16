import { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

/**
 * Prefetch core user application data (properties, units, tenants) during sign-in
 * and store directly into persistent cache for instant zero-latency page loading.
 */
export async function prefetchUserData(session?: Session | null): Promise<void> {
  try {
    if (session?.access_token) {
      try {
        await supabase.auth.setSession({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        });
      } catch (e) {
        console.warn('Error setting session in prefetchUserData:', e);
      }
    }

    const [
      { data: propData },
      { data: unitData },
      { data: tenantData },
    ] = await Promise.all([
      supabase.from('properties').select('*').order('created_at', { ascending: true }),
      supabase.from('units').select('*, properties(*)').order('unit_number'),
      supabase.from('tenants').select('*').order('created_at', { ascending: false }),
    ]);

    if (typeof window !== 'undefined') {
      if (propData && Array.isArray(propData) && propData.length > 0) {
        // Resolve last active property in order of priority:
        // 1. Supabase user metadata (last_active_property_id)
        // 2. User-specific localStorage key (apatma_user_last_property_${userId})
        // 3. Persistent last active property key (apatma_last_active_property_id)
        // 4. Current active property key (apatma_active_property_id)
        const userId = session?.user?.id;
        const metaId = session?.user?.user_metadata?.last_active_property_id;
        const userStoredId = userId ? localStorage.getItem(`apatma_user_last_property_${userId}`) : null;
        const lastStoredId = localStorage.getItem('apatma_last_active_property_id');
        const currentStoredId = localStorage.getItem('apatma_active_property_id');

        const candidateId = metaId || userStoredId || lastStoredId || currentStoredId;
        const matchedProp = propData.find((p) => p.id === candidateId);
        const resolvedProp = matchedProp || propData[0];

        if (resolvedProp?.id) {
          localStorage.setItem('apatma_active_property_id', resolvedProp.id);
          localStorage.setItem('apatma_active_property_name', resolvedProp.name || '');
          localStorage.setItem('apatma_last_active_property_id', resolvedProp.id);
          localStorage.setItem('apatma_last_active_property_name', resolvedProp.name || '');
          if (userId) {
            localStorage.setItem(`apatma_user_last_property_${userId}`, resolvedProp.id);
            localStorage.setItem(`apatma_user_last_property_name_${userId}`, resolvedProp.name || '');
          }
        }
      }

      // Cache table data into localStorage for instant zero-latency page loading
      if (propData && Array.isArray(propData) && propData.length > 0) {
        try { localStorage.setItem('apatma_cache_properties', JSON.stringify(propData)); } catch {}
      }
      if (unitData && Array.isArray(unitData) && unitData.length > 0) {
        try { localStorage.setItem('apatma_cache_units', JSON.stringify(unitData)); } catch {}
      }
      if (tenantData && Array.isArray(tenantData) && tenantData.length > 0) {
        try { localStorage.setItem('apatma_cache_tenants', JSON.stringify(tenantData)); } catch {}
      }

      // Notify DataContext and UI hooks that session data is ready
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new Event('apatma_property_changed'));
      window.dispatchEvent(new Event('apatma_cache_updated'));
    }
  } catch (err) {
    console.warn('Error prefetching user data on sign in:', err);
  }
}
