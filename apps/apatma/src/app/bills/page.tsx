'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  Building2,
  Droplets,
  Save,
  RefreshCw,
  Search,
  CheckCircle2,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  Calculator,
  Loader2,
  Sliders,
  Sun,
  Moon,
  Zap,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Unit, Tenant } from '../../types/database';
import { getAppSettings, AppSettings } from '../../lib/settingsService';
import {
  fetchWaterBillsForPeriod,
  batchSaveWaterBills,
  WaterBillEntryInput,
  MonthBill,
} from '../../lib/ledgerService';
import { formatUnitType } from '../../lib/formatters';
import { inferFloorFromUnitNumber, getUnitFloorLocally, sortFloorsAscending, resolveUnitFloor, compareUnitsOrRowsByFloor } from '../../lib/floorService';
import { MonthYearPicker } from '../../components/MonthYearPicker';
import { Navbar } from '../../components/Navbar';
import { getStoredActivePropertyId, getCurrentUserOrgId } from '../../lib/propertyService';
import { useTheme } from '../../context/ThemeContext';
import { SearchInput } from '../../components/SearchInput';
import { AppButton } from '../../components/AppButton';
import { DynamicButton } from '../../components/DynamicButton';
import { useData } from '../../context/DataContext';


interface UnitReadingState {
  unitId: string;
  unitNumber: string;
  floorName: string;
  unitType?: string;
  tenantId: string | null;
  tenantName: string | null;
  status: string;
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  rate: number;
  amount: number;
  existingBillId?: string;
}

// Global in-memory cache across Next.js client-side route navigations
const globalWaterBillsCache = new Map<string, Record<string, UnitReadingState>>();

const getWaterCacheKey = (propId: string, period: string) => `${propId || 'ALL'}_${period}`;

const generateBaselineReadings = (
  units: Unit[],
  tenants: Tenant[],
  floors: string[],
  defaultRate: number
): Record<string, UnitReadingState> => {
  const map: Record<string, UnitReadingState> = {};
  units.forEach((u) => {
    const assignedTenant = tenants.find((t) => t.unit_id === u.id);
    const floorName = resolveUnitFloor(u, floors);
    map[u.id] = {
      unitId: u.id,
      unitNumber: u.unit_number,
      floorName,
      unitType: u.unit_type,
      tenantId: assignedTenant ? assignedTenant.id : null,
      tenantName: assignedTenant ? assignedTenant.name : null,
      status: u.status,
      previousReading: 0,
      currentReading: 0,
      unitsConsumed: 0,
      rate: defaultRate || 150,
      amount: 0,
    };
  });
  return map;
};

