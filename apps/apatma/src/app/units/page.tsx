'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
  Settings as SettingsIcon,
  Building2,
  Droplets,
  Trash2,
  Save,
  Sparkles,
  Plus,
  Search,
  Edit3,
  X,
  Loader2,
  Home,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  LayoutGrid,
  Table,
  Check,
  Zap,
  RefreshCw,
  CreditCard,
  ArrowRight,
  SlidersHorizontal,
  Shield,
  Wifi,
  Sun,
  Moon,
  User,
  Phone,
  MessageSquare,
  ExternalLink,
  Calendar,
  Filter,
  ChevronDown,
  KeyRound,
} from 'lucide-react';
import { EditActionButton, DeleteActionButton } from '../../components/ActionButtons';
import { AppButton } from '../../components/AppButton';
import { DynamicButton } from '../../components/DynamicButton';
import { Navbar } from '../../components/Navbar';
import { useTheme } from '../../context/ThemeContext';
import {
  AppSettings,
  EMPTY_PROPERTY_SETTINGS,
  DEFAULT_SETTINGS,
  BUILTIN_UNIT_TYPES,
  CustomUnitType,
  UtilityType,
  CustomUtility,
  SecurityDepositConfig,
  DepositCalculationType,
  DEFAULT_SECURITY_DEPOSITS,
  getEffectiveSecurityDeposits,
  calculateMoveInDeposits,
  calculateMoveInDepositsForUnitType,
  isRentDepositRule,
  getEffectiveUtilities,
  getAppSettings,
  getAppSettingsSync,
  saveAppSettings,
  sanitizeAppSettings,
  populateSettingsFromUnits,
  clearLocalSettingsCache,
  getDefaultRentForUnitType,
  normalizeUnitTypeKey,
} from '../../lib/settingsService';
import { ToastContainer, ToastMessage } from '../../components/Toast';
import { ExportShareMenu } from '../../components/ExportShareMenu';
import { SearchInput } from '../../components/SearchInput';
import { ExportReportOptions } from '../../lib/exportService';
import { useData } from '../../context/DataContext';
import { supabase } from '../../lib/supabase';
import { Unit, Property, UnitStatus } from '../../types/database';
import {
  formatUnitType,
  formatUnitTypeFull,
  formatCurrency,
  parseCleanNumberInput,
  formatDisplayDate,
  formatWhatsAppNumber,
} from '../../lib/formatters';

import {
  saveUnitFloorLocally,
  getUnitFloorLocally,
  inferFloorFromUnitNumber,
  resolveUnitFloor,
  matchToConfiguredFloor,
  getFloorAscendingWeight,
  sortFloorsAscending,
} from '../../lib/floorService';
import { getStoredActivePropertyId, setStoredActivePropertyId } from '../../lib/propertyService';

export {
  saveUnitFloorLocally,
  getUnitFloorLocally,
  inferFloorFromUnitNumber,
  resolveUnitFloor,
  matchToConfiguredFloor,
  getFloorAscendingWeight,
  sortFloorsAscending,
};

