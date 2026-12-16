'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase, withRetry } from '../lib/supabase';
import { Property, Tenant, Unit } from '../types/database';
import { getAllUnitsYearLedger, UnitYearLedgerRow } from '../lib/ledgerService';
import { getAppSettings, AppSettings, DEFAULT_SETTINGS } from '../lib/settingsService';
import { resolveUnitFloor, compareUnitsOrRowsByFloor } from '../lib/floorService';
import { setStoredActiveProperty, getStoredActivePropertyId } from '../lib/propertyService';
import { useAuth } from './AuthContext';

interface DataContextType {
  properties: Property[];
  units: Unit[];
  tenants: Tenant[];
  ledgerRows: UnitYearLedgerRow[];
  appSettings: AppSettings;
  activePropertyId: string;
  setActivePropertyId: (id: string) => void;
  year: number;
  setYear: React.Dispatch<React.SetStateAction<number>>;
  loading: boolean;
  hasLoadedOnce: boolean;
  isRefreshing: boolean;
  refreshData: (silent?: boolean) => Promise<void>;
  refreshLedgerOnly: (silent?: boolean) => Promise<void>;
  displayUnits: Unit[];
  displayTenants: Tenant[];
  activePropertyName: string;
  updateAppSettings: (newSettings: AppSettings) => void;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [properties, setProperties] = useState<Property[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [ledgerRows, setLedgerRows] = useState<UnitYearLedgerRow[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [hasLoadedOnce, setHasLoadedOnce] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [activePropertyId, setActivePropertyIdState] = useState<string>('ALL');
  const isInitialMount = React.useRef(true);

  const setActivePropertyId = useCallback((id: string) => {
    setActivePropertyIdState(id);
    if (typeof window !== 'undefined') {
      const prop = properties.find((p) => p.id === id);
      const propName = prop?.name || (id === 'ALL' ? 'All Properties' : undefined);
      setStoredActiveProperty(id, propName);
    }
  }, [properties]);

  // Fast In-Memory Settings Updater
  const updateAppSettings = useCallback((newSettings: AppSettings) => {
    setAppSettings(newSettings);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('apatma_app_settings_v1', JSON.stringify(newSettings));
        const activePropId = getStoredActivePropertyId();
        if (activePropId) {
          localStorage.setItem(`apatma_app_settings_${activePropId}`, JSON.stringify(newSettings));
        }
      } catch {}
    }
  }, []);

  // Listen for global settings update events
  useEffect(() => {
    const handleSettingsUpdated = (e: any) => {
      if (e?.detail) {
        setAppSettings(e.detail);
      }
    };
    window.addEventListener('apatma_settings_updated', handleSettingsUpdated);
    return () => {
      window.removeEventListener('apatma_settings_updated', handleSettingsUpdated);
    };
  }, []);