export default function WaterBillsPage() {
  const { isDark, toggleTheme } = useTheme();

  const {
    displayUnits: loadedUnits,
    displayTenants: loadedTenants,
    appSettings,
    activePropertyId,
    loading: dataLoading,
    refreshData,
  } = useData();

  const [selectedPeriod, setSelectedPeriod] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('apatma_water_bills_period');
      if (saved) return saved;
    }
    return '2026-09';
  });

  const [readingsMap, setReadingsMap] = useState<Record<string, UnitReadingState>>(() => {
    const activeProp = typeof window !== 'undefined' ? (localStorage.getItem('apatma_active_property_id') || 'ALL') : 'ALL';
    const initPeriod = typeof window !== 'undefined' ? (localStorage.getItem('apatma_water_bills_period') || '2026-09') : '2026-09';
    const cacheKey = getWaterCacheKey(activeProp, initPeriod);

    if (globalWaterBillsCache.has(cacheKey)) {
      return globalWaterBillsCache.get(cacheKey)!;
    }

    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem(`apatma_water_cache_${cacheKey}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && Object.keys(parsed).length > 0) {
            globalWaterBillsCache.set(cacheKey, parsed);
            return parsed;
          }
        }
      } catch (e) {}
    }

    return {};
  });

  const [entryMode, setEntryMode] = useState<'DIRECT_UNITS' | 'METER_READINGS'>('DIRECT_UNITS');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const isInitialLoadRef = useRef<boolean>(true);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [floorFilter, setFloorFilter] = useState<string>('ALL');
  const [isFloorFilterOpen, setIsFloorFilterOpen] = useState<boolean>(false);
  const floorFilterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (floorFilterRef.current && !floorFilterRef.current.contains(event.target as Node)) {
        setIsFloorFilterOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsFloorFilterOpen(false);
      }
    }
    if (isFloorFilterOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFloorFilterOpen]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Format currency
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  // Ensure all building floors have units populated
  const activeFloors = useMemo(() => {
    return appSettings.buildingFloors && appSettings.buildingFloors.length > 0
      ? appSettings.buildingFloors
      : ['Ground Floor', '1st Floor', '2nd Floor', '3rd Floor', '4th Floor', '5th Floor'];
  }, [appSettings.buildingFloors]);

  // Immediate hydration when units are available to prevent any empty-state flash
  useEffect(() => {
    if (loadedUnits.length > 0) {
      const cacheKey = getWaterCacheKey(activePropertyId, selectedPeriod);
      setReadingsMap((prev) => {
        // If already populated with records, keep existing
        if (Object.keys(prev).length > 0) return prev;

        // Check module cache
        if (globalWaterBillsCache.has(cacheKey)) {
          return globalWaterBillsCache.get(cacheKey)!;
        }

        // Check sessionStorage
        if (typeof window !== 'undefined') {
          try {
            const stored = sessionStorage.getItem(`apatma_water_cache_${cacheKey}`);
            if (stored) {
              const parsed = JSON.parse(stored);
              if (parsed && Object.keys(parsed).length > 0) {
                globalWaterBillsCache.set(cacheKey, parsed);
                return parsed;
              }
            }
          } catch (e) {}
        }

        // Immediately seed baseline readings so the table is instantly rendered
        return generateBaselineReadings(
          loadedUnits,
          loadedTenants,
          activeFloors,
          appSettings.defaultWaterRate || 150
        );
      });
    }
  }, [loadedUnits, loadedTenants, activePropertyId, selectedPeriod, activeFloors, appSettings.defaultWaterRate]);

  // Execute Auto Save to Supabase
  const executeAutoSave = useCallback(async (currentReadings: Record<string, UnitReadingState>) => {
    try {
      setSaveStatus('saving');
      const entries: WaterBillEntryInput[] = Object.values(currentReadings)
        .filter((r) => r.amount > 0 || r.unitsConsumed > 0 || r.currentReading > 0 || r.previousReading > 0)
        .map((r) => ({
          unitId: r.unitId,
          tenantId: r.tenantId,
          previousReading: r.previousReading,
          currentReading: r.currentReading,
          consumption: r.unitsConsumed,
          rate: r.rate,
          amount: r.amount,
        }));

      if (entries.length === 0) {
        setSaveStatus('idle');
        return;
      }

      const activePropId = getStoredActivePropertyId();
      const targetPropId = activePropId && activePropId !== 'ALL' ? activePropId : (loadedUnits[0]?.property_id || '');
      const userOrgId = await getCurrentUserOrgId();
      const organizationId = loadedTenants[0]?.organization_id || userOrgId || '';

      await batchSaveWaterBills({
        period: selectedPeriod,
        organizationId,
        propertyId: targetPropId,
        entries,
        silent: false, // Dispatches notifyLedgerUpdated so dashboard & tenant invoices auto-sync immediately
      });

      // Update cache on successful auto-save
      const cacheKey = getWaterCacheKey(activePropertyId, selectedPeriod);
      globalWaterBillsCache.set(cacheKey, currentReadings);
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(`apatma_water_cache_${cacheKey}`, JSON.stringify(currentReadings));
        } catch (e) {}
      }

      setSaveStatus('saved');
      setTimeout(() => {
        setSaveStatus((s) => (s === 'saved' ? 'idle' : s));
      }, 3000);
    } catch (err: any) {
      console.error('Auto-save water bills failed:', err);
      setSaveStatus('error');
    }
  }, [selectedPeriod, loadedUnits, loadedTenants, activePropertyId]);

  // Manual Save Action Triggered by Header Button Click
  const handleManualSave = async () => {
    try {
      setSaveStatus('saving');
      const entries: WaterBillEntryInput[] = Object.values(readingsMap)
        .filter((r) => r.amount > 0 || r.unitsConsumed > 0 || r.currentReading > 0 || r.previousReading > 0)
        .map((r) => ({
          unitId: r.unitId,
          tenantId: r.tenantId,
          previousReading: r.previousReading,
          currentReading: r.currentReading,
          consumption: r.unitsConsumed,
          rate: r.rate,
          amount: r.amount,
        }));

      const activePropId = getStoredActivePropertyId();
      const targetPropId = activePropId && activePropId !== 'ALL' ? activePropId : (loadedUnits[0]?.property_id || '');
      const userOrgId = await getCurrentUserOrgId();
      const organizationId = loadedTenants[0]?.organization_id || userOrgId || '';

      await batchSaveWaterBills({
        period: selectedPeriod,
        organizationId,
        propertyId: targetPropId,
        entries,
        silent: false, // Dispatch event on explicit user save
      });

      // Update cache on explicit user save
      const cacheKey = getWaterCacheKey(activePropertyId, selectedPeriod);
      globalWaterBillsCache.set(cacheKey, readingsMap);
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(`apatma_water_cache_${cacheKey}`, JSON.stringify(readingsMap));
        } catch (e) {}
      }

      setSaveStatus('saved');
      showToast('Water bills saved successfully!');
      setTimeout(() => {
        setSaveStatus((s) => (s === 'saved' ? 'idle' : s));
      }, 3000);
    } catch (err: any) {
      console.error('Manual save water bills failed:', err);
      setSaveStatus('error');
      showToast(err.message || 'Failed to save water bills', 'error');
    }
  };

  // Background fetch for water bills (no blocking spinner!)
  const loadWaterBills = useCallback(async () => {
    try {
      setIsValidating(true);
      isInitialLoadRef.current = true;
      const activePropId = activePropertyId !== 'ALL' ? activePropertyId : undefined;
      const [yearNum, monthNum] = selectedPeriod.split('-').map(Number);
      const priorDate = new Date(yearNum, monthNum - 2, 1);
      const priorPeriod = `${priorDate.getFullYear()}-${String(priorDate.getMonth() + 1).padStart(2, '0')}`;
      const nextDate = new Date(yearNum, monthNum, 1);
      const nextPeriod = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;

      const [existingBills, priorBills, nextBills] = await Promise.all([
        fetchWaterBillsForPeriod(selectedPeriod, activePropId),
        fetchWaterBillsForPeriod(priorPeriod, activePropId),
        fetchWaterBillsForPeriod(nextPeriod, activePropId),
      ]);

      const cacheKey = getWaterCacheKey(activePropertyId, selectedPeriod);

      setReadingsMap((prevMap) => {
        const nextMap = { ...prevMap };
        loadedUnits.forEach((u) => {
          const assignedTenant = loadedTenants.find((t) => t.unit_id === u.id);
          const existingBill = existingBills.find((b) => b.unit_id === u.id) ||
            (assignedTenant ? existingBills.find((b) => b.tenant_id === assignedTenant.id) : undefined);
          const priorBill = priorBills.find((b) => b.unit_id === u.id) ||
            (assignedTenant ? priorBills.find((b) => b.tenant_id === assignedTenant.id) : undefined);
          const nextBill = nextBills.find((b) => b.unit_id === u.id) ||
            (assignedTenant ? nextBills.find((b) => b.tenant_id === assignedTenant.id) : undefined);

          let prev = 0;
          if (existingBill?.previous_reading !== undefined && existingBill.previous_reading !== null) {
            prev = Number(existingBill.previous_reading);
          } else if (priorBill?.current_reading !== undefined && priorBill.current_reading !== null) {
            prev = Number(priorBill.current_reading);
          }

          let curr = 0;
          if (existingBill?.current_reading !== undefined && existingBill.current_reading !== null && Number(existingBill.current_reading) > 0) {
            curr = Number(existingBill.current_reading);
          } else if (nextBill?.previous_reading !== undefined && nextBill.previous_reading !== null && Number(nextBill.previous_reading) > 0) {
            curr = Number(nextBill.previous_reading);
          } else if (nextBill?.current_reading !== undefined && nextBill.current_reading !== null && Number(nextBill.current_reading) > 0) {
            curr = Number(nextBill.current_reading);
          }

          const rate = existingBill?.rate !== undefined && existingBill.rate !== null
            ? Number(existingBill.rate)
            : (appSettings.defaultWaterRate || 150);

          let unitsConsumed = 0;
          if (existingBill?.consumption !== undefined && existingBill.consumption !== null) {
            unitsConsumed = Number(existingBill.consumption);
          } else if (curr > 0 || prev > 0) {
            unitsConsumed = Math.max(0, curr - prev);
          } else if (existingBill?.amount !== undefined && existingBill.amount !== null && rate > 0) {
            unitsConsumed = Math.round(Number(existingBill.amount) / rate);
          }

          const amount = existingBill?.amount !== undefined && existingBill.amount !== null
            ? Number(existingBill.amount)
            : unitsConsumed * rate;

          const floorName = resolveUnitFloor(u, activeFloors);

          nextMap[u.id] = {
            unitId: u.id,
            unitNumber: u.unit_number,
            floorName,
            unitType: u.unit_type,
            tenantId: assignedTenant ? assignedTenant.id : null,
            tenantName: assignedTenant ? assignedTenant.name : null,
            status: u.status,
            previousReading: prev,
            currentReading: curr,
            unitsConsumed,
            rate,
            amount,
            existingBillId: existingBill?.id,
          };
        });

        // Store in global cache and session storage
        globalWaterBillsCache.set(cacheKey, nextMap);
        if (typeof window !== 'undefined') {
          try {
            sessionStorage.setItem(`apatma_water_cache_${cacheKey}`, JSON.stringify(nextMap));
          } catch (e) {}
        }

        return nextMap;
      });

      setTimeout(() => {
        isInitialLoadRef.current = false;
      }, 400);
    } catch (err: any) {
      console.error('Error fetching water bills:', err);
    } finally {
      setIsValidating(false);
    }
  }, [selectedPeriod, activePropertyId, loadedUnits, loadedTenants, activeFloors, appSettings.defaultWaterRate]);

  useEffect(() => {
    loadWaterBills();
  }, [loadWaterBills]);

  // Handle Reading Field Updates + Debounced Auto-Save
  const handleReadingChange = (
    unitId: string,
    field: 'previousReading' | 'currentReading' | 'unitsConsumed' | 'amount',
    val: number
  ) => {
    setReadingsMap((prev) => {
      const current = prev[unitId];
      if (!current) return prev;

      const updated = { ...current, [field]: val };

      if (field === 'unitsConsumed') {
        const units = Math.max(0, val);
        updated.unitsConsumed = units;
        updated.amount = units * updated.rate;
        updated.currentReading = updated.previousReading + units;
      } else if (field === 'previousReading' || field === 'currentReading') {
        const consumption = Math.max(0, updated.currentReading - updated.previousReading);
        updated.unitsConsumed = consumption;
        updated.amount = consumption * updated.rate;
      } else if (field === 'amount') {
        updated.amount = val;
        updated.unitsConsumed = updated.rate > 0 ? Math.round(val / updated.rate) : 0;
        updated.currentReading = updated.previousReading + updated.unitsConsumed;
      }

      const nextMap = { ...prev, [unitId]: updated };

      // Update in-memory cache instantly
      const cacheKey = getWaterCacheKey(activePropertyId, selectedPeriod);
      globalWaterBillsCache.set(cacheKey, nextMap);

      // Trigger debounced auto-save if initial load is complete
      if (!isInitialLoadRef.current) {
        setSaveStatus('saving');
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
          executeAutoSave(nextMap);
        }, 1000);
      }

      return nextMap;
    });
  };

  // Period Change with Instant Cache Check
  const handlePeriodChange = (newPeriod: string) => {
    setSelectedPeriod(newPeriod);
    if (typeof window !== 'undefined') {
      localStorage.setItem('apatma_water_bills_period', newPeriod);
    }
    const cacheKey = getWaterCacheKey(activePropertyId, newPeriod);
    if (globalWaterBillsCache.has(cacheKey)) {
      setReadingsMap(globalWaterBillsCache.get(cacheKey)!);
    } else if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem(`apatma_water_cache_${cacheKey}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && Object.keys(parsed).length > 0) {
            globalWaterBillsCache.set(cacheKey, parsed);
            setReadingsMap(parsed);
            return;
          }
        }
      } catch (e) {}
      if (loadedUnits.length > 0) {
        setReadingsMap(
          generateBaselineReadings(loadedUnits, loadedTenants, activeFloors, appSettings.defaultWaterRate || 150)
        );
      }
    }
  };

  // Period Month Shift (Prev / Next)
  const shiftPeriod = (delta: number) => {
    const [y, m] = selectedPeriod.split('-').map(Number);
    const date = new Date(y, m - 1 + delta, 1);
    const newY = date.getFullYear();
    const newM = String(date.getMonth() + 1).padStart(2, '0');
    handlePeriodChange(`${newY}-${newM}`);
  };



  // Filtered Units List
  const filteredReadings = useMemo(() => {
    return Object.values(readingsMap).filter((item) => {
      const matchesSearch =
        searchQuery === '' ||
        item.unitNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.tenantName && item.tenantName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        item.floorName.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesFloor = floorFilter === 'ALL' || item.floorName.toLowerCase() === floorFilter.toLowerCase();

      return matchesSearch && matchesFloor;
    });
  }, [readingsMap, searchQuery, floorFilter]);

  // Systematically Arranged Incrementally from the First Floor Onwards
  const sortedReadings = useMemo(() => {
    return [...filteredReadings].sort((a, b) => {
      return compareUnitsOrRowsByFloor(a.floorName, a.unitNumber, b.floorName, b.unitNumber);
    });
  }, [filteredReadings]);

  // Dynamic Totals
  const totals = useMemo(() => {
    const all = Object.values(readingsMap);
    const totalUnits = all.length;
    const billedUnits = all.filter((r) => r.amount > 0 || r.unitsConsumed > 0 || r.currentReading > 0).length;
    const totalConsumption = all.reduce((sum, r) => sum + (r.unitsConsumed || 0), 0);
    const totalAmount = all.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    return { totalUnits, billedUnits, totalConsumption, totalAmount };
  }, [readingsMap]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col font-sans">
      {/* Toast Banner */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-bounce">
          <div
            className={`px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold flex items-center gap-2 border ${
              toast.type === 'error'
                ? 'bg-rose-950 text-rose-200 border-rose-800'
                : 'bg-slate-900 text-white dark:bg-slate-800 border-slate-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* HEADER NAVBAR */}
      <Navbar
        pageTitle="Water Bills"
        pageIcon={Droplets}
        onRefresh={() => loadWaterBills()}
        loading={isValidating}
      >
        {/* Save Water Bills Button */}
        <DynamicButton
          onClick={handleManualSave}
          variant="outline"
          size="sm"
          loading={saveStatus === 'saving'}
          icon={<Save className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />}
          title="Save all water meter readings & bill entries"
        >
          {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : 'Save Water Bills'}
        </DynamicButton>


        <Link
          href="/units"
          className="hidden sm:flex p-2 sm:p-2.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-[#586c87] dark:text-slate-200 shadow-2xs transition-all cursor-pointer items-center justify-center active:scale-95"
          title="Configure Units & Default Water Rates"
        >
          <Sliders className="w-4 h-4 text-[#586c87] dark:text-slate-200" />
        </Link>
      </Navbar>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        {/* CONTROLS BAR: PERIOD, MODE TOGGLE & GLOBAL RATE */}
        <div className="glass-panel p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Period Navigation (Exact Invoice Design) */}
          <div className="flex items-center gap-3">
            <MonthYearPicker value={selectedPeriod} onChange={handlePeriodChange} />
          </div>

          {/* Mode Switcher: Direct Units Consumed vs Meter Readings */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center bg-white dark:bg-slate-900/90 p-1 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 shadow-2xs gap-1">
              <button
                type="button"
                onClick={() => setEntryMode('DIRECT_UNITS')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer active:scale-95 ${
                  entryMode === 'DIRECT_UNITS'
                    ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                    : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
                title="Enter total units consumed directly"
              >
                <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Units Consumed</span>
              </button>

              <button
                type="button"
                onClick={() => setEntryMode('METER_READINGS')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer active:scale-95 ${
                  entryMode === 'METER_READINGS'
                    ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                    : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
                title="Enter previous & current meter dials"
              >
                <Calculator className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-400 shrink-0" />
                <span>Meter Readings</span>
              </button>
            </div>
          </div>

          {/* Water Rate Badge (Configured in Settings) */}
          <div className="flex items-center gap-2 bg-white dark:bg-slate-900/90 border-[1.5px] border-[#586c87] dark:border-slate-500 rounded-xl px-3.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs">
            <Droplets className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span suppressHydrationWarning>Water Rate: <strong suppressHydrationWarning className="text-slate-900 dark:text-white font-black ml-1">KES {mounted ? appSettings.defaultWaterRate : 0}/unit</strong></span>
          </div>
        </div>

        {/* SEARCH & FLOOR FILTER TOOLBAR: Search on Left, Floor Selector on Right */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
          {/* Search Box on the Left */}
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            wrapperClassName="w-full sm:w-72 shrink-0"
          />

          {/* Condensed Floor Filter on the Right */}
          <div className="relative shrink-0 flex justify-end" ref={floorFilterRef}>
            <button
              type="button"
              onClick={() => setIsFloorFilterOpen((prev) => !prev)}
              className="px-3.5 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer active:scale-95"
              title="Filter Water Bills by Floor"
              aria-expanded={isFloorFilterOpen}
            >
              <Layers className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
              <span>Floor: {floorFilter === 'ALL' ? 'All Floors' : floorFilter}</span>
              {floorFilter !== 'ALL' && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
                  isFloorFilterOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isFloorFilterOpen && (
              <div className="absolute top-full right-0 mt-2 w-52 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Select Floor
                </div>
                <div className="space-y-0.5">
                  {['ALL', ...sortFloorsAscending(appSettings.buildingFloors)].map((fl) => {
                    const isSelected = floorFilter === fl;
                    return (
                      <button
                        key={fl}
                        type="button"
                        onClick={() => {
                          setFloorFilter(fl);
                          setIsFloorFilterOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <span>{fl === 'ALL' ? 'All Floors' : fl}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* WATER READINGS TABLE BY FLOOR */}
        {dataLoading && loadedUnits.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xs">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="animate-pulse flex items-center justify-between p-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-32" />
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-24" />
              </div>
            ))}
          </div>
        ) : sortedReadings.length === 0 ? (
          <div className="p-12 text-center glass-panel rounded-3xl border border-slate-200 dark:border-slate-800">
            <Building2 className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No matching units found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Try adjusting your search filter or floor selection above.
            </p>
          </div>
        ) : (
          <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
            <div className="overflow-auto max-h-[calc(100vh-220px)] min-h-[460px]">
              <table className="w-full text-left text-xs border-separate border-spacing-0">
                <thead className="sticky top-0 z-20 shadow-xs">
                  <tr className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-100 dark:bg-slate-900 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 py-3.5 px-4">
                      Unit
                    </th>
                    <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 py-3.5 px-4">
                      Tenant
                    </th>
                    {entryMode === 'METER_READINGS' ? (
                      <>
                        <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 py-3.5 px-4 text-center">
                          Previous (m³)
                        </th>
                        <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 py-3.5 px-4 text-center">
                          Current (m³)
                        </th>
                        <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 py-3.5 px-4 text-center">
                          Units Consumed (m³)
                        </th>
                      </>
                    ) : (
                      <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 py-3.5 px-4 text-center">
                        Units Consumed (m³)
                      </th>
                    )}
                    <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 py-3.5 px-4 text-center">
                      Rate (KES)
                    </th>
                    <th className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 py-3.5 px-4 text-right">
                      Water Bill (KES)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                  {sortedReadings.map((item, index) => {
                    const prevItem = index > 0 ? sortedReadings[index - 1] : null;
                    const isNewFloor = !prevItem || prevItem.floorName !== item.floorName;
                    const isMissingReading =
                      item.currentReading === 0 && item.unitsConsumed === 0 && item.amount === 0;

                    return (
                      <React.Fragment key={item.unitId}>
                        {/* Subtle Floor Banner divider within the continuous table */}
                        {isNewFloor && (
                          <tr className="bg-slate-100/90 dark:bg-slate-850/90 border-y border-slate-200/90 dark:border-slate-800">
                            <td
                              colSpan={entryMode === 'METER_READINGS' ? 7 : 5}
                              className="py-2.5 px-4 font-bold text-xs text-slate-800 dark:text-slate-200"
                            >
                              <div className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center text-[10px] font-bold">
                                  <Layers className="w-3 h-3" />
                                </div>
                                <span>{item.floorName}</span>
                              </div>
                            </td>
                          </tr>
                        )}

                        <tr className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40 transition-colors">
                          {/* Unit Number & Type */}
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">
                              Unit {item.unitNumber}
                            </div>
                            <span className="text-[10px] font-medium text-slate-400 block">
                              {formatUnitType(item.unitType)}
                            </span>
                          </td>

                          {/* Tenant Column */}
                          <td className="py-3.5 px-4">
                            {item.tenantName ? (
                              <span className="font-semibold text-slate-900 dark:text-white block">
                                {item.tenantName}
                              </span>
                            ) : (
                              <span className="text-[9px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800">
                                VACANT
                              </span>
                            )}
                          </td>

                          {/* Conditional Rendering Based on Mode */}
                          {entryMode === 'METER_READINGS' ? (
                            <>
                              {/* Previous Reading */}
                              <td className="py-3.5 px-4 text-center">
                                <input
                                  type="number"
                                  min="0"
                                  value={item.previousReading === 0 ? '' : item.previousReading}
                                  placeholder="0"
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) =>
                                    handleReadingChange(
                                      item.unitId,
                                      'previousReading',
                                      e.target.value === '' ? 0 : parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className="w-22 px-2.5 py-1.5 text-center font-semibold rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500 transition-all shadow-xs"
                                />
                              </td>

                              {/* Current Reading */}
                              <td className="py-3.5 px-4 text-center">
                                {(() => {
                                  const isMeterLower =
                                    item.currentReading > 0 &&
                                    item.previousReading > 0 &&
                                    item.currentReading < item.previousReading;
                                  return (
                                    <input
                                      type="number"
                                      min="0"
                                      value={item.currentReading === 0 ? '' : item.currentReading}
                                      placeholder="0"
                                      title={
                                        isMeterLower
                                          ? `Warning: Current reading (${item.currentReading}) is lower than previous reading (${item.previousReading})`
                                          : ''
                                      }
                                      onFocus={(e) => e.target.select()}
                                      onChange={(e) =>
                                        handleReadingChange(
                                          item.unitId,
                                          'currentReading',
                                          e.target.value === '' ? 0 : parseFloat(e.target.value) || 0
                                        )
                                      }
                                      className={`w-22 px-2.5 py-1.5 text-center font-bold rounded-xl focus:outline-none focus:ring-2 transition-all shadow-xs ${
                                        isMeterLower
                                          ? 'border-2 border-rose-500 dark:border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-slate-900 dark:text-white focus:ring-rose-500'
                                          : isMissingReading
                                          ? 'border-2 border-sky-400 dark:border-sky-500 bg-sky-500/10 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 focus:ring-sky-500 placeholder-sky-400 dark:placeholder-sky-500'
                                          : 'border border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/40 text-slate-900 dark:text-white focus:ring-sky-500'
                                      }`}
                                    />
                                  );
                                })()}
                              </td>

                              {/* Units Consumed Input */}
                              <td className="py-3.5 px-4 text-center">
                                <input
                                  type="number"
                                  min="0"
                                  value={item.unitsConsumed === 0 ? '' : item.unitsConsumed}
                                  placeholder="0"
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) =>
                                    handleReadingChange(
                                      item.unitId,
                                      'unitsConsumed',
                                      e.target.value === '' ? 0 : parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className={`w-24 px-2.5 py-1.5 text-center font-bold text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 transition-all shadow-xs ${
                                    isMissingReading
                                      ? 'border-2 border-sky-400 dark:border-sky-500 bg-sky-500/10 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 placeholder-sky-400 dark:placeholder-sky-500'
                                      : 'border border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/40 text-slate-900 dark:text-white'
                                  }`}
                                />
                              </td>
                            </>
                          ) : (
                            /* Direct Units Consumed Input Mode */
                            <td className="py-3.5 px-4 text-center">
                              <input
                                type="number"
                                min="0"
                                value={item.unitsConsumed === 0 ? '' : item.unitsConsumed}
                                placeholder="0"
                                onFocus={(e) => e.target.select()}
                                onChange={(e) =>
                                  handleReadingChange(
                                    item.unitId,
                                    'unitsConsumed',
                                    e.target.value === '' ? 0 : parseFloat(e.target.value) || 0
                                  )
                                }
                                className={`w-24 px-2.5 py-1.5 text-center font-bold text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 transition-all shadow-xs ${
                                  isMissingReading
                                    ? 'border-2 border-sky-400 dark:border-sky-500 bg-sky-500/10 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 placeholder-sky-400 dark:placeholder-sky-500'
                                    : 'border border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/40 text-slate-900 dark:text-white'
                                }`}
                              />
                            </td>
                          )}

                          {/* Rate (Read-only from Settings) */}
                          <td className="py-3.5 px-4 text-center font-bold text-slate-600 dark:text-slate-400">
                            KES {item.rate}
                          </td>

                          {/* Total Water Bill (Calculated / Editable) */}
                          <td className="py-3.5 px-4 text-right">
                            <input
                              type="number"
                              min="0"
                              value={item.amount === 0 ? '' : item.amount}
                              placeholder="0"
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleReadingChange(
                                  item.unitId,
                                  'amount',
                                  e.target.value === '' ? 0 : parseFloat(e.target.value) || 0
                                )
                              }
                              className={`w-26 px-2.5 py-1.5 text-right font-extrabold rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 transition-all shadow-xs ${
                                isMissingReading
                                  ? 'border-2 border-sky-400 dark:border-sky-500 bg-sky-500/10 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 placeholder-sky-400 dark:placeholder-sky-500'
                                  : 'border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-950 text-slate-900 dark:text-white'
                              }`}
                            />
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
