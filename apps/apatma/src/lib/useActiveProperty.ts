'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabase';
import {
  getStoredActivePropertyId,
  getStoredActivePropertyName,
  setStoredActiveProperty,
  fetchAllProperties,
} from './propertyService';

export interface ActivePropertyState {
  activePropertyId: string | null;
  activePropertyName: string;
  loading: boolean;
  refresh: () => Promise<void>;
  selectProperty: (id: string, name?: string) => void;
}

// In-memory global cache across component mounts for instant 0ms access
let memoryPropertyId: string | null = null;
let memoryPropertyName: string | null = null;

// Subscribers for cross-component instant state updates
const subscribers = new Set<(state: { id: string | null; name: string }) => void>();

function notifySubscribers(id: string | null, name: string) {
  memoryPropertyId = id;
  memoryPropertyName = name;
  subscribers.forEach((callback) => {
    try {
      callback({ id, name });
    } catch {}
  });
}

function getInitialPropertyState(): { id: string | null; name: string } {
  // Use in-memory cache if available (for instant client-side route transitions),
  // otherwise fallback to deterministic SSR default to avoid hydration attribute mismatch
  if (memoryPropertyId && memoryPropertyName) {
    return { id: memoryPropertyId, name: memoryPropertyName };
  }
  return { id: null, name: 'My Property' };
}

export function useActiveProperty(): ActivePropertyState {
  const [state, setState] = useState<{ id: string | null; name: string }>(getInitialPropertyState);
  const [loading, setLoading] = useState<boolean>(false);

  const resolveProperty = useCallback(async (forceRefresh = false) => {
    if (typeof window === 'undefined') return;

    let storedId = getStoredActivePropertyId();
    let storedName = getStoredActivePropertyName();

    // If not found in localStorage, check user session metadata
    if (!storedId || storedId === 'ALL') {
      try {
        const { data: authData } = await supabase.auth.getUser();
        const metaId = authData?.user?.user_metadata?.last_active_property_id;
        const metaName = authData?.user?.user_metadata?.last_active_property_name;
        if (metaId && metaId !== 'ALL') {
          storedId = metaId;
          storedName = metaName || null;
        }
      } catch {}
    }

    // If we already have a valid stored ID and Name, and not forcing refresh, use it instantly without DB fetch
    if (!forceRefresh && storedId && storedName && storedId !== 'ALL') {
      notifySubscribers(storedId, storedName);
      return;
    }

    if (storedId && storedId !== 'ALL') {
      try {
        const { data } = await supabase
          .from('properties')
          .select('name')
          .eq('id', storedId)
          .maybeSingle();

        if (data?.name) {
          setStoredActiveProperty(storedId, data.name);
          notifySubscribers(storedId, data.name);
        } else if (storedName) {
          notifySubscribers(storedId, storedName);
        }
      } catch (err) {
        console.warn('Error resolving active property name:', err);
      }
    } else {
      // If no stored ID or stored as ALL, query properties and select the first one
      try {
        setLoading(true);
        const properties = await fetchAllProperties();
        if (properties.length > 0) {
          const first = properties[0];
          setStoredActiveProperty(first.id, first.name);
          notifySubscribers(first.id, first.name);
        } else {
          notifySubscribers(null, 'My Property');
        }
      } catch (err) {
        console.warn('Error fetching default active property:', err);
      } finally {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // Subscribe this component instance to instant global updates
    const handleUpdate = (newState: { id: string | null; name: string }) => {
      setState(newState);
    };
    subscribers.add(handleUpdate);

    // Initial sync from localStorage if memory wasn't initialized yet
    const storedId = getStoredActivePropertyId();
    const storedName = getStoredActivePropertyName();
    if (storedName && storedName !== state.name) {
      notifySubscribers(storedId, storedName);
    } else if (!storedName || !storedId) {
      resolveProperty(false);
    }

    // Cross-tab and window event listener
    const handleStorage = () => {
      const sId = getStoredActivePropertyId();
      const sName = getStoredActivePropertyName();
      if (sId || sName) {
        notifySubscribers(sId, sName || 'My Property');
      }
    };

    const handleCustomChange = (e: any) => {
      if (e?.detail?.id) {
        notifySubscribers(e.detail.id, e.detail.name || getStoredActivePropertyName() || 'My Property');
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('apatma_property_change', handleCustomChange);
    window.addEventListener('apatma_property_changed', handleStorage);

    return () => {
      subscribers.delete(handleUpdate);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('apatma_property_change', handleCustomChange);
      window.removeEventListener('apatma_property_changed', handleStorage);
    };
  }, [resolveProperty, state.name]);

  const selectProperty = useCallback((id: string, name?: string) => {
    setStoredActiveProperty(id, name);
    notifySubscribers(id, name || getStoredActivePropertyName() || 'My Property');
  }, []);

  return {
    activePropertyId: state.id,
    activePropertyName: state.name,
    loading,
    refresh: () => resolveProperty(true),
    selectProperty,
  };
}