  // Fetch core application data with Progressive 2-Phase Loading (Fast Core Path -> Async Ledger)
  // Fetch core application data with Progressive 2-Phase Loading (Fast Core Path -> Async Ledger)
  const refreshData = useCallback(
    async (silent = false) => {
      // Do not attempt unauthenticated network fetching if no user is signed in and no cached data exists
      if (!user && properties.length === 0) {
        setLoading(false);
        return;
      }

      const isAlreadyPopulated = properties.length > 0;
      if (!isAlreadyPopulated) {
        setLoading(true);
      } else if (!silent) {
        setIsRefreshing(true);
      }

      try {
        const activePropId = activePropertyId !== 'ALL' ? activePropertyId : undefined;

        // PHASE 1: Fast Path - Fetch core lightweight entities concurrently with timeout protection
        type FastPathResult = [
          { data: Property[] | null; error?: any },
          { data: Unit[] | null; error?: any },
          { data: Tenant[] | null; error?: any },
          AppSettings | null,
        ];

        const fastPathPromise: Promise<FastPathResult> = Promise.all([
          withRetry(() => supabase.from('properties').select('*').order('created_at', { ascending: true })),
          withRetry(() => supabase.from('units').select('*, properties(*)').order('unit_number')),
          withRetry(() => supabase.from('tenants').select('*').order('created_at', { ascending: false })),
          getAppSettings(activePropId),
        ]) as Promise<FastPathResult>;

        const timeoutPromise = new Promise<FastPathResult>((resolve) =>
          setTimeout(() => resolve([{ data: null }, { data: null }, { data: null }, null]), 6000)
        );

        const [
          { data: propData },
          { data: unitData },
          { data: tenantData },
          settingsData,
        ] = await Promise.race([fastPathPromise, timeoutPromise]);

        if (propData) {
          setProperties(propData);
          try { localStorage.setItem('apatma_cache_properties', JSON.stringify(propData)); } catch {}

          if (propData.length > 0) {
            const rememberedId = getStoredActivePropertyId();
            const matched = propData.find((p) => p.id === rememberedId);
            if (matched) {
              if (activePropertyId !== matched.id && activePropertyId === 'ALL') {
                setActivePropertyIdState(matched.id);
                setStoredActiveProperty(matched.id, matched.name);
              }
            } else if (activePropertyId !== 'ALL' && !propData.some((p) => p.id === activePropertyId)) {
              setActivePropertyIdState(propData[0].id);
              setStoredActiveProperty(propData[0].id, propData[0].name);
            }
          }
        }
        if (unitData) {
          setUnits(unitData);
          try { localStorage.setItem('apatma_cache_units', JSON.stringify(unitData)); } catch {}
        }
        if (tenantData) {
          setTenants(tenantData);
          try { localStorage.setItem('apatma_cache_tenants', JSON.stringify(tenantData)); } catch {}
        }
        if (settingsData) {
          setAppSettings(settingsData);
          try { localStorage.setItem('apatma_app_settings_v1', JSON.stringify(settingsData)); } catch {}
        }

        // Core data is now ready — unblock loading immediately!
        setLoading(false);
        setHasLoadedOnce(true);

        // PHASE 2: Heavy 12-Month Ledger Hydration (loads asynchronously without blocking UI)
        getAllUnitsYearLedger(year, activePropId, unitData || units, tenantData || tenants, settingsData || appSettings)
          .then((ledgerData) => {
            if (ledgerData) {
              setLedgerRows(ledgerData);
              try {
                localStorage.setItem(
                  `apatma_cache_ledger_${year}_${activePropId || 'ALL'}`,
                  JSON.stringify(ledgerData)
                );
                localStorage.setItem('apatma_cache_ledger_latest', JSON.stringify(ledgerData));
              } catch {}
            }
          })
          .catch((err) => {
            console.error('DataContext ledger load error:', err);
          })
          .finally(() => {
            setIsRefreshing(false);
          });
      } catch (err) {
        console.error('DataContext refreshData error:', err);
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [user, activePropertyId, year, properties.length, units.length]
  );

  // Targeted lightweight ledger-only refresh (queries only bills & payments, reuses in-memory units/tenants)
  const refreshLedgerOnly = useCallback(
    async (silent = true) => {
      if (!silent) setIsRefreshing(true);
      try {
        const activePropId = activePropertyId !== 'ALL' ? activePropertyId : undefined;
        const ledgerData = await getAllUnitsYearLedger(year, activePropId, units, tenants, appSettings);
        if (ledgerData) {
          setLedgerRows(ledgerData);
          try {
            localStorage.setItem(
              `apatma_cache_ledger_${year}_${activePropId || 'ALL'}`,
              JSON.stringify(ledgerData)
            );
            localStorage.setItem('apatma_cache_ledger_latest', JSON.stringify(ledgerData));
          } catch {}
        }
      } catch (err) {
        console.error('DataContext refreshLedgerOnly error:', err);
      } finally {
        setIsRefreshing(false);
      }
    },
    [year, activePropertyId, units, tenants, appSettings]
  );

  // Synchronous refs to prevent channel subscription teardowns on state updates
  const refreshDataRef = useRef(refreshData);
  refreshDataRef.current = refreshData;

  const refreshLedgerRef = useRef(refreshLedgerOnly);
  refreshLedgerRef.current = refreshLedgerOnly;

  // Initial Load & Client Cache Hydration (avoids SSR hydration mismatch)
  useEffect(() => {
    let hasCachedData = false;
    if (typeof window !== 'undefined') {
      try {
        const storedPropId = getStoredActivePropertyId();
        if (storedPropId) setActivePropertyIdState(storedPropId);

        const cachedProps = localStorage.getItem('apatma_cache_properties');
        if (cachedProps) setProperties(JSON.parse(cachedProps));

        const cachedUnits = localStorage.getItem('apatma_cache_units');
        if (cachedUnits) setUnits(JSON.parse(cachedUnits));

        const cachedTenants = localStorage.getItem('apatma_cache_tenants');
        if (cachedTenants) setTenants(JSON.parse(cachedTenants));

        const currentYear = new Date().getFullYear();
        const cachedLedger = localStorage.getItem(`apatma_cache_ledger_${currentYear}_${storedPropId || 'ALL'}`);
        if (cachedLedger) setLedgerRows(JSON.parse(cachedLedger));

        const cachedSettings = localStorage.getItem('apatma_app_settings_v1');
        if (cachedSettings) setAppSettings(JSON.parse(cachedSettings));

        if (cachedProps && cachedUnits) {
          setLoading(false);
          setHasLoadedOnce(true);
          hasCachedData = true;
        }
      } catch (e) {
        console.error('Error hydrating cache from localStorage:', e);
      }
    }
    // Background fetch fresh data only if user is logged in or cached data is present
    if (user || hasCachedData) {
      refreshData(hasCachedData);
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // When activePropertyId or year changes subsequently, re-fetch data
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    refreshData(true);
  }, [activePropertyId, year, refreshData]);

  // Single persistent Real-time Supabase Postgres change subscription with smart debouncing
  useEffect(() => {
    let ledgerTimer: NodeJS.Timeout | null = null;
    let fullTimer: NodeJS.Timeout | null = null;

    // Debounce ledger refresh by 300ms to coalesce rapid changes (e.g. batch billing) into a single 2-query fetch
    const debouncedRefreshLedger = () => {
      if (ledgerTimer) clearTimeout(ledgerTimer);
      ledgerTimer = setTimeout(() => {
        refreshLedgerRef.current(true);
      }, 300);
    };

    // Debounce full data refresh by 400ms when units/tenants/properties structural changes occur
    const debouncedRefreshFull = () => {
      if (fullTimer) clearTimeout(fullTimer);
      fullTimer = setTimeout(() => {
        refreshDataRef.current(true);
      }, 400);
    };

    const channel = supabase
      .channel('global_data_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, debouncedRefreshLedger)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bills' }, debouncedRefreshLedger)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'units' }, debouncedRefreshFull)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tenants' }, debouncedRefreshFull)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'properties' }, debouncedRefreshFull)
      .subscribe();

    const handleLedgerUpdate = () => debouncedRefreshLedger();
    const handleFullRefresh = () => debouncedRefreshFull();
    const handlePropertySwitch = (e?: any) => {
      if (typeof window !== 'undefined') {
        const storedId = getStoredActivePropertyId();
        const detailId = e?.detail?.id;
        const targetId = detailId || storedId;
        if (targetId) {
          setActivePropertyIdState(targetId);
        }
      }
      debouncedRefreshFull();
    };

    const handleCacheUpdated = () => {
      if (typeof window !== 'undefined') {
        try {
          const storedProps = localStorage.getItem('apatma_cache_properties');
          const storedUnits = localStorage.getItem('apatma_cache_units');
          const storedTenants = localStorage.getItem('apatma_cache_tenants');
          if (storedProps) {
            const parsedProps = JSON.parse(storedProps);
            if (Array.isArray(parsedProps) && parsedProps.length > 0) {
              setProperties(parsedProps);
              setLoading(false);
              setHasLoadedOnce(true);
            }
          }
          if (storedUnits) {
            const parsedUnits = JSON.parse(storedUnits);
            if (Array.isArray(parsedUnits) && parsedUnits.length > 0) setUnits(parsedUnits);
          }
          if (storedTenants) {
            const parsedTenants = JSON.parse(storedTenants);
            if (Array.isArray(parsedTenants) && parsedTenants.length > 0) setTenants(parsedTenants);
          }
        } catch {}
      }
      debouncedRefreshFull();
    };

    window.addEventListener('apatma_ledger_updated', handleLedgerUpdate);
    window.addEventListener('apatma_property_changed', handlePropertySwitch);
    window.addEventListener('apatma_property_change', handlePropertySwitch);
    window.addEventListener('apatma_cache_updated', handleCacheUpdated);
    window.addEventListener('storage', handlePropertySwitch);

    // Listen to Auth State Changes (Sign in, Sign out, Token refresh)
    const {
      data: { subscription: authSub },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        if (typeof window !== 'undefined') {
          const userId = session?.user?.id;
          const metaId = session?.user?.user_metadata?.last_active_property_id;
          const userStoredId = userId ? localStorage.getItem(`apatma_user_last_property_${userId}`) : null;
          const storedId = metaId || userStoredId || getStoredActivePropertyId();
          if (storedId) {
            setActivePropertyIdState(storedId);
            setStoredActiveProperty(storedId);
          }
          handleCacheUpdated();
        }
        debouncedRefreshFull();
      } else if (event === 'SIGNED_OUT') {
        setActivePropertyIdState('ALL');
      }
    });