export default function UnitsPage() {
  const { isDark, toggleTheme } = useTheme();

  const {
    properties: contextProperties,
    units: contextUnits,
    tenants: contextTenants,
    appSettings: contextSettings,
    refreshData,
    activePropertyId: contextActivePropId,
    setActivePropertyId,
    activePropertyName,
  } = useData();

  const [settings, setSettings] = useState<AppSettings>(contextSettings || EMPTY_PROPERTY_SETTINGS);
  const latestSettingsRef = useRef<AppSettings>(settings);
  useEffect(() => {
    latestSettingsRef.current = settings;
  }, [settings]);

  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Synchronize settings with contextSettings from DataContext
  useEffect(() => {
    if (contextSettings) {
      setSettings(contextSettings);
      latestSettingsRef.current = contextSettings;
    }
  }, [contextSettings]);

  const properties = contextProperties;
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(contextActivePropId || 'ALL');

  useEffect(() => {
    if (contextActivePropId) {
      setSelectedPropertyId(contextActivePropId);
    }
  }, [contextActivePropId]);

  // Compute processed units synchronously for 0ms instant display without empty flash
  const units = useMemo(() => {
    const activeFloors = settings.buildingFloors;
    return contextUnits.map((u) => {
      const matchedProp = properties.find((p) => p.id === u.property_id) || properties[0];
      const finalFloor = resolveUnitFloor(u, activeFloors, settings.unitFloorMap);
      return {
        ...u,
        properties: matchedProp,
        floor_number: finalFloor,
      };
    });
  }, [contextUnits, properties, settings.buildingFloors, settings.unitFloorMap]);

  const [unitSearch, setUnitSearch] = useState<string>('');
  const [unitStatusFilter, setUnitStatusFilter] = useState<string>('ALL');
  const [isUnitStatusFilterOpen, setIsUnitStatusFilterOpen] = useState<boolean>(false);
  const unitStatusFilterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (unitStatusFilterRef.current && !unitStatusFilterRef.current.contains(event.target as Node)) {
        setIsUnitStatusFilterOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsUnitStatusFilterOpen(false);
      }
    }
    if (isUnitStatusFilterOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isUnitStatusFilterOpen]);
  const [viewMode, setViewMode] = useState<'TABLE' | 'FLOOR_ROWS' | 'GRID'>('FLOOR_ROWS');

  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Debounced Auto-Save
  const triggerAutoSave = useCallback((newSettings: AppSettings, propId?: string) => {
    latestSettingsRef.current = newSettings;
    const targetPropId =
      propId || (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId());
    if (typeof window !== 'undefined') {
      try {
        const storageKey = targetPropId
          ? `apatma_app_settings_${targetPropId}`
          : 'apatma_app_settings_v1';
        localStorage.setItem(storageKey, JSON.stringify(newSettings));
      } catch {}
    }
    setSaveStatus('saving');
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    saveTimeoutRef.current = setTimeout(async () => {
      try {
        await saveAppSettings(newSettings, targetPropId);
        setSaveStatus('saved');
        setTimeout(() => {
          setSaveStatus((curr) => (curr === 'saved' ? 'idle' : curr));
        }, 2500);
      } catch (err) {
        console.warn('Auto-save error:', err);
        setSaveStatus('idle');
      }
    }, 600);
  }, [selectedPropertyId]);

  const flushAutoSave = useCallback(async (propIdOrEvent?: string | React.FocusEvent) => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    const propId = typeof propIdOrEvent === 'string' ? propIdOrEvent : undefined;
    const targetPropId =
      propId || (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId());
    setSaveStatus('saving');
    try {
      await saveAppSettings(latestSettingsRef.current, targetPropId);
      setSaveStatus('saved');
      setTimeout(() => {
        setSaveStatus((curr) => (curr === 'saved' ? 'idle' : curr));
      }, 2500);
    } catch {
      setSaveStatus('idle');
    }
  }, [selectedPropertyId]);

  // Custom Unit Type State
  const [newTypeNameInput, setNewTypeNameInput] = useState<string>('');
  const [newTypeRentInput, setNewTypeRentInput] = useState<number | string>(15000);

  // Custom Floor State
  const [newFloorInput, setNewFloorInput] = useState<string>('');
  const [deleteFloorTarget, setDeleteFloorTarget] = useState<string | null>(null);
  const [targetReassignFloor, setTargetReassignFloor] = useState<string>('');
  const [reassigningFloorUnits, setReassigningFloorUnits] = useState<boolean>(false);

  // Custom Utility State
  const [newUtilityNameInput, setNewUtilityNameInput] = useState<string>('');
  const [newUtilityTypeInput, setNewUtilityTypeInput] = useState<UtilityType>('fixed');
  const [newUtilityRateInput, setNewUtilityRateInput] = useState<number | string>(500);

  // Security Deposit Settings State
  const [newDepositNameInput, setNewDepositNameInput] = useState<string>('');
  const [newDepositTypeInput, setNewDepositTypeInput] = useState<DepositCalculationType>('months_rent');
  const [newDepositValueInput, setNewDepositValueInput] = useState<number | string>(1);

  // Unit Modal State
  const [isUnitModalOpen, setIsUnitModalOpen] = useState<boolean>(false);
  const [unitModalTab, setUnitModalTab] = useState<'SINGLE' | 'BATCH'>('SINGLE');
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);

  // Current active resident / tenant assigned to the unit being edited
  const currentUnitTenant = useMemo(() => {
    if (!editingUnit || !contextTenants || contextTenants.length === 0) return null;
    return (
      contextTenants.find((t) => t.unit_id === editingUnit.id && !t.move_out_date && t.status === 'ACTIVE') ||
      contextTenants.find((t) => t.unit_id === editingUnit.id) ||
      null
    );
  }, [editingUnit, contextTenants]);

  // Memoized map of unit_id -> active resident name for instant O(1) lookup on unit cards
  const unitTenantMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!contextTenants) return map;
    for (const t of contextTenants) {
      if (t.unit_id) {
        if (!map.has(t.unit_id) || (t.status === 'ACTIVE' && !t.move_out_date)) {
          map.set(t.unit_id, t.name);
        }
      }
    }
    return map;
  }, [contextTenants]);
  const [modalUnitNumber, setModalUnitNumber] = useState<string>('');
  const [modalPropertyId, setModalPropertyId] = useState<string>('');
  const [modalFloorNumber, setModalFloorNumber] = useState<string>('Ground Floor');
  const [userSelectedFloor, setUserSelectedFloor] = useState<boolean>(false);
  const [modalUnitType, setModalUnitType] = useState<string>('ONE_BEDROOM');
  const [modalRentAmount, setModalRentAmount] = useState<number | string>(15000);
  const [modalGarbageAmount, setModalGarbageAmount] = useState<number | string>(300);
  const [modalStatus, setModalStatus] = useState<UnitStatus>('VACANT');
  const [savingUnit, setSavingUnit] = useState<boolean>(false);
  const [unitModalError, setUnitModalError] = useState<string | null>(null);

  // Batch Generation State
  const [batchFloorNumber, setBatchFloorNumber] = useState<string>('Ground Floor');
  const [batchPrefix, setBatchPrefix] = useState<string>('A');
  const [batchStartNumber, setBatchStartNumber] = useState<number | string>(1);
  const [batchEndNumber, setBatchEndNumber] = useState<number | string>(10);
  const [batchSuffix, setBatchSuffix] = useState<string>('');
  const [batchPadZero, setBatchPadZero] = useState<boolean>(false);
  const [batchUnitType, setBatchUnitType] = useState<string>('ONE_BEDROOM');
  const [batchRentAmount, setBatchRentAmount] = useState<number | string>(15000);
  const [batchGarbageAmount, setBatchGarbageAmount] = useState<number | string>(300);
  const [batchStatus, setBatchStatus] = useState<UnitStatus>('VACANT');
  const [batchExcludedUnits, setBatchExcludedUnits] = useState<Record<string, boolean>>({});
  const [savingBatch, setSavingBatch] = useState<boolean>(false);

  // Delete Unit Confirmation State
  const [deleteUnitTarget, setDeleteUnitTarget] = useState<Unit | null>(null);
  const [deletingUnit, setDeletingUnit] = useState<boolean>(false);

  const addToast = useCallback((type: 'success' | 'error' | 'info', title: string, message?: string) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const settingsRef = useRef<AppSettings>(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Manual Refresh Handler
  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshData(true);
      addToast('success', 'Refreshed', 'Settings and house units updated from database.');
    } catch (err) {
      console.error('Error refreshing settings:', err);
      addToast('error', 'Refresh Failed', 'Could not reload data. Check connection.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await flushAutoSave();
    addToast(
      'success',
      'Settings Saved',
      'Default pricing for unit types, garbage, and water unit rates updated successfully.'
    );
  };

  const updateRentPrice = (key: string, val: number | string) => {
    const clean = parseCleanNumberInput(val);
    const num = typeof clean === 'number' ? clean : 0;
    const newSettings: AppSettings = {
      ...settings,
      rentByUnitType: {
        ...settings.rentByUnitType,
        [key]: num,
      },
    };
    setSettings(newSettings);
    triggerAutoSave(newSettings);
  };

  // Add a Custom Unit Type
  const handleAddCustomUnitType = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newTypeNameInput.trim();
    if (!label) return;

    const key = label.toUpperCase().replace(/[^A-Z0-9]/g, '_');
    const currentTypes = Array.isArray(settings.customUnitTypes)
      ? settings.customUnitTypes
      : BUILTIN_UNIT_TYPES;

    if (currentTypes.some((t) => t.key === key || t.label.toLowerCase() === label.toLowerCase())) {
      addToast('info', 'Unit Type Exists', `"${label}" is already in your unit types list.`);
      return;
    }

    const rentNumber = Math.max(0, Number(newTypeRentInput) || 0);
    const newCustomType: CustomUnitType = { key, label, isCustom: true };
    const updatedTypes = [...currentTypes, newCustomType];
    const updatedRent = { ...settings.rentByUnitType, [key]: rentNumber };

    const newSettings: AppSettings = {
      ...settings,
      customUnitTypes: updatedTypes,
      rentByUnitType: updatedRent,
    };

    setSettings(newSettings);
    await saveAppSettings(newSettings);
    setNewTypeNameInput('');
    setNewTypeRentInput(15000);
    addToast('success', 'Custom Unit Type Created!', `"${label}" created with default rent ${formatCurrency(rentNumber)}.`);
  };

  // Remove a Unit Type (with strict data dependency checks)
  const handleRemoveCustomUnitType = async (keyToRemove: string) => {
    const currentTypes = Array.isArray(settings.customUnitTypes)
      ? settings.customUnitTypes
      : BUILTIN_UNIT_TYPES;

    const typeToRemove = currentTypes.find((t) => t.key === keyToRemove);
    const typeLabel = typeToRemove?.label || keyToRemove;

    // Check if any units in inventory for this property are using this unit type
    const activePropId = getStoredActivePropertyId();
    const normTarget = normalizeUnitTypeKey(keyToRemove);
    const matchingUnits = units.filter((u: Unit) => {
      if (activePropId && activePropId !== 'ALL' && u.property_id && u.property_id !== activePropId) {
        return false;
      }
      if (!u.unit_type) return false;
      const normU = normalizeUnitTypeKey(u.unit_type);
      return normU === normTarget || u.unit_type === keyToRemove || u.unit_type.toLowerCase() === typeLabel.toLowerCase();
    });

    if (matchingUnits.length > 0) {
      const sampleNumbers = matchingUnits.slice(0, 4).map((u: Unit) => `Unit ${u.unit_number}`).join(', ');
      const extraCount = matchingUnits.length > 4 ? ` and ${matchingUnits.length - 4} more` : '';

      addToast(
        'error',
        'Cannot Delete Unit Type',
        `Category "${typeLabel}" currently has ${matchingUnits.length} house unit(s) (${sampleNumbers}${extraCount}) assigned to it. Please delete or update those house units before deleting this category.`
      );
      return;
    }

    const updatedTypes = currentTypes.filter((t) => t.key !== keyToRemove);
    const updatedRent = { ...settings.rentByUnitType };
    delete updatedRent[keyToRemove];

    const newSettings: AppSettings = {
      ...settings,
      customUnitTypes: updatedTypes,
      rentByUnitType: updatedRent,
    };

    setSettings(newSettings);
    await saveAppSettings(newSettings);
    addToast('success', 'Unit Type Removed', `"${typeLabel}" was removed from unit categories.`);
  };

  // Add a Custom Floor
  const handleAddCustomFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFloorInput.trim();
    if (!clean) return;

    if (settings.buildingFloors.some((f) => f.toLowerCase() === clean.toLowerCase())) {
      addToast('info', 'Floor Already Exists', `"${clean}" is already in your building floor list.`);
      return;
    }

    const updatedFloors = [...settings.buildingFloors, clean];
    const newSettings = { ...settings, buildingFloors: updatedFloors };
    setSettings(newSettings);
    await saveAppSettings(newSettings);
    setNewFloorInput('');
    addToast('success', 'New Floor Added!', `"${clean}" is now available in floor dropdowns.`);
  };

  // Remove a Custom Floor (Opens Safety Reassignment Modal)
  const handleRemoveCustomFloor = (floorToRemove: string) => {
    const remainingFloors = settings.buildingFloors.filter(
      (f) => f.toLowerCase() !== floorToRemove.toLowerCase()
    );

    setDeleteFloorTarget(floorToRemove);
    setTargetReassignFloor(remainingFloors[0] || '');
  };

  // Confirm Floor Deletion
  const confirmDeleteFloor = async () => {
    if (!deleteFloorTarget) return;

    const activePropId = selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId();
    const activeFloors = settings.buildingFloors;
    const affectedUnits = units.filter((u: Unit) => {
      if (activePropId && activePropId !== 'ALL' && u.property_id && u.property_id !== activePropId) {
        return false;
      }
      const fl = resolveUnitFloor(u, activeFloors);
      return fl.toLowerCase() === deleteFloorTarget.toLowerCase();
    });

    if (affectedUnits.length > 0) {
      addToast(
        'error',
        'Cannot Delete Floor',
        `"${deleteFloorTarget}" has ${affectedUnits.length} house unit(s). Please delete all units on this floor first before removing the floor.`
      );
      return;
    }

    const updatedFloors = settings.buildingFloors.filter((f) => f.toLowerCase() !== deleteFloorTarget.toLowerCase());
    const newSettings = { ...settings, buildingFloors: updatedFloors };
    setSettings(newSettings);
    await saveAppSettings(newSettings, activePropId);
    addToast('success', 'Floor Removed', `"${deleteFloorTarget}" was removed from building floors.`);
    setDeleteFloorTarget(null);
    await refreshData(true);
  };

  // Add a Custom Utility
  const handleAddCustomUtility = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = newUtilityNameInput.trim();
    if (!cleanName) return;

    const currentUtils = getEffectiveUtilities(settings);
    if (currentUtils.some((u) => u.name.toLowerCase() === cleanName.toLowerCase())) {
      addToast('info', 'Utility Exists', `"${cleanName}" is already in your utilities list.`);
      return;
    }

    const rateNumber = Math.max(0, Number(newUtilityRateInput) || 0);
    const id = `util_${Date.now()}`;
    const newUtility: CustomUtility = {
      id,
      name: cleanName,
      type: newUtilityTypeInput,
      rate: rateNumber,
      unit: newUtilityTypeInput === 'metered' ? 'unit' : 'month',
      isBuiltIn: false,
    };

    const isGarbage = cleanName.toLowerCase().includes('garbage') || cleanName.toLowerCase().includes('trash');
    const isWater = cleanName.toLowerCase().includes('water');

    const updatedUtils = [...currentUtils, newUtility];
    const newSettings: AppSettings = {
      ...settings,
      customUtilities: updatedUtils,
      ...(isGarbage ? { defaultGarbageFee: rateNumber } : {}),
      ...(isWater ? { defaultWaterRate: rateNumber } : {}),
    };

    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    await saveAppSettings(newSettings, targetPropId);
    await refreshData(false);
    setNewUtilityNameInput('');
    setNewUtilityRateInput(500);
    addToast('success', 'Utility Added', `"${cleanName}" added at KSh ${rateNumber.toLocaleString()}.`);
  };

  // Update a Utility Charge
  const updateUtilityRate = (id: string, rawVal: string) => {
    const rateNumber = Math.max(0, Number(parseCleanNumberInput(rawVal)) || 0);
    const currentUtils = getEffectiveUtilities(settings);
    const targetUtil = currentUtils.find((u) => u.id === id);
    if (!targetUtil) return;

    const isGarbage = id === 'util_garbage' || targetUtil.name.toLowerCase().includes('garbage') || targetUtil.name.toLowerCase().includes('trash');
    const isWater = id === 'util_water' || targetUtil.name.toLowerCase().includes('water');

    const updatedUtils = currentUtils.map((u) => {
      if (u.id === id) {
        return { ...u, rate: rateNumber };
      }
      return u;
    });

    const newSettings: AppSettings = {
      ...settings,
      customUtilities: updatedUtils,
      ...(isGarbage ? { defaultGarbageFee: rateNumber } : {}),
      ...(isWater ? { defaultWaterRate: rateNumber } : {}),
    };

    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    triggerAutoSave(newSettings, targetPropId);
  };

  // Remove a Custom Utility
  const handleRemoveCustomUtility = async (idToRemove: string) => {
    const currentUtils = getEffectiveUtilities(settings);
    const targetUtil = currentUtils.find((u) => u.id === idToRemove);
    const utilName = targetUtil?.name || 'Utility';

    const isGarbage = idToRemove === 'util_garbage' || utilName.toLowerCase().includes('garbage') || utilName.toLowerCase().includes('trash');
    const isWater = idToRemove === 'util_water' || utilName.toLowerCase().includes('water');

    const updatedUtils = currentUtils.filter((u) => u.id !== idToRemove);

    const newSettings: AppSettings = {
      ...settings,
      customUtilities: updatedUtils,
      ...(isGarbage ? { defaultGarbageFee: 0 } : {}),
      ...(isWater ? { defaultWaterRate: 0 } : {}),
    };

    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    await saveAppSettings(newSettings, targetPropId);
    await refreshData(false);
    addToast('success', 'Utility Removed', `"${utilName}" was removed from property utilities.`);
  };

  // Add a Custom Security Deposit
  const handleAddSecurityDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newDepositNameInput.trim();
    if (!cleanName) {
      addToast('error', 'Missing Name', 'Please provide a name for this security deposit (e.g. Water Deposit, Key Deposit).');
      return;
    }

    const currentDeposits = getEffectiveSecurityDeposits(settings);
    const valueNum = Math.max(0, Number(newDepositValueInput) || 0);
    const id = `dep_${Date.now()}`;
    const newDep: SecurityDepositConfig = {
      id,
      name: cleanName,
      type: newDepositTypeInput,
      value: valueNum,
      isBuiltIn: false,
      description: newDepositTypeInput === 'months_rent' ? `${valueNum} Month(s) Rent upfront` : `KES ${valueNum.toLocaleString()} fixed deposit`,
    };

    const updatedDeposits = [...currentDeposits, newDep];
    const newSettings: AppSettings = {
      ...settings,
      securityDeposits: updatedDeposits,
    };

    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    await saveAppSettings(newSettings, targetPropId);
    await refreshData(false);
    setNewDepositNameInput('');
    setNewDepositValueInput(1);
    addToast('success', 'Deposit Rule Added', `"${cleanName}" added to move-in deposits.`);
  };

  // Update a Security Deposit Value
  const handleUpdateDepositValue = (id: string, rawVal: string) => {
    const valueNum = Math.max(0, Number(parseCleanNumberInput(rawVal)) || 0);
    const currentDeposits = getEffectiveSecurityDeposits(latestSettingsRef.current);
    const updated = currentDeposits.map((d) => {
      if (d.id === id) {
        return {
          ...d,
          value: valueNum,
          description: d.type === 'months_rent' ? `${valueNum} Month(s) Rent upfront` : `KES ${valueNum.toLocaleString()} fixed deposit`,
        };
      }
      return d;
    });

    const newSettings: AppSettings = {
      ...latestSettingsRef.current,
      securityDeposits: updated,
    };

    latestSettingsRef.current = newSettings;
    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    triggerAutoSave(newSettings, targetPropId);
  };

  // Remove a Custom Security Deposit
  const handleRemoveSecurityDeposit = async (idToRemove: string) => {
    const currentDeposits = getEffectiveSecurityDeposits(latestSettingsRef.current);
    const targetDep = currentDeposits.find((d) => d.id === idToRemove);
    const depName = targetDep?.name || 'Security Deposit';

    const updated = currentDeposits.filter((d) => d.id !== idToRemove);
    const newSettings: AppSettings = {
      ...latestSettingsRef.current,
      securityDeposits: updated,
    };

    latestSettingsRef.current = newSettings;
    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    await saveAppSettings(newSettings, targetPropId);
    await refreshData(false);
    addToast('success', 'Deposit Rule Removed', `"${depName}" was removed from move-in deposits.`);
  };

  // Toggle Deposit Type between Months of Rent and Fixed KES Amount
  const handleToggleDepositType = (id: string) => {
    const currentDeposits = getEffectiveSecurityDeposits(latestSettingsRef.current);
    const updated = currentDeposits.map((d) => {
      if (d.id === id) {
        const nextType: DepositCalculationType = d.type === 'months_rent' ? 'fixed_amount' : 'months_rent';
        const nextVal = nextType === 'months_rent' ? 1 : 10000;
        return {
          ...d,
          type: nextType,
          value: nextVal,
          description: nextType === 'months_rent' ? `${nextVal} Month(s) Rent upfront` : `KES ${nextVal.toLocaleString()} fixed deposit`,
        };
      }
      return d;
    });

    const newSettings: AppSettings = {
      ...latestSettingsRef.current,
      securityDeposits: updated,
    };

    latestSettingsRef.current = newSettings;
    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    triggerAutoSave(newSettings, targetPropId);
  };

  // Update Deposit Period (Months) for a specific Unit Type
  const handleUpdateUnitTypeDepositMonths = (unitTypeKey: string, monthsValue: string) => {
    const num = Math.max(0, parseFloat(monthsValue) || 0);
    const normKey = normalizeUnitTypeKey(unitTypeKey);
    const rent = Number(latestSettingsRef.current.rentByUnitType[normKey] ?? latestSettingsRef.current.rentByUnitType[unitTypeKey] ?? getDefaultRentForUnitType(unitTypeKey, latestSettingsRef.current)) || 0;
    const calcAmt = Math.round(rent * num);

    const nextDepositMonths = {
      ...(latestSettingsRef.current.depositMonthsByUnitType || {}),
      [unitTypeKey]: num,
      [normKey]: num,
    };
    const nextDepositAmounts = {
      ...(latestSettingsRef.current.depositAmountByUnitType || {}),
      [unitTypeKey]: calcAmt,
      [normKey]: calcAmt,
    };

    const newSettings: AppSettings = {
      ...latestSettingsRef.current,
      depositMonthsByUnitType: nextDepositMonths,
      depositAmountByUnitType: nextDepositAmounts,
    };
    latestSettingsRef.current = newSettings;
    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    triggerAutoSave(newSettings, targetPropId);
  };

  // Update Explicit Rent Deposit Amount (KES) for a specific Unit Type
  const handleUpdateUnitTypeRentDepositAmount = (unitTypeKey: string, rawVal: string, monthlyRent: number) => {
    const amtNum = Math.max(0, Number(parseCleanNumberInput(rawVal)) || 0);
    const normKey = normalizeUnitTypeKey(unitTypeKey);
    const months = monthlyRent > 0 ? Math.round((amtNum / monthlyRent) * 100) / 100 : 1;

    const nextDepositAmounts = {
      ...(latestSettingsRef.current.depositAmountByUnitType || {}),
      [unitTypeKey]: amtNum,
      [normKey]: amtNum,
    };
    const nextDepositMonths = {
      ...(latestSettingsRef.current.depositMonthsByUnitType || {}),
      [unitTypeKey]: months,
      [normKey]: months,
    };

    const newSettings: AppSettings = {
      ...latestSettingsRef.current,
      depositMonthsByUnitType: nextDepositMonths,
      depositAmountByUnitType: nextDepositAmounts,
    };
    latestSettingsRef.current = newSettings;
    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    triggerAutoSave(newSettings, targetPropId);
  };

  // Update Individual Custom Deposit Amount (KES) for a specific Unit Type and Deposit ID
  const handleUpdateUnitTypeCustomDeposit = (unitTypeKey: string, depositId: string, rawVal: string) => {
    const amtNum = Math.max(0, Number(parseCleanNumberInput(rawVal)) || 0);
    const normKey = normalizeUnitTypeKey(unitTypeKey);

    const prevMap = latestSettingsRef.current.customDepositsByUnitType || {};
    const unitMap = { ...(prevMap[unitTypeKey] || prevMap[normKey] || {}) };
    unitMap[depositId] = amtNum;

    const nextCustomDeposits = {
      ...prevMap,
      [unitTypeKey]: unitMap,
      [normKey]: unitMap,
    };

    const newSettings: AppSettings = {
      ...latestSettingsRef.current,
      customDepositsByUnitType: nextCustomDeposits,
    };
    latestSettingsRef.current = newSettings;
    const targetPropId = (selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId()) || undefined;
    setSettings(newSettings);
    triggerAutoSave(newSettings, targetPropId);
  };

  // Utility Icon Helper
  const getUtilityIcon = (name: string, _type: UtilityType) => {
    const lower = name.toLowerCase();
    if (lower.includes('water')) return <Droplets className="w-3.5 h-3.5" />;
    if (lower.includes('garbage') || lower.includes('trash') || lower.includes('sanitation')) return <Trash2 className="w-3.5 h-3.5" />;
    if (lower.includes('security') || lower.includes('guard')) return <Shield className="w-3.5 h-3.5" />;
    if (lower.includes('wifi') || lower.includes('internet') || lower.includes('net')) return <Wifi className="w-3.5 h-3.5" />;
    if (lower.includes('power') || lower.includes('electric') || lower.includes('token') || lower.includes('generator')) return <Zap className="w-3.5 h-3.5" />;
    return <SlidersHorizontal className="w-3.5 h-3.5" />;
  };

  // Open Unit Modal for Add or Edit
  const openUnitModal = async (unit?: Unit, defaultFloor?: string, tab: 'SINGLE' | 'BATCH' = 'SINGLE') => {
    const activeFloors = settings.buildingFloors.length > 0 ? settings.buildingFloors : DEFAULT_SETTINGS.buildingFloors;
    
    // Auto-resolve property ID or create default building if properties is empty
    let resolvedPropId = modalPropertyId && modalPropertyId !== 'ALL' ? modalPropertyId : (getStoredActivePropertyId() || properties[0]?.id || '');
    if (!resolvedPropId || resolvedPropId === 'ALL') {
      if (properties.length > 0) {
        resolvedPropId = properties[0].id;
      } else {
        try {
          const { createProperty, setStoredActivePropertyId } = await import('../../lib/propertyService');
          const defaultProp = await createProperty({
            name: 'Main Apartment Building',
            address: 'Nairobi, Kenya',
            propertyType: 'Residential Apartments',
          });
          if (defaultProp) {
            resolvedPropId = defaultProp.id;
            await refreshData(true);
            setStoredActivePropertyId(defaultProp.id);
          }
        } catch (err) {
          console.warn('Could not auto-create property in openUnitModal:', err);
        }
      }
    }

    if (unit) {
      setUnitModalTab('SINGLE');
      setEditingUnit(unit);
      setModalUnitNumber(unit.unit_number);
      setModalPropertyId(unit.property_id || resolvedPropId);
      const storedFloor = resolveUnitFloor(unit, activeFloors, settings.unitFloorMap);
      setModalFloorNumber(storedFloor);
      setUserSelectedFloor(true);
      const availableTypes = Array.isArray(settings.customUnitTypes)
        ? settings.customUnitTypes
        : BUILTIN_UNIT_TYPES;
      const defaultType = availableTypes[0]?.key || 'ONE_BEDROOM';
      setModalUnitType(unit.unit_type || defaultType);
      setModalRentAmount(Number(unit.rent_amount) || getDefaultRentForUnitType(unit.unit_type || defaultType, settings));
      setModalGarbageAmount(Number(unit.garbage_amount ?? settings.defaultGarbageFee));
      setModalStatus(unit.status || 'VACANT');
    } else {
      setUnitModalTab(tab);
      setEditingUnit(null);
      setModalUnitNumber('');
      setModalPropertyId(resolvedPropId);
      const pickedFloor = defaultFloor || activeFloors[0] || 'Ground Floor';
      setModalFloorNumber(pickedFloor);
      setUserSelectedFloor(Boolean(defaultFloor));
      const availableTypes = Array.isArray(settings.customUnitTypes)
        ? settings.customUnitTypes
        : BUILTIN_UNIT_TYPES;
      const defaultType = availableTypes[0]?.key || 'ONE_BEDROOM';
      setModalUnitType(defaultType);
      setModalRentAmount(getDefaultRentForUnitType(defaultType, settings));
      setModalGarbageAmount(settings.defaultGarbageFee);
      setModalStatus('VACANT');

      // Initialize Batch defaults as well
      let suggestedPrefix = 'A';
      if (pickedFloor.toLowerCase().includes('ground')) suggestedPrefix = 'G';
      else if (pickedFloor.toLowerCase().includes('1st') || pickedFloor.includes('1')) suggestedPrefix = '1';
      else if (pickedFloor.toLowerCase().includes('2nd') || pickedFloor.includes('2')) suggestedPrefix = '2';
      else if (pickedFloor.toLowerCase().includes('3rd') || pickedFloor.includes('3')) suggestedPrefix = '3';
      else if (pickedFloor.toLowerCase().includes('4th') || pickedFloor.includes('4')) suggestedPrefix = '4';
      else if (pickedFloor.toLowerCase().includes('5th') || pickedFloor.includes('5')) suggestedPrefix = '5';
      else if (pickedFloor.toLowerCase().includes('basement')) suggestedPrefix = 'B';

      setBatchFloorNumber(pickedFloor);
      setBatchPrefix(suggestedPrefix);
      setBatchStartNumber(1);
      setBatchEndNumber(10);
      setBatchSuffix('');
      setBatchPadZero(false);
      setBatchUnitType(defaultType);
      setBatchRentAmount(getDefaultRentForUnitType(defaultType, settings));
      setBatchGarbageAmount(settings.defaultGarbageFee);
      setBatchStatus('VACANT');
      setBatchExcludedUnits({});
    }
    setUnitModalError(null);
    setIsUnitModalOpen(true);
  };

  const openBatchModal = (defaultFloor?: string) => {
    openUnitModal(undefined, defaultFloor, 'BATCH');
  };

  const handleBatchUnitTypeChange = (newType: string) => {
    setBatchUnitType(newType);
    const defaultRent = getDefaultRentForUnitType(newType, settings);
    setBatchRentAmount(defaultRent);
    setBatchGarbageAmount(settings.defaultGarbageFee);
  };

  const toggleBatchExclude = (unitNum: string) => {
    setBatchExcludedUnits((prev) => ({
      ...prev,
      [unitNum]: !prev[unitNum],
    }));
  };

  // Handle Unit Number Typing to Auto-infer Floor
  const handleUnitNumberChange = (val: string) => {
    setModalUnitNumber(val);
    if (!userSelectedFloor && !editingUnit && val.trim()) {
      const inferred = inferFloorFromUnitNumber(val, settings.buildingFloors);
      setModalFloorNumber(inferred);
    }
  };

  // Handle Unit Type selection change in Unit Modal to auto-fill default prices
  const handleModalUnitTypeChange = (newType: string) => {
    setModalUnitType(newType);
    const defaultRent = getDefaultRentForUnitType(newType, settings);
    setModalRentAmount(defaultRent);
    setModalGarbageAmount(settings.defaultGarbageFee);
  };

  // Save Unit (Create or Update in Supabase with Progressive Schema-Resilient Fallbacks)
  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalUnitNumber.trim()) {
      setUnitModalError('Unit number is required (e.g. A17, Ground Floor 1BD).');
      return;
    }
    let propId = modalPropertyId && modalPropertyId !== 'ALL' ? modalPropertyId : (properties[0]?.id || '');
    if (!propId) {
      try {
        const { createProperty, setStoredActivePropertyId } = await import('../../lib/propertyService');
        const defaultProp = await createProperty({
          name: 'Main Apartment Building',
          address: 'Nairobi, Kenya',
          propertyType: 'Residential Apartments',
        });
        if (defaultProp) {
          propId = defaultProp.id;
          await refreshData(true);
          setModalPropertyId(defaultProp.id);
          setStoredActivePropertyId(defaultProp.id);
        }
      } catch (err) {
        console.warn('Auto-creating property in handleSaveUnit failed:', err);
      }
    }

    if (!propId) {
      setUnitModalError('A valid property must be selected or created.');
      return;
    }

    const cleanUnitNum = modalUnitNumber.trim();

    // 1. Client-side Pre-Validation for Duplicate Unit Number in the same property
    const isDuplicate = units.some(
      (u: Unit) =>
        u.property_id === propId &&
        u.unit_number.toLowerCase() === cleanUnitNum.toLowerCase() &&
        u.id !== editingUnit?.id
    );

    if (isDuplicate) {
      setUnitModalError(
        `House Unit "${cleanUnitNum}" already exists in this property. Please specify a unique unit number (e.g. ${cleanUnitNum}-A or ${cleanUnitNum}1).`
      );
      return;
    }

    setSavingUnit(true);
    setUnitModalError(null);

    // Save floor selection locally and in cloud settings
    const cleanFloor = matchToConfiguredFloor(modalFloorNumber, activeFloors);
    saveUnitFloorLocally(cleanUnitNum, editingUnit?.id, cleanFloor);

    // Update settings.unitFloorMap so it syncs across all devices via Supabase Cloud
    const updatedFloorMap = {
      ...(settings.unitFloorMap || {}),
      [cleanUnitNum]: cleanFloor,
    };
    if (editingUnit?.id) {
      updatedFloorMap[editingUnit.id] = cleanFloor;
    }

    let updatedFloors = settings.buildingFloors;
    if (cleanFloor && !settings.buildingFloors.some((f) => f.toLowerCase() === cleanFloor.toLowerCase())) {
      updatedFloors = sortFloorsAscending([...settings.buildingFloors, cleanFloor]);
    }

    const updatedSettings = {
      ...settings,
      buildingFloors: updatedFloors,
      unitFloorMap: updatedFloorMap,
    };
    setSettings(updatedSettings);
    await saveAppSettings(updatedSettings);

    const baseData = {
      unit_number: cleanUnitNum,
      property_id: propId,
      unit_type: modalUnitType,
      floor_number: cleanFloor,
      rent_amount: Number(modalRentAmount) || 0,
      garbage_amount: Number(modalGarbageAmount) || 0,
      status: modalStatus,
    };

    try {
      if (editingUnit) {
        let { error } = await supabase.from('units').update(baseData).eq('id', editingUnit.id);
        if (error && (error.message.includes('garbage_amount') || error.message.includes('floor_number'))) {
          const fallbackData = { ...baseData };
          delete (fallbackData as any).garbage_amount;
          delete (fallbackData as any).floor_number;
          const retry = await supabase.from('units').update(fallbackData).eq('id', editingUnit.id);
          error = retry.error;
        }
        if (error) throw error;
      } else {
        let { error, data } = await supabase.from('units').insert([baseData]).select('id').maybeSingle();
        if (error && (error.message.includes('garbage_amount') || error.message.includes('floor_number'))) {
          const fallbackData = { ...baseData };
          delete (fallbackData as any).garbage_amount;
          delete (fallbackData as any).floor_number;
          const retry = await supabase.from('units').insert([fallbackData]).select('id').maybeSingle();
          error = retry.error;
          data = retry.data;
        }
        if (error) throw error;
        if (data?.id) {
          saveUnitFloorLocally(cleanUnitNum, data.id, cleanFloor);
        }
      }

      addToast(
        'success',
        editingUnit ? 'Unit Updated' : 'Unit Created',
        `Unit ${cleanUnitNum} was ${editingUnit ? 'updated' : 'created'} on ${cleanFloor}!`
      );
      const { setStoredActivePropertyId } = await import('../../lib/propertyService');
      setStoredActivePropertyId(propId);
      setIsUnitModalOpen(false);
      await refreshData(true);
    } catch (err: unknown) {
      const e = err as { message?: string; details?: string };
      const rawMsg = e.message || e.details || '';
      if (rawMsg.includes('units_property_id_unit_number_key') || rawMsg.includes('duplicate key')) {
        setUnitModalError(
          `House Unit "${cleanUnitNum}" already exists in this property. Please specify a unique unit number (e.g. ${cleanUnitNum}-A or ${cleanUnitNum}1).`
        );
      } else {
        setUnitModalError(rawMsg || 'Failed to save unit. Check database connection.');
      }
    } finally {
      setSavingUnit(false);
    }
  };

  // Save Batch Generated Units to Supabase (Option 1: Smart Number Range & Pattern Generator)
  const handleSaveBatchUnits = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Compute current candidate units
    const sNum = Math.max(0, parseInt(String(batchStartNumber || 0), 10) || 0);
    const eNum = Math.max(sNum, parseInt(String(batchEndNumber || sNum), 10) || sNum);
    const count = Math.min(100, Math.max(0, eNum - sNum + 1));

    let propId = modalPropertyId && modalPropertyId !== 'ALL' ? modalPropertyId : (properties[0]?.id || '');
    if (!propId) {
      try {
        const { createProperty, setStoredActivePropertyId } = await import('../../lib/propertyService');
        const defaultProp = await createProperty({
          name: 'Main Apartment Building',
          address: 'Nairobi, Kenya',
          propertyType: 'Residential Apartments',
        });
        if (defaultProp) {
          propId = defaultProp.id;
          await refreshData(true);
          setModalPropertyId(defaultProp.id);
          setStoredActivePropertyId(defaultProp.id);
        }
      } catch (err) {
        console.warn('Auto-creating property in handleSaveBatchUnits failed:', err);
      }
    }

    if (!propId) {
      setUnitModalError('A valid property must be selected or created.');
      return;
    }

    const unitsToCreate: string[] = [];
    for (let i = 0; i < count; i++) {
      const num = sNum + i;
      const numStr = batchPadZero ? String(num).padStart(2, '0') : String(num);
      const unitNum = `${batchPrefix.trim()}${numStr}${batchSuffix.trim()}`;
      const isDuplicate = units.some(
        (u: Unit) => u.property_id === propId && u.unit_number.toLowerCase() === unitNum.toLowerCase()
      );
      const isExcluded = Boolean(batchExcludedUnits[unitNum]);
      if (!isDuplicate && !isExcluded && unitNum.trim()) {
        unitsToCreate.push(unitNum);
      }
    }

    if (unitsToCreate.length === 0) {
      setUnitModalError('No valid new units to create. All candidate units either already exist or are excluded.');
      return;
    }

    setSavingBatch(true);
    setUnitModalError(null);

    const activeFloorsList = settings.buildingFloors.length > 0 ? settings.buildingFloors : DEFAULT_SETTINGS.buildingFloors;
    const cleanFloor = matchToConfiguredFloor(batchFloorNumber, activeFloorsList);

    // Save floor selections locally and in settings
    const updatedFloorMap = { ...(settings.unitFloorMap || {}) };
    unitsToCreate.forEach((unitNum) => {
      saveUnitFloorLocally(unitNum, undefined, cleanFloor);
      updatedFloorMap[unitNum] = cleanFloor;
    });

    let updatedFloors = settings.buildingFloors;
    if (cleanFloor && !settings.buildingFloors.some((f) => f.toLowerCase() === cleanFloor.toLowerCase())) {
      updatedFloors = sortFloorsAscending([...settings.buildingFloors, cleanFloor]);
    }

    const updatedSettings = {
      ...settings,
      buildingFloors: updatedFloors,
      unitFloorMap: updatedFloorMap,
    };
    setSettings(updatedSettings);
    await saveAppSettings(updatedSettings);

    const baseBatchData = unitsToCreate.map((unitNum) => ({
      unit_number: unitNum,
      property_id: propId,
      unit_type: batchUnitType,
      floor_number: cleanFloor,
      rent_amount: Number(batchRentAmount) || 0,
      garbage_amount: Number(batchGarbageAmount) || 0,
      status: batchStatus,
    }));

    try {
      let { error, data } = await supabase.from('units').insert(baseBatchData).select('id, unit_number');
      if (error && (error.message.includes('garbage_amount') || error.message.includes('floor_number'))) {
        const fallbackBatchData = baseBatchData.map((d) => {
          const copy = { ...d };
          delete (copy as any).garbage_amount;
          delete (copy as any).floor_number;
          return copy;
        });
        const retry = await supabase.from('units').insert(fallbackBatchData).select('id, unit_number');
        error = retry.error;
        data = retry.data;
      }
      if (error) throw error;

      if (data && Array.isArray(data)) {
        data.forEach((u) => {
          if (u.id && u.unit_number) {
            saveUnitFloorLocally(u.unit_number, u.id, cleanFloor);
          }
        });
      }

      addToast(
        'success',
        '⚡ Batch Units Created!',
        `Successfully generated ${unitsToCreate.length} house units on ${cleanFloor}!`
      );
      const { setStoredActivePropertyId } = await import('../../lib/propertyService');
      setStoredActivePropertyId(propId);
      setIsUnitModalOpen(false);
      await refreshData(true);
    } catch (err: unknown) {
      const e = err as { message?: string; details?: string };
      const rawMsg = e.message || e.details || '';
      if (rawMsg.includes('units_property_id_unit_number_key') || rawMsg.includes('duplicate key')) {
        setUnitModalError('One or more units in this batch already exist in this property.');
      } else {
        setUnitModalError(rawMsg || 'Failed to create batch units. Check database connection.');
      }
    } finally {
      setSavingBatch(false);
    }
  };

  // Delete Unit
  const handleDeleteUnit = async () => {
    if (!deleteUnitTarget) return;
    setDeletingUnit(true);
    try {
      const { error } = await supabase
        .from('units')
        .delete()
        .eq('id', deleteUnitTarget.id);

      if (error) throw error;
      addToast('info', 'Unit Removed', `Unit ${deleteUnitTarget.unit_number} was removed.`);
      setDeleteUnitTarget(null);
      await refreshData(true);
    } catch (err: unknown) {
      const e = err as { message?: string };
      addToast('error', 'Delete Failed', e.message || 'Could not delete unit.');
    } finally {
      setDeletingUnit(false);
    }
  };

  // Filtered Units
  const activePropertyId = selectedPropertyId;

  // Property Units (filtered by active selected property)
  const propertyUnits = units.filter((u: Unit) => {
    return (
      !activePropertyId ||
      activePropertyId === 'ALL' ||
      !u.property_id ||
      u.property_id === activePropertyId ||
      properties.length <= 1
    );
  });

  const filteredUnits = propertyUnits.filter((u: Unit) => {
    const matchesSearch =
      u.unit_number.toLowerCase().includes(unitSearch.toLowerCase()) ||
      (u.unit_type && u.unit_type.toLowerCase().includes(unitSearch.toLowerCase())) ||
      (u.floor_number && u.floor_number.toLowerCase().includes(unitSearch.toLowerCase()));

    const matchesStatus =
      unitStatusFilter === 'ALL' || u.status === unitStatusFilter;

    return matchesSearch && matchesStatus;
  });

  // Group Units by Custom Building Floors
  const activeFloors = settings.buildingFloors.length > 0 ? settings.buildingFloors : DEFAULT_SETTINGS.buildingFloors;
  const unitsByFloor: Record<string, Unit[]> = {};
  const allUnitsByFloor: Record<string, Unit[]> = {};

  // Pre-initialize standard configured floors
  activeFloors.forEach((fl) => {
    unitsByFloor[fl] = [];
    allUnitsByFloor[fl] = [];
  });

  propertyUnits.forEach((u: Unit) => {
    const rawFl = resolveUnitFloor(u, activeFloors, settings.unitFloorMap);
    const fl = matchToConfiguredFloor(rawFl, activeFloors);
    if (!fl) {
      if (!allUnitsByFloor['Other Floors']) allUnitsByFloor['Other Floors'] = [];
      allUnitsByFloor['Other Floors'].push(u);
    } else {
      const match = Object.keys(allUnitsByFloor).find(
        (af) => af.toLowerCase() === fl.toLowerCase() || matchToConfiguredFloor(af, activeFloors).toLowerCase() === fl.toLowerCase()
      );
      if (match) {
        allUnitsByFloor[match].push(u);
      } else {
        allUnitsByFloor[fl] = [u];
      }
    }
  });

  filteredUnits.forEach((u: Unit) => {
    const rawFl = resolveUnitFloor(u, activeFloors, settings.unitFloorMap);
    const fl = matchToConfiguredFloor(rawFl, activeFloors);
    if (!fl) {
      if (!unitsByFloor['Other Floors']) unitsByFloor['Other Floors'] = [];
      unitsByFloor['Other Floors'].push(u);
    } else {
      const match = Object.keys(unitsByFloor).find(
        (af) => af.toLowerCase() === fl.toLowerCase() || matchToConfiguredFloor(af, activeFloors).toLowerCase() === fl.toLowerCase()
      );
      if (match) {
        unitsByFloor[match].push(u);
      } else {
        unitsByFloor[fl] = [u];
      }
    }
  });

  // Sort units inside each building floor in natural numeric order (e.g. G1, G2, G10, G11)
  Object.keys(unitsByFloor).forEach((fl) => {
    unitsByFloor[fl].sort((a, b) =>
      a.unit_number.localeCompare(b.unit_number, undefined, { numeric: true, sensitivity: 'base' })
    );
  });

  // Sort active displayed floors in ascending order (Basement -> Ground -> 1st -> 2nd ...)
  const activeKeys = Object.keys(unitsByFloor).filter((f) => f !== 'Other Floors');
  const DISPLAY_FLOORS = sortFloorsAscending(activeKeys);
  if (unitsByFloor['Other Floors'] && unitsByFloor['Other Floors'].length > 0) {
    DISPLAY_FLOORS.push('Other Floors');
  }

  // Sorted list for flat Grid View (ordered by floor level then unit number)
  const sortedFilteredUnits = [...filteredUnits].sort((a, b) => {
    const floorA = resolveUnitFloor(a, activeFloors, settings.unitFloorMap);
    const floorB = resolveUnitFloor(b, activeFloors, settings.unitFloorMap);
    const floorDiff = getFloorAscendingWeight(floorA) - getFloorAscendingWeight(floorB);
    if (floorDiff !== 0) return floorDiff;
    return a.unit_number.localeCompare(b.unit_number, undefined, { numeric: true, sensitivity: 'base' });
  });

  // Active utilities configured for this property/building
  const activeUtilities = useMemo(() => getEffectiveUtilities(settings), [settings]);

  // Dynamic totals across the filtered units
  const unitsInventoryTotals = useMemo(() => {
    let totalBaseRent = 0;
    let totalFixedUtilities = 0;
    let vacantCount = 0;
    let occupiedCount = 0;
    let maintenanceCount = 0;
    const utilTotals: Record<string, number> = {};

    activeUtilities.forEach((u) => {
      utilTotals[u.id] = 0;
    });

    sortedFilteredUnits.forEach((u) => {
      const rent = Number(u.rent_amount) || 0;
      totalBaseRent += rent;

      if (u.status === 'VACANT') vacantCount++;
      else if (u.status === 'OCCUPIED') occupiedCount++;
      else if (u.status === 'MAINTENANCE') maintenanceCount++;

      activeUtilities.forEach((util) => {
        if (util.id === 'util_garbage' || util.name.toLowerCase().includes('garbage')) {
          const gAmt = Number(u.garbage_amount ?? settings.defaultGarbageFee) || 0;
          utilTotals[util.id] = (utilTotals[util.id] || 0) + gAmt;
          totalFixedUtilities += gAmt;
        } else if (util.type === 'fixed') {
          utilTotals[util.id] = (utilTotals[util.id] || 0) + util.rate;
          totalFixedUtilities += util.rate;
        }
      });
    });

    const totalPotentialYield = totalBaseRent + totalFixedUtilities;

    return {
      totalBaseRent,
      totalFixedUtilities,
      totalPotentialYield,
      vacantCount,
      occupiedCount,
      maintenanceCount,
      utilTotals,
    };
  }, [sortedFilteredUnits, activeUtilities, settings.defaultGarbageFee]);

  // Unit total monthly potential (base rent + all fixed utilities)
  const getUnitFixedPotential = useCallback(
    (u: Unit) => {
      const rent = Number(u.rent_amount) || 0;
      let fixedUtils = 0;
      activeUtilities.forEach((util) => {
        if (util.id === 'util_garbage' || util.name.toLowerCase().includes('garbage')) {
          fixedUtils += Number(u.garbage_amount ?? settings.defaultGarbageFee) || 0;
        } else if (util.type === 'fixed') {
          fixedUtils += util.rate;
        }
      });
      return rent + fixedUtils;
    },
    [activeUtilities, settings.defaultGarbageFee]
  );

  // Reusable Export & Share Configuration for Units Inventory
  const unitsExportOptions = useMemo<ExportReportOptions<Unit>>(() => {
    const customUtilCols = activeUtilities
      .filter((u) => u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
      .map((u) => ({
        header: `${u.name} (KES)`,
        accessor: (un: Unit) => {
          if (u.type === 'metered') return `${formatCurrency(u.rate)}/u`;
          return formatCurrency(u.rate);
        },
        align: 'right' as const,
      }));

    return {
      title: `Units Inventory Register`,
      subtitle: `Apartment Inventory & Monthly Potential Schedule`,
      filename: `Units_Inventory_${contextActivePropId || 'All'}`,
      propertyName: activePropertyName || 'Apatma Heights',
      dateRange: new Date().toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }),
      summaryCards: [
        { label: 'Units Count', value: sortedFilteredUnits.length, highlight: true },
        { label: 'Base Rent Roll', value: formatCurrency(unitsInventoryTotals.totalBaseRent) },
        { label: 'Fixed Utilities', value: formatCurrency(unitsInventoryTotals.totalFixedUtilities) },
        { label: 'Total Potential Yield', value: formatCurrency(unitsInventoryTotals.totalPotentialYield) },
      ],
      columns: [
        { header: 'Unit Number', accessor: (u) => `Unit ${u.unit_number}`, align: 'left', width: '80px' },
        {
          header: 'Floor Level',
          accessor: (u) => resolveUnitFloor(u, activeFloors, settings.unitFloorMap),
          align: 'left',
          width: '90px',
        },
        { header: 'Status', accessor: (u) => u.status, align: 'center', width: '80px' },
        { header: 'Unit Type', accessor: (u) => formatUnitTypeFull(u.unit_type), align: 'left', width: '100px' },
        {
          header: 'Base Rent (KES)',
          accessor: (u) => formatCurrency(Number(u.rent_amount)),
          align: 'right',
          width: '95px',
        },
        {
          header: 'Garbage (KES)',
          accessor: (u) => formatCurrency(Number(u.garbage_amount ?? settings.defaultGarbageFee)),
          align: 'right',
          width: '90px',
        },
        ...customUtilCols,
        {
          header: 'Total Potential Yield',
          accessor: (u) => formatCurrency(getUnitFixedPotential(u)),
          align: 'right',
          width: '105px',
        },
      ],
      data: sortedFilteredUnits,
      orientation: 'landscape',
    };
  }, [
    sortedFilteredUnits,
    activeUtilities,
    activeFloors,
    settings,
    contextActivePropId,
    activePropertyName,
    unitsInventoryTotals,
    getUnitFixedPotential,
  ]);

  // Aesthetic, clean Unit Card renderer matching Material Tailwind floating card / sidebar aesthetic
  const renderUnitCard = (u: Unit, floorContext?: string) => {
    const isVacant = u.status === 'VACANT';
    const isOccupied = u.status === 'OCCUPIED';
    const tenantName = unitTenantMap.get(u.id);
    const floorName = floorContext || u.floor_number || inferFloorFromUnitNumber(u.unit_number, activeFloors);

    return (
      <div
        key={u.id}
        className="group p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md shadow-slate-200/30 dark:shadow-none hover:shadow-lg hover:border-slate-400/60 dark:hover:border-slate-700 transition-all duration-200 flex flex-col justify-between relative overflow-hidden"
      >
        {/* Top Header: Unit Squircle Icon, Title & Status Pill */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-slate-900 to-slate-800 dark:from-slate-800 dark:to-slate-700 flex items-center justify-center text-white shadow-md shadow-slate-900/20 shrink-0 group-hover:scale-105 transition-transform">
              <Home className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4
                className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight truncate leading-tight"
                title={`Unit ${u.unit_number}`}
              >
                Unit {u.unit_number}
              </h4>
              <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate mt-0.5">
                {formatUnitType(u.unit_type)}{!floorContext && floorName ? ` • ${floorName}` : ''}
              </p>
            </div>
          </div>

          {/* Status Pill (Sidebar matching) */}
          <span
            className={`text-[9.5px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 flex items-center gap-1.5 shadow-2xs ${
              isVacant
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80'
                : isOccupied
                ? 'bg-gradient-to-tr from-slate-900 to-slate-800 dark:from-slate-800 dark:to-slate-700 text-white shadow-slate-900/10'
                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isVacant ? 'bg-slate-400' : isOccupied ? 'bg-emerald-400' : 'bg-amber-500'
              }`}
            />
            <span>{u.status}</span>
          </span>
        </div>

        {/* Clean Rent Display (Pure rent without secondary yield text) */}
        <div className="my-3 py-2 px-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 flex items-baseline justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Rent
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight">
              {formatCurrency(Number(u.rent_amount))}
            </span>
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">
              / mo
            </span>
          </div>
        </div>

        {/* Resident / Occupancy Row */}
        <div className="flex items-center gap-2 mb-3 min-w-0 px-0.5">
          <div className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
            <User className={`w-3 h-3 ${isOccupied ? 'text-slate-700 dark:text-slate-300' : 'text-slate-400'}`} />
          </div>
          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
            {tenantName || (isVacant ? 'Vacant · Available' : 'Maintenance')}
          </span>
        </div>

        {/* Card Footer: Action Buttons */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-end gap-1.5 mt-auto">
          <EditActionButton
            size="sm"
            onClick={() => openUnitModal(u)}
            title="Edit Unit"
          />
          <DeleteActionButton
            size="sm"
            onClick={() => setDeleteUnitTarget(u)}
            title="Delete Unit"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-50/60 dark:bg-[#070b14]">
      {/* Top Header */}
      <Navbar
        pageTitle="Units"
        pageIcon={Home}
      >

        {/* Refresh Button */}
        <AppButton
          onClick={handleManualRefresh}
          disabled={refreshing}
          icon={<RefreshCw className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 ${refreshing ? 'animate-spin' : ''}`} />}
          title="Refresh Settings and Units from Database"
        >
          <span className="hidden sm:inline">Refresh</span>
        </AppButton>

        {/* Save Settings Button */}
        <DynamicButton
          onClick={async () => {
            await flushAutoSave();
            addToast('success', 'Settings Saved', 'All preferred rent, utility & building floor settings saved directly to database.');
          }}
          variant="outline"
          size="sm"
          loading={saveStatus === 'saving'}
          icon={<Save className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />}
          title="Save All Preferred Settings Now"
        >
          {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : 'Save'}
        </DynamicButton>
      </Navbar>

      {/* Main Body */}
      <main className="flex-1 w-full px-3 sm:px-6 lg:px-8 xl:px-10 py-4 sm:py-6 space-y-6 sm:space-y-8 max-w-[1800px] mx-auto">
        {/* SECTION 1, 2, 3: PROPERTY RATES & SETUP PANEL */}
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 shadow-xs transition-all">
          {/* Top Panel Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <span>Property Rates & Setup</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Standard rent by unit type, utility rates, building floors, and move-in deposits
                </p>
              </div>
            </div>

            <Link
              href="/settings?tab=payments"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:text-sky-600 dark:hover:text-sky-400 transition-colors shadow-2xs self-start sm:self-auto shrink-0"
              title="Configure M-Pesa & Bank Payment Accounts in Settings"
            >
              <CreditCard className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Payment Details</span>
              <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
            </Link>
          </div>

          {/* 3-Column Bento Grid with clear vertical dividing lines */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] pt-4 items-stretch gap-y-6">
            {/* COLUMN 1: DEFAULT RENT BY UNIT TYPE */}
            <div className="space-y-3 lg:pr-6 flex flex-col">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Standard Rent
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 font-medium">
                  By Unit Type
                </span>
              </div>

              {/* Add Custom Unit Type Inline Bar */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Unit Type (e.g. Duplex, Studio)"
                  value={newTypeNameInput}
                  onChange={(e) => setNewTypeNameInput(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 transition-all shadow-2xs"
                />
                <div className="relative w-24 shrink-0">
                  <span className="text-[10px] font-bold text-slate-400 absolute left-2 top-2 select-none pointer-events-none">KSh</span>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    placeholder="Rent"
                    value={newTypeRentInput === '' ? '' : newTypeRentInput}
                    onChange={(e) => setNewTypeRentInput(parseCleanNumberInput(e.target.value))}
                    className="w-full pl-8 pr-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 transition-all shadow-2xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomUnitType}
                  className="flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-xs font-semibold shadow-2xs transition-all cursor-pointer shrink-0"
                  title="Add Unit Type"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Add</span>
                </button>
              </div>

              {/* Unit Types List / Grid */}
              <div className="space-y-2 max-h-[180px] overflow-y-auto pr-0.5 custom-scrollbar">
                {(() => {
                  if (!mounted) {
                    return (
                      <div className="py-3 px-3 rounded-xl bg-slate-50/40 dark:bg-slate-800/20 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                        Loading unit types...
                      </div>
                    );
                  }

                  const displayTypes = Array.isArray(settings.customUnitTypes)
                    ? settings.customUnitTypes
                    : BUILTIN_UNIT_TYPES;

                  if (displayTypes.length === 0) {
                    return (
                      <div className="py-3 px-3 rounded-xl bg-slate-50/40 dark:bg-slate-800/20 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                        No unit types configured. Add one above.
                      </div>
                    );
                  }

                  return displayTypes.map((ut) => {
                    const rentVal = settings.rentByUnitType[ut.key] ?? 0;
                    return (
                      <div
                        key={ut.key}
                        className="group flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-all"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20">
                            <Building2 className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate" title={ut.label}>
                            {ut.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="relative w-24">
                            <span className="text-[10px] font-bold text-slate-400 absolute left-2 top-1.5 select-none pointer-events-none">KSh</span>
                            <input
                              type="number"
                              min="0"
                              placeholder="0"
                              value={rentVal === 0 ? '' : rentVal}
                              onChange={(e) => updateRentPrice(ut.key, e.target.value)}
                              onBlur={flushAutoSave}
                              className="w-full pl-8 pr-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-xs font-bold text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 text-right shadow-2xs transition-all"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomUnitType(ut.key)}
                            className="p-1 rounded-md text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer ml-1"
                            title={`Remove ${ut.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {/* VERTICAL DIVIDER 1 (Between Rent & Utilities) */}
            <div className="hidden lg:block w-px bg-slate-200/80 dark:bg-slate-800 self-stretch shrink-0" />
            <div className="block lg:hidden h-px w-full bg-slate-200/80 dark:bg-slate-800" />

            {/* COLUMN 2: UTILITIES & CHARGES */}
            <div className="space-y-3 lg:px-6 flex flex-col">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Utilities & Charges
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 font-medium">
                  {getEffectiveUtilities(settings).length} Utilities
                </span>
              </div>

              {/* Add Custom Utility Inline Bar */}
              <form onSubmit={handleAddCustomUtility} className="flex items-center gap-1.5 w-full">
                <input
                  type="text"
                  placeholder="Utility (e.g. Security, Wi-Fi)"
                  value={newUtilityNameInput}
                  onChange={(e) => setNewUtilityNameInput(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 transition-all shadow-2xs"
                />
                <select
                  value={newUtilityTypeInput}
                  onChange={(e) => setNewUtilityTypeInput(e.target.value as UtilityType)}
                  className="px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-[11px] font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-sky-500 shrink-0 cursor-pointer shadow-2xs"
                  title="Billing Basis"
                >
                  <option value="fixed">Flat/mo</option>
                  <option value="metered">Per unit</option>
                </select>
                <div className="relative w-24 shrink-0">
                  <span className="text-[10px] font-bold text-slate-400 absolute left-2 top-2 select-none pointer-events-none">KSh</span>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    placeholder="Rate"
                    value={newUtilityRateInput === '' ? '' : newUtilityRateInput}
                    onChange={(e) => setNewUtilityRateInput(parseCleanNumberInput(e.target.value))}
                    className="w-full pl-8 pr-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 transition-all shadow-2xs"
                  />
                </div>
                <button
                  type="submit"
                  className="flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-xs font-semibold shadow-2xs transition-all cursor-pointer shrink-0"
                  title="Add Utility"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Add</span>
                </button>
              </form>

              {/* Utilities List */}
              <div className="space-y-2 max-h-[180px] overflow-y-auto pr-0.5 custom-scrollbar">
                {(() => {
                  if (!mounted) {
                    return (
                      <div className="py-3 px-3 rounded-xl bg-slate-50/40 dark:bg-slate-800/20 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                        Loading utilities...
                      </div>
                    );
                  }

                  const utils = getEffectiveUtilities(settings);
                  if (utils.length === 0) {
                    return (
                      <div className="py-3 px-3 rounded-xl bg-slate-50/40 dark:bg-slate-800/20 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                        No utilities configured. Add one above.
                      </div>
                    );
                  }

                  return utils.map((util) => (
                    <div
                      key={util.id}
                      className="group flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-all"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                            util.type === 'metered'
                              ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20'
                              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          }`}
                        >
                          {getUtilityIcon(util.name, util.type)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate" title={util.name}>
                            {util.name}
                          </div>
                          <div className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
                            {util.type === 'metered' ? 'Metered / unit' : 'Flat monthly'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="relative w-24">
                          <span className="text-[10px] font-bold text-slate-400 absolute left-2 top-1.5 select-none pointer-events-none">KSh</span>
                          <input
                            type="number"
                            min="0"
                            placeholder="0"
                            value={util.rate === 0 ? '' : util.rate}
                            onChange={(e) => updateUtilityRate(util.id, e.target.value)}
                            onBlur={flushAutoSave}
                            className="w-full pl-8 pr-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-xs font-bold text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 text-right shadow-2xs transition-all"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomUtility(util.id)}
                          className="p-1 rounded-md text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer ml-1"
                          title={`Remove ${util.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>

            {/* VERTICAL DIVIDER 2 (Between Utilities & Floors) */}
            <div className="hidden lg:block w-px bg-slate-200/80 dark:bg-slate-800 self-stretch shrink-0" />
            <div className="block lg:hidden h-px w-full bg-slate-200/80 dark:bg-slate-800" />

            {/* COLUMN 3: BUILDING FLOORS */}
            <div className="space-y-3 lg:pl-6 flex flex-col">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Building Floors
                  </span>
                </div>
                <span
                  suppressHydrationWarning
                  className="text-[11px] text-slate-400 font-medium"
                >
                  {mounted ? settings.buildingFloors.length : 0} Floors
                </span>
              </div>

              {/* Add Floor Quick Form */}
              <form onSubmit={handleAddCustomFloor} className="flex items-center gap-1.5 w-full">
                <input
                  type="text"
                  value={newFloorInput}
                  onChange={(e) => setNewFloorInput(e.target.value)}
                  placeholder="Floor name (e.g. 5th Floor, Annex)..."
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500 transition-all shadow-2xs"
                />
                <button
                  type="submit"
                  className="flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-xs font-semibold shadow-2xs transition-all cursor-pointer shrink-0"
                  title="Add Floor"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>

              {/* Active Floors List */}
              <div className="flex flex-wrap gap-2 max-h-[180px] overflow-y-auto pr-0.5 custom-scrollbar">
                {!mounted ? (
                  <div className="w-full py-3 px-3 text-center rounded-xl bg-slate-50/40 dark:bg-slate-800/20 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">
                    Loading building floors...
                  </div>
                ) : settings.buildingFloors.length === 0 ? (
                  <div className="w-full py-3 px-3 text-center rounded-xl bg-slate-50/40 dark:bg-slate-800/20 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">
                    No building floors added yet. Add floors above to organize units.
                  </div>
                ) : (
                  sortFloorsAscending(settings.buildingFloors).map((fl) => (
                    <div
                      key={fl}
                      className="group inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-all"
                    >
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20">
                        <Layers className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {fl}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomFloor(fl)}
                        className="p-1 rounded-md text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer ml-1"
                        title={`Remove ${fl}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* HORIZONTAL DIVIDER TO ROW 2 */}
          <div className="h-px w-full bg-slate-200/80 dark:bg-slate-800 my-4" />

          {/* ROW 2: MOVE-IN SECURITY DEPOSITS */}
          <div className="space-y-3.5">
            {/* Move-In Security Deposits Header */}
            <div className="flex items-center gap-2.5 pb-1">
              <div className="w-8 h-8 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Move-In Security Deposits
              </h3>
            </div>

            {/* Inline Add New Security Deposit Form */}
            <form onSubmit={handleAddSecurityDeposit} className="flex items-center gap-2 w-full max-w-md">
              <input
                type="text"
                placeholder="Deposit Name (e.g. Water Deposit, Key Guarantee)"
                value={newDepositNameInput}
                onChange={(e) => setNewDepositNameInput(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500 shadow-2xs"
              />
              <button
                type="submit"
                className="flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-xs font-bold shadow-2xs transition-all cursor-pointer shrink-0"
                title="Add Deposit Rule"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Deposit</span>
              </button>
            </form>

            {/* Active Security Deposits List */}
            <div className="flex flex-wrap gap-2.5 pt-1" suppressHydrationWarning>
              {(() => {
                const deps = getEffectiveSecurityDeposits(settings);
                return deps.map((dep) => {
                  const isRent = isRentDepositRule(dep);
                  const lower = dep.name.toLowerCase();
                  const isWater = lower.includes('water');
                  const isPower = lower.includes('elect') || lower.includes('power');
                  const isGarbage = lower.includes('garb') || lower.includes('waste');
                  const isKey = lower.includes('key') || lower.includes('remote') || lower.includes('gate') || lower.includes('access');

                  const IconComponent = isWater
                    ? Droplets
                    : isPower
                    ? Zap
                    : isGarbage
                    ? Trash2
                    : isKey
                    ? KeyRound
                    : Shield;

                  const themeClass = isRent
                    ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                    : isWater
                    ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20'
                    : isPower
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                    : isGarbage
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                    : isKey
                    ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20'
                    : 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20';

                  return (
                    <div
                      key={dep.id}
                      className="group flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-all"
                    >
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${themeClass}`}>
                        <IconComponent className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {dep.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSecurityDeposit(dep.id)}
                        className="p-1 rounded-md text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer ml-1"
                        title={`Remove ${dep.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Move-In Schedule */}
            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Move-In Schedule
              </h4>

              <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 shadow-xs" suppressHydrationWarning>
                {(() => {
                  const securityDeps = getEffectiveSecurityDeposits(settings);
                  const hasRentDeposit = securityDeps.some((d) => isRentDepositRule(d));
                  const otherDeposits = securityDeps.filter((d) => !isRentDepositRule(d));
                  const displayTypes = Array.isArray(settings.customUnitTypes) && settings.customUnitTypes.length > 0
                    ? settings.customUnitTypes
                    : BUILTIN_UNIT_TYPES;

                  return (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                          <th className="py-3.5 px-4 font-semibold">Unit Type</th>
                          <th className="py-3.5 px-4 text-right font-semibold">Monthly Rent</th>
                          {hasRentDeposit && (
                            <th className="py-3.5 px-4 text-right font-semibold">Rent Deposit</th>
                          )}
                          {otherDeposits.map((dep) => (
                            <th key={dep.id} className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">
                              {dep.name}
                            </th>
                          ))}
                          <th className="py-3.5 px-4 text-right font-semibold text-slate-700 dark:text-slate-300">Security Deposit</th>
                          <th className="py-3.5 px-4 text-right font-semibold text-sky-600 dark:text-sky-400">Total Move-In</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                        {displayTypes.map((ut) => {
                          const sched = calculateMoveInDepositsForUnitType(settings, ut.key);
                          return (
                            <tr key={ut.key} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                              <td className="py-4 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 shadow-2xs">
                                    <Shield className="w-5 h-5 text-slate-500 dark:text-slate-400" />
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="font-semibold text-slate-900 dark:text-white text-sm">
                                      {ut.label}
                                    </span>
                                    <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">
                                      Standard Move-In Rate
                                    </span>
                                  </div>
                                </div>
                              </td>
                              <td className="py-4 px-4 text-right font-semibold text-slate-900 dark:text-white text-sm tabular-nums whitespace-nowrap">
                                KES {sched.monthlyRent.toLocaleString()}
                              </td>
                              {hasRentDeposit && (
                                <td className="py-4 px-4 text-right whitespace-nowrap">
                                  <div className="relative w-28 ml-auto">
                                    <span className="text-[10px] font-bold text-slate-400 absolute left-2.5 top-2 select-none pointer-events-none">
                                      KSh
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      step="500"
                                      placeholder="0"
                                      value={sched.rentDepositAmount === 0 ? '' : sched.rentDepositAmount}
                                      onChange={(e) => handleUpdateUnitTypeRentDepositAmount(ut.key, e.target.value, sched.monthlyRent)}
                                      className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-white dark:hover:bg-slate-900 focus:bg-white dark:focus:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-sky-500 text-right shadow-2xs tabular-nums transition-all"
                                      title={`Set Rent Deposit for ${ut.label}`}
                                    />
                                  </div>
                                </td>
                              )}
                              {otherDeposits.map((dep) => {
                                const itemAmt = sched.breakdown.find((b) => b.id === dep.id)?.amount ?? (Number(dep.value) || 0);
                                return (
                                  <td key={dep.id} className="py-4 px-4 text-right whitespace-nowrap">
                                    <div className="relative w-28 ml-auto">
                                      <span className="text-[10px] font-bold text-slate-400 absolute left-2.5 top-2 select-none pointer-events-none">
                                        KSh
                                      </span>
                                      <input
                                        type="number"
                                        min="0"
                                        step="100"
                                        placeholder="0"
                                        value={itemAmt === 0 ? '' : itemAmt}
                                        onChange={(e) => handleUpdateUnitTypeCustomDeposit(ut.key, dep.id, e.target.value)}
                                        className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-white dark:hover:bg-slate-900 focus:bg-white dark:focus:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-sky-500 text-right shadow-2xs tabular-nums transition-all"
                                        title={`Set ${dep.name} for ${ut.label}`}
                                      />
                                    </div>
                                  </td>
                                );
                              })}
                              <td className="py-4 px-4 text-right font-semibold text-slate-900 dark:text-white text-sm tabular-nums whitespace-nowrap">
                                KES {sched.totalDeposit.toLocaleString()}
                              </td>
                              <td className="py-4 px-4 text-right font-bold text-sky-600 dark:text-sky-400 text-sm tabular-nums whitespace-nowrap">
                                KES {sched.totalMoveInPackage.toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: HOUSE UNITS INVENTORY */}
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5 sm:space-y-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center shadow-sm shrink-0">
                <Home className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                  <span>HOUSE UNITS</span>
                  <span
                    suppressHydrationWarning
                    className="text-xs text-slate-400 font-medium normal-case tracking-normal"
                  >
                    ({mounted ? propertyUnits.length : 0} Units Total)
                  </span>
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  Manage building apartment units organized by floor level
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
              {/* View Mode Switcher: Table & Floors (Export Attached Design) */}
              <div className="flex items-center p-1 rounded-xl bg-white dark:bg-slate-900/90 border-[1.5px] border-[#586c87] dark:border-slate-500 shadow-2xs gap-1">
                <button
                  onClick={() => setViewMode('TABLE')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 ${
                    viewMode === 'TABLE'
                      ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                      : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                  title="Dynamic Table Inventory with Utilities & Totals"
                >
                  <Table className="w-3.5 h-3.5" />
                  <span>Table</span>
                </button>
                <button
                  onClick={() => setViewMode('FLOOR_ROWS')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 ${
                    viewMode === 'FLOOR_ROWS'
                      ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                      : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                  title="Floor-by-Floor Architecture View"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Floors</span>
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <ExportShareMenu
                  options={unitsExportOptions}
                  label="EXPORT"
                  variant="outline"
                  size="sm"
                />
                <AppButton
                  variant="dark"
                  onClick={() => openUnitModal(undefined, undefined, 'SINGLE')}
                  icon={<Plus className="w-4 h-4 text-white" />}
                >
                  Single Unit
                </AppButton>
                <AppButton
                  onClick={() => openBatchModal()}
                  icon={<Zap className="w-4 h-4 text-[#586c87] dark:text-slate-300" />}
                  title="Batch generate multiple units at once"
                >
                  Batch Generate
                </AppButton>
              </div>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              {/* Search Input */}
              <SearchInput
                value={unitSearch}
                onChange={(e) => setUnitSearch(e.target.value)}
                wrapperClassName="w-full sm:w-72"
              />
            </div>

            {/* Condensed Status Filter on the Right */}
            <div className="relative shrink-0 flex justify-end" ref={unitStatusFilterRef}>
              <button
                type="button"
                onClick={() => setIsUnitStatusFilterOpen((prev) => !prev)}
                className="px-3.5 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs transition-all cursor-pointer active:scale-95"
                title="Filter Units by Status"
                aria-expanded={isUnitStatusFilterOpen}
              >
                <Filter className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
                <span>
                  Status: {
                    unitStatusFilter === 'ALL'
                      ? 'All Units'
                      : unitStatusFilter === 'VACANT'
                      ? 'Vacant'
                      : unitStatusFilter === 'OCCUPIED'
                      ? 'Occupied'
                      : 'Maintenance'
                  }
                </span>
                {unitStatusFilter !== 'ALL' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 transition-transform duration-200 ${
                    isUnitStatusFilterOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isUnitStatusFilterOpen && (
                <div className="absolute top-full right-0 mt-2 w-52 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Filter by Status
                  </div>
                  <div className="space-y-0.5">
                    {[
                      { id: 'ALL', label: 'All Units' },
                      { id: 'VACANT', label: 'Vacant' },
                      { id: 'OCCUPIED', label: 'Occupied' },
                      { id: 'MAINTENANCE', label: 'Maintenance' },
                    ].map((st) => {
                      const isSelected = unitStatusFilter === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setUnitStatusFilter(st.id);
                            setIsUnitStatusFilterOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <span>{st.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>


          {/* VIEW MODE 1: DYNAMIC TABLE INVENTORY WITH CUSTOM UTILITIES */}
          {viewMode === 'TABLE' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="overflow-x-auto max-h-[calc(100vh-180px)] min-h-[380px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-100 dark:border-slate-800">
                    <tr className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Unit</th>
                      <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Floor</th>
                      <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status</th>
                      <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Type</th>
                      <th className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">Base Rent</th>
                      {activeUtilities.map((util) => (
                        <th
                          key={util.id}
                          className="py-3.5 px-4 text-right font-semibold whitespace-nowrap"
                          title={`${util.name} (${util.type === 'fixed' ? `KSh ${util.rate.toLocaleString()} Fixed` : 'Metered Rate'})`}
                        >
                          {util.name}
                        </th>
                      ))}
                      <th className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">Monthly Potential</th>
                      <th className="py-3.5 px-4 text-center font-semibold whitespace-nowrap min-w-[120px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                    {sortedFilteredUnits.map((u) => {
                      const isVacant = u.status === 'VACANT';
                      const isOccupied = u.status === 'OCCUPIED';
                      const floorName = resolveUnitFloor(u, activeFloors, settings.unitFloorMap);
                      const unitFixedPotential = getUnitFixedPotential(u);
                      const activeTenant = unitTenantMap.get(u.id);

                      return (
                        <tr
                          key={u.id}
                          className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                        >
                          {/* Unit Column with Avatar & Stacked Subtitle matching design */}
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                                isOccupied
                                  ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border border-sky-100/60 dark:border-sky-900/40'
                                  : isVacant
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-100/60 dark:border-emerald-900/40'
                                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-100/60 dark:border-amber-900/40'
                              }`}>
                                <Home className="w-5 h-5" />
                              </div>
                              <div className="flex flex-col">
                                <span className="font-semibold text-slate-900 dark:text-white text-sm">
                                  Unit {u.unit_number}
                                </span>
                                <span className={`text-xs font-medium ${
                                  isOccupied
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}>
                                  {isOccupied ? (activeTenant || 'Occupied') : isVacant ? 'Vacant' : 'Maintenance'}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Floor */}
                          <td className="py-4 px-4 text-slate-600 dark:text-slate-400 text-xs font-medium whitespace-nowrap">
                            {floorName}
                          </td>

                          {/* Status - Clean dot indicator without pills/badges */}
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${
                                isVacant ? 'bg-emerald-500' : isOccupied ? 'bg-sky-500' : 'bg-amber-500'
                              }`} />
                              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                {isVacant ? 'Vacant' : isOccupied ? 'Occupied' : 'Maintenance'}
                              </span>
                            </div>
                          </td>

                          {/* Type */}
                          <td className="py-4 px-4 text-slate-600 dark:text-slate-400 text-xs font-medium whitespace-nowrap">
                            {formatUnitType(u.unit_type)}
                          </td>

                          {/* Base Rent */}
                          <td className="py-4 px-4 text-right font-semibold text-slate-900 dark:text-white text-sm tabular-nums whitespace-nowrap">
                            {formatCurrency(Number(u.rent_amount))}
                          </td>

                          {/* Active Utilities */}
                          {activeUtilities.map((util) => {
                            if (util.id === 'util_garbage' || util.name.toLowerCase().includes('garbage')) {
                              const gAmt = Number(u.garbage_amount ?? settings.defaultGarbageFee);
                              return (
                                <td
                                  key={util.id}
                                  className="py-4 px-4 text-right font-medium text-slate-700 dark:text-slate-300 text-xs tabular-nums whitespace-nowrap"
                                >
                                  {formatCurrency(gAmt)}
                                </td>
                              );
                            }
                            if (util.type === 'metered') {
                              return (
                                <td
                                  key={util.id}
                                  className="py-4 px-4 text-right text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap"
                                >
                                  {formatCurrency(util.rate)}/unit
                                </td>
                              );
                            }
                            return (
                              <td
                                key={util.id}
                                className="py-4 px-4 text-right font-medium text-slate-700 dark:text-slate-300 text-xs tabular-nums whitespace-nowrap"
                              >
                                {formatCurrency(util.rate)}
                              </td>
                            );
                          })}

                          {/* Monthly Potential */}
                          <td className="py-4 px-4 text-right font-bold text-slate-900 dark:text-white text-sm tabular-nums whitespace-nowrap">
                            {formatCurrency(unitFixedPotential)}
                          </td>

                          {/* Actions */}
                          <td className="py-4 px-4 text-center whitespace-nowrap min-w-[120px]">
                            <div className="flex items-center justify-center gap-2">
                              <EditActionButton
                                size="sm"
                                onClick={() => openUnitModal(u)}
                                title="Edit Unit"
                              />
                              <DeleteActionButton
                                size="sm"
                                onClick={() => setDeleteUnitTarget(u)}
                                title="Delete Unit"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  {/* STICKY TOTALS FOOTER ROW */}
                  <tfoot className="sticky bottom-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 text-xs font-semibold">
                    <tr className="text-slate-900 dark:text-white">
                      <td colSpan={4} className="py-4 px-4 font-semibold text-slate-500 dark:text-slate-400">
                        Totals ({sortedFilteredUnits.length} {sortedFilteredUnits.length === 1 ? 'Unit' : 'Units'} • {unitsInventoryTotals.vacantCount} Vacant • {unitsInventoryTotals.occupiedCount} Occupied)
                      </td>
                      <td className="py-4 px-4 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(unitsInventoryTotals.totalBaseRent)}
                      </td>
                      {activeUtilities.map((util) => {
                        if (util.type === 'metered') {
                          return (
                            <td
                              key={util.id}
                              className="py-4 px-4 text-right text-slate-400 dark:text-slate-500 whitespace-nowrap text-xs"
                            >
                              Metered
                            </td>
                          );
                        }
                        return (
                          <td
                            key={util.id}
                            className="py-4 px-4 text-right font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                          >
                            {formatCurrency(unitsInventoryTotals.utilTotals[util.id] || 0)}
                          </td>
                        );
                      })}
                      <td className="py-4 px-4 text-right font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(unitsInventoryTotals.totalPotentialYield)}
                      </td>
                      <td className="py-4 px-4 text-center text-xs text-slate-400 dark:text-slate-500 font-normal">
                        {activeUtilities.length} Utilities
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* VIEW MODE 2: FLOOR-BY-FLOOR ARCHITECTURE ROWS */}
          {viewMode === 'FLOOR_ROWS' && (
            <div className="space-y-6">
              {DISPLAY_FLOORS.length === 0 ? (
                <div className="p-8 text-center rounded-3xl bg-slate-50/50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center">
                    <Layers className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">NO BUILDING FLOORS OR HOUSE UNITS</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                      This property has no floors or units created yet. Add a building floor or create house units to start managing this property.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => openUnitModal()}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add House Unit</span>
                    </button>
                  </div>
                </div>
              ) : (
                DISPLAY_FLOORS.map((floorName) => {
                const floorUnits = unitsByFloor[floorName] || [];
                const allFloorUnits = allUnitsByFloor[floorName] || [];
                if (floorUnits.length === 0 && unitSearch) return null;

                const totalFloorUnits = allFloorUnits.length;
                const floorVacant = allFloorUnits.filter((u) => u.status === 'VACANT').length;
                const floorOccupied = allFloorUnits.filter((u) => u.status === 'OCCUPIED').length;
                const floorMaintenance = allFloorUnits.filter((u) => u.status === 'MAINTENANCE').length;

                return (
                  <div
                    key={floorName}
                    className="p-4 sm:p-5 rounded-3xl bg-slate-50/50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 relative overflow-hidden"
                  >
                    {/* Floor Row Accent Bar */}
                    <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-sky-500" />

                    {/* Floor Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 font-bold text-xs flex items-center justify-center shadow-2xs shrink-0">
                          {floorName.includes('Ground') ? 'GF' : floorName.charAt(0) + 'F'}
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                            <span>{floorName}</span>
                            <span suppressHydrationWarning className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 px-2 py-0.5 rounded-full normal-case tracking-normal">
                              {totalFloorUnits} {totalFloorUnits === 1 ? 'Unit Total' : 'Units Total'}
                            </span>
                          </h3>
                          {totalFloorUnits > 0 && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">{floorVacant} Vacant</span> • <span className="text-sky-600 dark:text-sky-400 font-medium">{floorOccupied} Occupied</span>
                              {floorMaintenance > 0 && (
                                <> • <span className="text-amber-600 dark:text-amber-400 font-medium">{floorMaintenance} Maintenance</span></>
                              )}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 w-full sm:w-auto">
                        <button
                          onClick={() => openUnitModal(undefined, floorName, 'SINGLE')}
                          className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                          title={`Add single unit to ${floorName}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Unit</span>
                        </button>
                        <button
                          onClick={() => openBatchModal(floorName)}
                          className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 active:scale-95 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer"
                          title={`Batch generate multiple units for ${floorName}`}
                        >
                          <Zap className="w-3.5 h-3.5 text-amber-300" />
                          <span>Batch Add</span>
                        </button>
                      </div>
                    </div>

                    {/* Floor Units Corridor Grid */}
                    {floorUnits.length === 0 ? (
                      <div className="p-4 text-center rounded-2xl bg-white dark:bg-slate-900/40 border border-dashed border-slate-300 dark:border-slate-800 text-xs text-slate-400">
                        No units added to {floorName} yet. Click &quot;Add Unit to {floorName}&quot; to create one.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3 sm:gap-3.5">
                        {floorUnits.map((u) => renderUnitCard(u, floorName))}
                      </div>
                    )}
                  </div>
                );
              }))}
            </div>
          )}

          {/* VIEW MODE 2: FLAT GRID */}
          {viewMode === 'GRID' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3.5 sm:gap-4">
              {sortedFilteredUnits.map((u) => renderUnitCard(u))}
            </div>
          )}
        </section>
      </main>

      {/* CREATE / EDIT UNIT MODAL */}
      {isUnitModalOpen && (() => {
        const bStart = Math.max(0, parseInt(String(batchStartNumber || 0), 10) || 0);
        const bEnd = Math.max(bStart, parseInt(String(batchEndNumber || bStart), 10) || bStart);
        const bCount = Math.min(100, Math.max(0, bEnd - bStart + 1));
        const bPropId = modalPropertyId && modalPropertyId !== 'ALL' ? modalPropertyId : (getStoredActivePropertyId() || properties[0]?.id || '');
        const candidateList: { unitNumber: string; isDuplicate: boolean; isExcluded: boolean }[] = [];
        for (let i = 0; i < bCount; i++) {
          const num = bStart + i;
          const numStr = batchPadZero ? String(num).padStart(2, '0') : String(num);
          const uNum = `${batchPrefix.trim()}${numStr}${batchSuffix.trim()}`;
          const isDup = units.some((u: Unit) => u.property_id === bPropId && u.unit_number.toLowerCase() === uNum.toLowerCase());
          const isEx = Boolean(batchExcludedUnits[uNum]);
          candidateList.push({ unitNumber: uNum, isDuplicate: isDup, isExcluded: isEx });
        }
        const validBatchUnitsCount = candidateList.filter((c) => !c.isDuplicate && !c.isExcluded && c.unitNumber.trim()).length;
        const duplicateCount = candidateList.filter((c) => c.isDuplicate).length;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsUnitModalOpen(false);
            }}
          >
            <div className="bg-white dark:bg-slate-900 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col">
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 uppercase tracking-wide flex-wrap">
                    {editingUnit ? (
                      <>
                        <span>EDIT UNIT {editingUnit.unit_number}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          modalStatus === 'OCCUPIED'
                            ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                            : modalStatus === 'VACANT'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                        }`}>
                          {modalStatus}
                        </span>
                      </>
                    ) : unitModalTab === 'BATCH' ? (
                      <>
                        <Zap className="w-5 h-5 text-amber-500 fill-amber-500" />
                        <span>BATCH GENERATE HOUSE UNITS</span>
                      </>
                    ) : (
                      'ADD NEW HOUSE UNIT'
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {editingUnit
                      ? `House Unit ${editingUnit.unit_number} • ${modalFloorNumber} • ${activePropertyName || 'Active Property'}`
                      : unitModalTab === 'BATCH'
                      ? 'Generate multiple house units at once using number ranges & patterns'
                      : 'Specify unit number, floor level & default pricing rates'}
                  </p>
                </div>
                <button
                  onClick={() => setIsUnitModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mode Switcher Tabs (Only when creating new units) */}
              {!editingUnit && (
                <div className="px-6 pt-4 pb-1">
                  <div className="flex items-center p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setUnitModalTab('SINGLE')}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                        unitModalTab === 'SINGLE'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>SINGLE UNIT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setUnitModalTab('BATCH')}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                        unitModalTab === 'BATCH'
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                      <span>BATCH GENERATE</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 font-black">FAST</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 1: SINGLE UNIT FORM */}
              {unitModalTab === 'SINGLE' && (
                <form onSubmit={handleSaveUnit} className="p-6 space-y-4">
                  {unitModalError && (
                    <div className="p-3 text-xs rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{unitModalError}</span>
                    </div>
                  )}

                  {/* If Editing Unit: Resident & Tenancy Information Card */}
                  {editingUnit && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-sky-500" />
                          Resident & Tenancy Information
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shadow-2xs ${
                            currentUnitTenant
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {currentUnitTenant ? 'Occupied Unit' : 'No Tenant Assigned (Vacant)'}
                        </span>
                      </div>

                      {currentUnitTenant ? (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-xs">
                                {currentUnitTenant.name
                                  ? currentUnitTenant.name
                                      .split(' ')
                                      .map((n) => n[0])
                                      .join('')
                                      .substring(0, 2)
                                      .toUpperCase()
                                  : 'TN'}
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase truncate">
                                  {currentUnitTenant.name}
                                </h4>
                                <div className="flex items-center gap-2.5 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {currentUnitTenant.phone && (
                                    <a
                                      href={`tel:${currentUnitTenant.phone}`}
                                      className="hover:text-sky-500 transition-colors flex items-center gap-1"
                                      title="Call Tenant"
                                    >
                                      <Phone className="w-2.5 h-2.5" />
                                      <span>{currentUnitTenant.phone}</span>
                                    </a>
                                  )}
                                  {(currentUnitTenant.whatsapp_number || currentUnitTenant.phone) && (
                                    <a
                                      href={`https://wa.me/${formatWhatsAppNumber(
                                        currentUnitTenant.whatsapp_number || currentUnitTenant.phone
                                      )}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 font-semibold"
                                      title="Chat on WhatsApp"
                                    >
                                      <MessageSquare className="w-2.5 h-2.5" />
                                      <span>WhatsApp</span>
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>

                            <Link
                              href={`/tenants/${currentUnitTenant.id}`}
                              className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 shrink-0 px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800"
                            >
                              <span>View Statement</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px]">
                            <div>
                              <span className="text-[10px] text-slate-400 block font-medium">MOVE-IN DATE</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {currentUnitTenant.move_in_date ? formatDisplayDate(currentUnitTenant.move_in_date) : '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block font-medium">SECURITY DEPOSIT</span>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {formatCurrency(Number(currentUnitTenant.deposit) || 0)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                          <span>Unit is currently unoccupied and ready for placement.</span>
                          <Link
                            href="/dashboard"
                            className="text-sky-600 dark:text-sky-400 font-bold hover:underline flex items-center gap-1"
                          >
                            <span>Assign Tenant</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Unit Number & Floor Row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        UNIT NUMBER / LABEL *
                      </label>
                      <input
                        type="text"
                        required
                        value={modalUnitNumber}
                        onChange={(e) => handleUnitNumberChange(e.target.value)}
                        placeholder="e.g. A17, 101, Shop 1"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        BUILDING FLOOR *
                      </label>
                      <select
                        value={modalFloorNumber}
                        onChange={(e) => {
                          setModalFloorNumber(e.target.value);
                          setUserSelectedFloor(true);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        {sortFloorsAscending(activeFloors).map((fl) => (
                          <option key={fl} value={fl}>
                            {fl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Unit Type (Auto pre-fills rent) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                      HOUSE / UNIT TYPE *
                    </label>
                    <select
                      value={modalUnitType}
                      onChange={(e) => handleModalUnitTypeChange(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      {(() => {
                        const displayTypes = Array.isArray(settings.customUnitTypes)
                          ? settings.customUnitTypes
                          : BUILTIN_UNIT_TYPES;

                        if (displayTypes.length === 0) {
                          return <option value="">No Categories Available (Add in Settings)</option>;
                        }

                        return displayTypes.map((ut) => (
                          <option key={ut.key} value={ut.key}>
                            {ut.label} ({formatCurrency(settings.rentByUnitType[ut.key] ?? 10000)})
                          </option>
                        ));
                      })()}
                    </select>
                    <p className="text-[11px] text-sky-600 dark:text-sky-400 mt-1 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Auto-fills default monthly rent price from settings!
                    </p>
                  </div>

                  {/* Pricing Row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        MONTHLY RENT (KSH) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="500"
                        required
                        value={modalRentAmount === '' ? '' : modalRentAmount}
                        onChange={(e) => setModalRentAmount(parseCleanNumberInput(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        GARBAGE FEE (KSH) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="50"
                        required
                        value={modalGarbageAmount === '' ? '' : modalGarbageAmount}
                        onChange={(e) => setModalGarbageAmount(parseCleanNumberInput(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Dynamic Active Property Utilities & Total Potential Preview */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Droplets className="w-3.5 h-3.5 text-sky-500" />
                        Active Property Utilities
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                        {activeUtilities.length} Active
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activeUtilities.map((util) => {
                        const isGarbage = util.id === 'util_garbage' || util.name.toLowerCase().includes('garbage');
                        const rate = isGarbage ? (Number(modalGarbageAmount) || 0) : util.rate;
                        return (
                          <span
                            key={util.id}
                            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold border border-slate-200 dark:border-slate-700 shadow-2xs"
                          >
                            <span className="text-slate-400">{util.name}:</span>
                            <span className="text-slate-900 dark:text-white font-bold">{formatCurrency(rate)}</span>
                            <span className="text-[9px] text-slate-400">{util.type === 'metered' ? '/unit' : '/mo'}</span>
                          </span>
                        );
                      })}
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Total Monthly Potential (Rent + Fixed):</span>
                      <span className="text-sm font-black text-sky-600 dark:text-sky-400">
                        {formatCurrency(
                          (Number(modalRentAmount) || 0) +
                          (Number(modalGarbageAmount) || 0) +
                          activeUtilities
                            .filter((u) => u.type === 'fixed' && u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
                            .reduce((sum, u) => sum + u.rate, 0)
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Status */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                      {editingUnit ? 'UNIT OCCUPANCY STATUS' : 'INITIAL STATUS'}
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['VACANT', 'OCCUPIED', 'MAINTENANCE'] as UnitStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setModalStatus(st)}
                          className={`py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                            modalStatus === st
                              ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                    {editingUnit && currentUnitTenant && modalStatus === 'VACANT' && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5 flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/40 p-2 rounded-xl border border-amber-200 dark:border-amber-900/60">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Notice: Unit has an active resident ({currentUnitTenant.name}). Changing status here marks unit as Vacant in inventory.
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Modal Actions */}
                  <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setIsUnitModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <DynamicButton
                      type="submit"
                      variant="primary"
                      size="md"
                      loading={savingUnit}
                      icon={<Save className="w-3.5 h-3.5" />}
                      className="!bg-sky-600 hover:!bg-sky-700 !border-sky-600 !text-white shadow-md shadow-sky-600/20"
                    >
                      {savingUnit ? 'Saving Unit...' : editingUnit ? 'UPDATE UNIT' : 'CREATE UNIT'}
                    </DynamicButton>
                  </div>
                </form>
              )}

              {/* TAB 2: BATCH GENERATOR FORM (Option 1: Smart Range & Pattern Generator) */}
              {unitModalTab === 'BATCH' && !editingUnit && (
                <form onSubmit={handleSaveBatchUnits} className="p-6 space-y-4">
                  {unitModalError && (
                    <div className="p-3 text-xs rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{unitModalError}</span>
                    </div>
                  )}

                  {/* Floor & Prefix Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        TARGET BUILDING FLOOR *
                      </label>
                      <select
                        value={batchFloorNumber}
                        onChange={(e) => {
                          const picked = e.target.value;
                          setBatchFloorNumber(picked);
                          // Auto-suggest prefix if prefix was default
                          if (picked.toLowerCase().includes('ground')) setBatchPrefix('G');
                          else if (picked.toLowerCase().includes('1st') || picked.includes('1')) setBatchPrefix('1');
                          else if (picked.toLowerCase().includes('2nd') || picked.includes('2')) setBatchPrefix('2');
                          else if (picked.toLowerCase().includes('3rd') || picked.includes('3')) setBatchPrefix('3');
                          else if (picked.toLowerCase().includes('4th') || picked.includes('4')) setBatchPrefix('4');
                          else if (picked.toLowerCase().includes('5th') || picked.includes('5')) setBatchPrefix('5');
                          else if (picked.toLowerCase().includes('basement')) setBatchPrefix('B');
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        {sortFloorsAscending(activeFloors).map((fl) => (
                          <option key={fl} value={fl}>
                            {fl}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        PREFIX (OPTIONAL)
                      </label>
                      <input
                        type="text"
                        value={batchPrefix}
                        onChange={(e) => setBatchPrefix(e.target.value)}
                        placeholder="e.g. A, G, F1-, Shop-"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Range Numbers & Suffix */}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        START NUMBER *
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={batchStartNumber === '' ? '' : batchStartNumber}
                        onChange={(e) => setBatchStartNumber(parseCleanNumberInput(e.target.value))}
                        placeholder="1"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        END NUMBER *
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={batchEndNumber === '' ? '' : batchEndNumber}
                        onChange={(e) => setBatchEndNumber(parseCleanNumberInput(e.target.value))}
                        placeholder="10"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        SUFFIX (OPT)
                      </label>
                      <input
                        type="text"
                        value={batchSuffix}
                        onChange={(e) => setBatchSuffix(e.target.value)}
                        placeholder="e.g. -A, B"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Zero-padding Toggle */}
                  <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={batchPadZero}
                      onChange={(e) => setBatchPadZero(e.target.checked)}
                      className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 border-slate-300 dark:border-slate-600"
                    />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Pad numbers with leading zero (e.g. {batchPrefix || 'A'}01, {batchPrefix || 'A'}02 instead of {batchPrefix || 'A'}1, {batchPrefix || 'A'}2)
                    </span>
                  </label>

                  {/* Unit Type (Auto pre-fills rent) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                      HOUSE / UNIT TYPE *
                    </label>
                    <select
                      value={batchUnitType}
                      onChange={(e) => handleBatchUnitTypeChange(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      {(() => {
                        const displayTypes = Array.isArray(settings.customUnitTypes)
                          ? settings.customUnitTypes
                          : BUILTIN_UNIT_TYPES;

                        if (displayTypes.length === 0) {
                          return <option value="">No Categories Available (Add in Settings)</option>;
                        }

                        return displayTypes.map((ut) => (
                          <option key={ut.key} value={ut.key}>
                            {ut.label} ({formatCurrency(settings.rentByUnitType[ut.key] ?? 10000)})
                          </option>
                        ));
                      })()}
                    </select>
                    <p className="text-[11px] text-sky-600 dark:text-sky-400 mt-1 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Auto-fills default monthly rent price from settings!
                    </p>
                  </div>

                  {/* Pricing Row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        MONTHLY RENT (KSH) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="500"
                        required
                        value={batchRentAmount === '' ? '' : batchRentAmount}
                        onChange={(e) => setBatchRentAmount(parseCleanNumberInput(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                        GARBAGE FEE (KSH) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="50"
                        required
                        value={batchGarbageAmount === '' ? '' : batchGarbageAmount}
                        onChange={(e) => setBatchGarbageAmount(parseCleanNumberInput(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Dynamic Active Property Utilities & Batch Yield Preview */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Droplets className="w-3.5 h-3.5 text-sky-500" />
                        Active Property Utilities
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                        {activeUtilities.length} Active
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activeUtilities.map((util) => {
                        const isGarbage = util.id === 'util_garbage' || util.name.toLowerCase().includes('garbage');
                        const rate = isGarbage ? (Number(batchGarbageAmount) || 0) : util.rate;
                        return (
                          <span
                            key={util.id}
                            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold border border-slate-200 dark:border-slate-700 shadow-2xs"
                          >
                            <span className="text-slate-400">{util.name}:</span>
                            <span className="text-slate-900 dark:text-white font-bold">{formatCurrency(rate)}</span>
                            <span className="text-[9px] text-slate-400">{util.type === 'metered' ? '/unit' : '/mo'}</span>
                          </span>
                        );
                      })}
                    </div>

                    {(() => {
                      const start = Number(batchStartNumber) || 0;
                      const end = Number(batchEndNumber) || 0;
                      const count = Math.max(0, end - start + 1);
                      const unitFixedTotal =
                        (Number(batchRentAmount) || 0) +
                        (Number(batchGarbageAmount) || 0) +
                        activeUtilities
                          .filter((u) => u.type === 'fixed' && u.id !== 'util_garbage' && !u.name.toLowerCase().includes('garbage'))
                          .reduce((sum, u) => sum + u.rate, 0);
                      const totalBatchYield = unitFixedTotal * count;

                      return (
                        <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-xs">
                          <div>
                            <span className="text-slate-500 dark:text-slate-400 font-medium block">Per Unit Potential:</span>
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {formatCurrency(unitFixedTotal)}/mo
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-slate-500 dark:text-slate-400 font-medium block">Batch Total ({count} Units):</span>
                            <span className="text-sm font-black text-sky-600 dark:text-sky-400">
                              {formatCurrency(totalBatchYield)}/mo
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Status */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                      INITIAL STATUS FOR ALL UNITS
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['VACANT', 'OCCUPIED', 'MAINTENANCE'] as UnitStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setBatchStatus(st)}
                          className={`py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                            batchStatus === st
                              ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* LIVE PREVIEW & INTERACTIVE CHIP SELECTOR */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 uppercase tracking-wide">
                        <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                        <span>GENERATED UNITS PREVIEW ({candidateList.length})</span>
                      </label>
                      <span className="text-[11px] text-slate-400">
                        Click chip to exclude / re-include
                      </span>
                    </div>

                    {candidateList.length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-400 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
                        Specify start & end number above to generate units preview.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                        {candidateList.map((cand) => {
                          if (cand.isDuplicate) {
                            return (
                              <span
                                key={cand.unitNumber}
                                className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900 text-xs font-bold flex items-center gap-1 opacity-75 cursor-not-allowed"
                                title={`Unit ${cand.unitNumber} already exists in this property`}
                              >
                                <s className="text-slate-400">{cand.unitNumber}</s>
                                <span className="text-[9px] uppercase tracking-wider font-extrabold">(Exists)</span>
                              </span>
                            );
                          }

                          if (cand.isExcluded) {
                            return (
                              <button
                                type="button"
                                key={cand.unitNumber}
                                onClick={() => toggleBatchExclude(cand.unitNumber)}
                                className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-700 text-slate-400 dark:text-slate-500 border border-dashed border-slate-300 dark:border-slate-600 text-xs font-semibold line-through cursor-pointer hover:opacity-80 transition-all"
                                title="Excluded (Click to include)"
                              >
                                {cand.unitNumber}
                              </button>
                            );
                          }

                          return (
                            <button
                              type="button"
                              key={cand.unitNumber}
                              onClick={() => toggleBatchExclude(cand.unitNumber)}
                              className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800 text-xs font-bold hover:bg-sky-100 dark:hover:bg-sky-900/80 transition-all cursor-pointer flex items-center gap-1 shadow-xs"
                              title="Active (Click to exclude)"
                            >
                              <Check className="w-3 h-3 text-sky-500 shrink-0" />
                              <span>{cand.unitNumber}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Summary Info Banner */}
                    <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">
                          <strong>{validBatchUnitsCount}</strong> house units ready to generate on <strong>{batchFloorNumber}</strong>
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatCurrency(Number(batchRentAmount) || 0)}/mo
                      </span>
                    </div>

                    {duplicateCount > 0 && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{duplicateCount} existing unit(s) automatically skipped to avoid duplicates.</span>
                      </p>
                    )}
                  </div>

                  {/* Modal Actions */}
                  <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setIsUnitModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <DynamicButton
                      type="submit"
                      variant="primary"
                      size="md"
                      loading={savingBatch}
                      disabled={validBatchUnitsCount === 0}
                      icon={<Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />}
                      className="!bg-sky-600 hover:!bg-sky-700 !border-sky-600 !text-white shadow-md shadow-sky-600/25"
                    >
                      {savingBatch ? `Generating ${validBatchUnitsCount} Units...` : `GENERATE ${validBatchUnitsCount} UNITS NOW`}
                    </DynamicButton>
                  </div>
                </form>
              )}
            </div>
          </div>
        );
      })()}

      {/* DELETE UNIT CONFIRM MODAL */}
      {deleteUnitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="glass-panel w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto border border-rose-500/20 shrink-0">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                DELETE UNIT {deleteUnitTarget.unit_number}?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Are you sure you want to delete this unit? This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setDeleteUnitTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteUnit}
                disabled={deletingUnit}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-md shadow-rose-600/20 disabled:opacity-50 cursor-pointer"
              >
                {deletingUnit ? 'Deleting...' : 'DELETE UNIT'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE FLOOR MODAL */}
      {deleteFloorTarget && (() => {
        const activePropId = selectedPropertyId !== 'ALL' ? selectedPropertyId : getStoredActivePropertyId();
        const activeFloors = settings.buildingFloors;
        const affectedUnits = units.filter((u: Unit) => {
          if (activePropId && activePropId !== 'ALL' && u.property_id && u.property_id !== activePropId) {
            return false;
          }
          const fl = resolveUnitFloor(u, activeFloors);
          return fl.toLowerCase() === deleteFloorTarget.toLowerCase();
        });
        const hasUnits = affectedUnits.length > 0;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
            <div className="glass-panel w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-2xl">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto border shrink-0 ${
                hasUnits
                  ? 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                  : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
              }`}>
                {hasUnits ? <AlertCircle className="w-6 h-6" /> : <Trash2 className="w-6 h-6" />}
              </div>

              <div className="text-center space-y-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                  {hasUnits ? `DELETE UNITS FIRST` : `REMOVE FLOOR ${deleteFloorTarget}?`}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {hasUnits ? (
                    <>
                      Floor <strong>{deleteFloorTarget}</strong> currently has <strong className="text-rose-600 dark:text-rose-400 font-semibold">{affectedUnits.length} house unit(s)</strong> ({affectedUnits.slice(0, 5).map((u: Unit) => `Unit ${u.unit_number}`).join(', ')}{affectedUnits.length > 5 ? '...' : ''}) assigned to it. You must delete all house units on this floor before you can remove the floor.
                    </>
                  ) : (
                    `Are you sure you want to remove "${deleteFloorTarget}" from your building floor list? This floor currently has 0 units.`
                  )}
                </p>
              </div>

              <div className="flex items-center gap-3 pt-2">
                {hasUnits ? (
                  <button
                    onClick={() => setDeleteFloorTarget(null)}
                    className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-semibold shadow-md transition-all cursor-pointer"
                  >
                    Understood
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => setDeleteFloorTarget(null)}
                      className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={confirmDeleteFloor}
                      className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-md shadow-rose-600/20 cursor-pointer"
                    >
                      REMOVE FLOOR
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}