    return () => {
      if (ledgerTimer) clearTimeout(ledgerTimer);
      if (fullTimer) clearTimeout(fullTimer);
      supabase.removeChannel(channel);
      authSub.unsubscribe();
      window.removeEventListener('apatma_ledger_updated', handleLedgerUpdate);
      window.removeEventListener('apatma_property_changed', handlePropertySwitch);
      window.removeEventListener('apatma_property_change', handlePropertySwitch);
      window.removeEventListener('apatma_cache_updated', handleCacheUpdated);
      window.removeEventListener('storage', handlePropertySwitch);
    };
  }, []);

  // Computed Scoped Display Units
  const displayUnits = useMemo(() => {
    const filtered =
      activePropertyId === 'ALL'
        ? units
        : units.filter((u) => u.property_id === activePropertyId);
    return [...filtered].sort((a, b) =>
      compareUnitsOrRowsByFloor(resolveUnitFloor(a), a.unit_number, resolveUnitFloor(b), b.unit_number)
    );
  }, [units, activePropertyId]);

  // Computed Scoped Display Tenants
  const displayTenants = useMemo(() => {
    const filtered =
      activePropertyId === 'ALL'
        ? tenants
        : tenants.filter((t) => {
            const allowedUnitIds = displayUnits.map((u) => u.id);
            return t.unit_id && allowedUnitIds.includes(t.unit_id);
          });
    const unitMap = new Map(units.map((u) => [u.id, u]));
    return [...filtered].sort((a, b) => {
      const uA = a.unit_id ? unitMap.get(a.unit_id) : null;
      const uB = b.unit_id ? unitMap.get(b.unit_id) : null;
      const flA = uA ? resolveUnitFloor(uA) : 'Ground Floor';
      const flB = uB ? resolveUnitFloor(uB) : 'Ground Floor';
      return compareUnitsOrRowsByFloor(flA, uA?.unit_number, flB, uB?.unit_number);
    });
  }, [tenants, displayUnits, activePropertyId, units]);

  // Computed Scoped Display Ledger Rows (Prevents old/other property ledger data leakage)
  const displayLedgerRows = useMemo(() => {
    if (activePropertyId === 'ALL') return ledgerRows;
    const allowedUnitIds = new Set(displayUnits.map((u) => u.id));
    return ledgerRows.filter((row) => allowedUnitIds.has(row.unitId));
  }, [ledgerRows, displayUnits, activePropertyId]);

  // Computed Active Property Name
  const activePropertyName = useMemo(() => {
    if (activePropertyId === 'ALL') return 'All Properties';
    const found = properties.find((p) => p.id === activePropertyId);
    return found?.name || properties[0]?.name || 'My Property';
  }, [properties, activePropertyId]);

  const value = useMemo(
    () => ({
      properties,
      units,
      tenants,
      ledgerRows: displayLedgerRows,
      appSettings,
      activePropertyId,
      setActivePropertyId,
      year,
      setYear,
      loading,
      hasLoadedOnce,
      isRefreshing,
      refreshData,
      refreshLedgerOnly,
      displayUnits,
      displayTenants,
      activePropertyName,
      updateAppSettings,
    }),
    [
      properties,
      units,
      tenants,
      displayLedgerRows,
      appSettings,
      activePropertyId,
      setActivePropertyId,
      year,
      loading,
      hasLoadedOnce,
      isRefreshing,
      refreshData,
      refreshLedgerOnly,
      displayUnits,
      displayTenants,
      activePropertyName,
      updateAppSettings,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};
