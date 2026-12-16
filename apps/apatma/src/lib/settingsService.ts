import { supabase } from './supabase';

export type PaymentMethodCategory = 'MPESA_PAYBILL' | 'MPESA_TILL' | 'BANK' | 'MPESA_PHONE' | 'CUSTOM';

export interface PaymentMethodConfig {
  id: string;
  category: PaymentMethodCategory;
  name: string; // e.g. "M-Pesa Paybill", "Equity Bank", "Caretaker Till"
  businessNumber?: string; // Paybill number, Till number, or Bank Account Number
  accountNumber?: string; // Account reference (e.g. "Unit No (e.g. A1)")
  accountName?: string; // Beneficiary / Payee name
  bankName?: string; // e.g. "Equity Bank", "KCB", "Co-operative Bank"
  instructions?: string; // Additional payment instructions
  isDefault?: boolean;
}

export interface CustomUnitType {
  key: string;
  label: string;
  isCustom?: boolean;
}

export type UtilityType = 'fixed' | 'metered';

export interface CustomUtility {
  id: string;
  name: string;
  type: UtilityType;
  rate: number;
  unit?: string;
  isBuiltIn?: boolean;
}

export type DepositCalculationType = 'months_rent' | 'fixed_amount';

export interface SecurityDepositConfig {
  id: string;
  name: string; // e.g. "Rent Deposit", "Water Deposit", "Electricity Deposit", "Key / Gate Remote Deposit"
  type: DepositCalculationType; // 'months_rent' or 'fixed_amount'
  value: number; // e.g. 1 (1 month rent), 2 (2 months rent), or fixed amount like 2500 (KES 2,500)
  isBuiltIn?: boolean;
  description?: string;
}

export interface AppSettings {
  defaultGarbageFee: number; // e.g. 200 KES
  defaultWaterRate: number;  // e.g. 150 KES per unit
  rentByUnitType: Record<string, number>;
  depositMonthsByUnitType?: Record<string, number>; // deposit period (months of rent) by unit type key
  depositAmountByUnitType?: Record<string, number>; // explicit rent deposit amount (KES) by unit type key
  customDepositsByUnitType?: Record<string, Record<string, number>>; // unitTypeKey -> { [depositId]: amount (KES) }
  buildingFloors: string[];
  customUnitTypes: CustomUnitType[];
  customUtilities?: CustomUtility[];
  securityDeposits?: SecurityDepositConfig[];
  paymentMethods?: PaymentMethodConfig[];
  unitFloorMap?: Record<string, string>;

  // General & Regional Settings
  currency?: string;          // e.g. 'KES', 'USD', 'EUR', 'GBP', 'UGX', 'TZS'
  currencySymbol?: string;    // e.g. 'Ksh', '$', '€', '£'
  timezone?: string;          // e.g. 'Africa/Nairobi'
  language?: string;          // e.g. 'en', 'sw'
  dateFormat?: string;        // e.g. 'DD/MM/YYYY', 'YYYY-MM-DD'

  // Organization & Invoicing Profile
  organizationName?: string;  // e.g. 'Apex Property Managers'
  companyEmail?: string;
  companyPhone?: string;
  companyAddress?: string;
  kraPin?: string;            // e.g. 'P051234567X'

  // Rent Policy & Due Dates
  rentDueDay?: number;        // e.g. 5th of each month
  gracePeriodDays?: number;   // e.g. 5 days
  lateFeeType?: 'none' | 'fixed' | 'percentage';
  lateFeeAmount?: number;     // e.g. 500 Ksh or 5%
  invoicePrefix?: string;     // e.g. 'INV'

  // Messaging & Templates
  invoiceWhatsappTemplate?: string;

  // Security & Preferences
  inactivityTimeoutMinutes?: number; // 15, 30, 60, 120, 0 (never)
  requireDeleteConfirmation?: boolean;
}

export const BUILTIN_UNIT_TYPES: CustomUnitType[] = [
  { key: 'BEDSITTER', label: 'Bedsitter' },
  { key: 'ONE_BEDROOM', label: '1 Bedroom (1BD)' },
  { key: 'TWO_BEDROOM', label: '2 Bedroom (2BD)' },
];

export const DEFAULT_BUILDING_FLOORS = [
  'Ground Floor',
  'First Floor',
  'Second Floor',
  'Third Floor',
  'Fourth Floor',
  'Fifth Floor',
];

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [];

export const DEFAULT_SECURITY_DEPOSITS: SecurityDepositConfig[] = [
  {
    id: 'dep_rent',
    name: 'Rent Deposit',
    type: 'months_rent',
    value: 1,
    isBuiltIn: true,
    description: 'Refundable rent guarantee (1 Month upfront)',
  },
  {
    id: 'dep_water',
    name: 'Water Deposit',
    type: 'fixed_amount',
    value: 2500,
    isBuiltIn: true,
    description: 'Refundable water meter guarantee (KES 2,500)',
  },
];

export const DEFAULT_GENERAL_SETTINGS: Partial<AppSettings> = {
  currency: 'KES',
  currencySymbol: 'Ksh',
  timezone: 'Africa/Nairobi',
  language: 'en',
  dateFormat: 'DD/MM/YYYY',
  organizationName: '',
  companyEmail: '',
  companyPhone: '',
  companyAddress: '',
  kraPin: '',
  rentDueDay: 5,
  gracePeriodDays: 5,
  lateFeeType: 'none',
  lateFeeAmount: 0,
  invoiceWhatsappTemplate: 'Hello {tenant_name}, your rent invoice for Unit {unit_number} is Ksh {amount_due}, due by {due_date}. Please pay via {payment_method}. Thank you!',
  inactivityTimeoutMinutes: 60,
  requireDeleteConfirmation: true,
};

export const EMPTY_PROPERTY_SETTINGS: AppSettings = {
  defaultGarbageFee: 0,
  defaultWaterRate: 0,
  rentByUnitType: {},
  depositMonthsByUnitType: {},
  depositAmountByUnitType: {},
  customDepositsByUnitType: {},
  buildingFloors: [],
  customUnitTypes: [],
  customUtilities: [],
  securityDeposits: DEFAULT_SECURITY_DEPOSITS,
  paymentMethods: [],
  unitFloorMap: {},
  ...DEFAULT_GENERAL_SETTINGS,
};

export const DEFAULT_SETTINGS: AppSettings = {
  defaultGarbageFee: 0,
  defaultWaterRate: 0,
  rentByUnitType: {},
  depositMonthsByUnitType: {},
  depositAmountByUnitType: {},
  customDepositsByUnitType: {},
  buildingFloors: [],
  customUnitTypes: [],
  customUtilities: [],
  securityDeposits: DEFAULT_SECURITY_DEPOSITS,
  paymentMethods: [],
  unitFloorMap: {},
  ...DEFAULT_GENERAL_SETTINGS,
};

const STORAGE_KEY = 'apatma_app_settings_v1';

export function getPropertyStorageKey(propertyId?: string | null): string {
  const resolved =
    propertyId ||
    (typeof window !== 'undefined' ? localStorage.getItem('apatma_active_property_id') : null);
  return resolved ? `apatma_app_settings_${resolved}` : STORAGE_KEY;
}

/**
 * Safely parse a numeric value from database or input without treating 0 as invalid
 */
function safeNumber(val: any, fallback: number): number {
  if (val === null || val === undefined || val === '') return fallback;
  const num = Number(val);
  return isNaN(num) ? fallback : num;
}

/**
 * Clean & normalize unit type keys
 */
export function normalizeUnitTypeKey(unitType: string | undefined | null): string {
  if (!unitType) return 'ONE_BEDROOM';
  const clean = unitType.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_');

  if (clean.includes('BEDSITTER') || clean === 'BS') return 'BEDSITTER';
  if (clean.includes('1BD') || clean.includes('1_BEDROOM') || clean.includes('1BEDROOM') || clean === 'ONE_BEDROOM') return 'ONE_BEDROOM';
  if (clean.includes('2BD') || clean.includes('2_BEDROOM') || clean.includes('2BEDROOM') || clean === 'TWO_BEDROOM') return 'TWO_BEDROOM';
  if (clean.includes('3BD') || clean.includes('3_BEDROOM') || clean.includes('3BEDROOM') || clean === 'THREE_BEDROOM') return 'THREE_BEDROOM';
  if (clean.includes('STUDIO')) return 'STUDIO';
  if (clean.includes('COMMERCIAL') || clean.includes('SHOP')) return 'COMMERCIAL';

  return clean;
}

/**
 * Get default rent price for a unit type
 */
export function getDefaultRentForUnitType(unitType: string | undefined | null, settings: AppSettings): number {
  if (!unitType) return 0;
  const key = normalizeUnitTypeKey(unitType);
  const val = settings.rentByUnitType[key] ?? settings.rentByUnitType[unitType];
  return Number(val) || 0;
}

/**
 * Get effective utilities list, defaulting to Garbage Fee and Water Rate if none configured
 */
export function getEffectiveUtilities(settings: AppSettings): CustomUtility[] {
  if (Array.isArray(settings.customUtilities) && settings.customUtilities.length > 0) {
    return settings.customUtilities;
  }
  return [
    {
      id: 'util_garbage',
      name: 'Garbage Fee',
      type: 'fixed',
      rate: settings.defaultGarbageFee ?? 0,
      unit: 'month',
      isBuiltIn: true,
    },
    {
      id: 'util_water',
      name: 'Water Rate',
      type: 'metered',
      rate: settings.defaultWaterRate ?? 0,
      unit: 'm³',
      isBuiltIn: true,
    },
  ];
}

/**
 * Get effective security deposits list, defaulting to 1 month rent deposit + KES 2,500 water deposit if none configured
 */
export function getEffectiveSecurityDeposits(settings?: AppSettings | null): SecurityDepositConfig[] {
  if (settings && Array.isArray(settings.securityDeposits)) {
    return settings.securityDeposits;
  }
  return DEFAULT_SECURITY_DEPOSITS;
}

/**
 * Check if a deposit rule corresponds to the primary Rent Deposit
 */
export function isRentDepositRule(dep?: { id?: string; name?: string; type?: string } | null): boolean {
  if (!dep) return false;
  if (dep.id === 'dep_rent') return true;
  if (dep.name && dep.name.toLowerCase().includes('rent')) return true;
  return false;
}

/**
 * Calculate itemized move-in deposits based on configured rules and the unit's monthly rent,
 * with optional unitTypeKey support to apply unit-type specific deposit periods and individual amounts.
 */
export function calculateMoveInDeposits(
  deposits: SecurityDepositConfig[],
  monthlyRent: number,
  unitTypeKey?: string,
  settings?: AppSettings | null
): {
  breakdown: Array<{
    id: string;
    name: string;
    type: DepositCalculationType;
    value: number;
    amount: number;
    description?: string;
    isRentDeposit?: boolean;
  }>;
  totalDeposit: number;
} {
  const cleanRent = Math.max(0, Number(monthlyRent) || 0);
  const normKey = unitTypeKey ? normalizeUnitTypeKey(unitTypeKey) : null;

  const breakdown = (deposits || []).map((dep) => {
    let amount = 0;
    let effectiveValue = Number(dep.value) || 0;
    const isRent = isRentDepositRule(dep);

    if (isRent) {
      let explicitAmount: number | null = null;
      if (normKey && settings?.depositAmountByUnitType) {
        if (settings.depositAmountByUnitType[normKey] !== undefined) {
          explicitAmount = Number(settings.depositAmountByUnitType[normKey]);
        } else if (unitTypeKey && settings.depositAmountByUnitType[unitTypeKey] !== undefined) {
          explicitAmount = Number(settings.depositAmountByUnitType[unitTypeKey]);
        }
      }

      if (explicitAmount !== null && !isNaN(explicitAmount) && explicitAmount > 0) {
        amount = explicitAmount;
        effectiveValue = cleanRent > 0 ? Number((amount / cleanRent).toFixed(2)) : effectiveValue;
      } else if (dep.type === 'months_rent') {
        if (normKey && settings?.depositMonthsByUnitType) {
          if (settings.depositMonthsByUnitType[normKey] !== undefined) {
            effectiveValue = Number(settings.depositMonthsByUnitType[normKey]);
          } else if (unitTypeKey && settings.depositMonthsByUnitType[unitTypeKey] !== undefined) {
            effectiveValue = Number(settings.depositMonthsByUnitType[unitTypeKey]);
          }
        }
        amount = Math.round(cleanRent * effectiveValue);
      } else {
        amount = Math.max(0, effectiveValue);
        effectiveValue = cleanRent > 0 ? Number((amount / cleanRent).toFixed(2)) : 1;
      }
    } else {
      // Non-rent deposit (e.g. Water Deposit, Electricity deposit, Garbage deposit)
      let customAmt: number | null = null;
      if (normKey && settings?.customDepositsByUnitType?.[normKey]?.[dep.id] !== undefined) {
        customAmt = Number(settings.customDepositsByUnitType[normKey][dep.id]);
      } else if (unitTypeKey && settings?.customDepositsByUnitType?.[unitTypeKey]?.[dep.id] !== undefined) {
        customAmt = Number(settings.customDepositsByUnitType[unitTypeKey][dep.id]);
      }

      if (customAmt !== null && !isNaN(customAmt)) {
        amount = Math.max(0, customAmt);
        effectiveValue = amount;
      } else if (dep.type === 'months_rent') {
        amount = Math.round(cleanRent * effectiveValue);
      } else {
        amount = Math.max(0, effectiveValue);
      }
    }

    return {
      id: dep.id,
      name: dep.name,
      type: dep.type,
      value: effectiveValue,
      amount,
      description: isRent && dep.type === 'months_rent' ? `${effectiveValue} Month(s) Rent Upfront` : dep.description,
      isRentDeposit: isRent,
    };
  });

  const totalDeposit = breakdown.reduce((sum, item) => sum + item.amount, 0);
  return { breakdown, totalDeposit };
}

/**
 * Calculate full move-in schedule (Monthly Rent, Deposit, and Total Move-In package) for a unit type
 */
export function calculateMoveInDepositsForUnitType(
  settings: AppSettings,
  unitTypeKey: string,
  explicitRent?: number
): {
  unitTypeKey: string;
  monthlyRent: number;
  depositPeriodMonths: number;
  rentDepositAmount: number;
  fixedDepositsAmount: number;
  totalDeposit: number;
  totalMoveInPackage: number;
  breakdown: Array<{ id: string; name: string; amount: number; description?: string; isRentDeposit?: boolean }>;
} {
  const normKey = normalizeUnitTypeKey(unitTypeKey);
  const monthlyRent = Math.max(
    0,
    explicitRent !== undefined && explicitRent !== null
      ? Number(explicitRent) || 0
      : Number(settings.rentByUnitType[normKey] ?? settings.rentByUnitType[unitTypeKey] ?? getDefaultRentForUnitType(unitTypeKey, settings)) || 0
  );

  const securityDeps = getEffectiveSecurityDeposits(settings);
  const { breakdown, totalDeposit } = calculateMoveInDeposits(securityDeps, monthlyRent, unitTypeKey, settings);

  const rentDepItem = breakdown.find((b) => b.isRentDeposit);
  const rentDepositAmount = rentDepItem ? rentDepItem.amount : 0;
  const depositPeriodMonths = rentDepItem
    ? (rentDepItem.type === 'months_rent'
        ? rentDepItem.value
        : (monthlyRent > 0 ? Number((rentDepItem.amount / monthlyRent).toFixed(2)) : 1))
    : 0;

  const fixedDepositsAmount = breakdown.filter((b) => !b.isRentDeposit).reduce((sum, b) => sum + b.amount, 0);
  const totalMoveInPackage = monthlyRent + totalDeposit;

  return {
    unitTypeKey,
    monthlyRent,
    depositPeriodMonths,
    rentDepositAmount,
    fixedDepositsAmount,
    totalDeposit,
    totalMoveInPackage,
    breakdown,
  };
}

/**
 * Format payment methods into clean, readable text instructions for SMS/WhatsApp/Invoice copy
 */
export function formatPaymentMethodsText(
  methods?: PaymentMethodConfig[],
  unitNumber?: string,
  propertyName?: string
): string {
  const activeMethods = methods && methods.length > 0 ? methods : [];
  if (!activeMethods || activeMethods.length === 0) {
    return '';
  }

  const lines: string[] = [];

  for (const pm of activeMethods) {
    let acct = pm.accountNumber;
    if (unitNumber) {
      if (!acct || acct.toLowerCase().includes('unit no') || acct.toLowerCase().includes('e.g.')) {
        acct = `Unit ${unitNumber}`;
      }
    }

    if (pm.category === 'MPESA_PAYBILL') {
      const parts: string[] = [];
      if (pm.businessNumber) parts.push(`Paybill: ${pm.businessNumber}`);
      if (acct) parts.push(`Account: ${acct}`);
      if (pm.accountName) parts.push(`(${pm.accountName})`);
      lines.push(`• ${pm.name}: ${parts.join(' | ')}`);
    } else if (pm.category === 'BANK') {
      const parts: string[] = [];
      if (pm.businessNumber) parts.push(`Paybill: ${pm.businessNumber}`);
      if (acct) parts.push(`Account: ${acct}`);
      if (pm.accountName) parts.push(`(${pm.accountName})`);
      const bankLabel = pm.bankName || pm.name || 'Bank Transfer';
      lines.push(`• Bank (${bankLabel}): ${parts.join(' | ')}`);
    } else if (pm.category === 'MPESA_TILL') {
      const parts: string[] = [];
      if (pm.businessNumber) parts.push(`Till: ${pm.businessNumber}`);
      if (pm.accountName) parts.push(`(${pm.accountName})`);
      lines.push(`• ${pm.name}: ${parts.join(' ')}`);
    } else if (pm.category === 'MPESA_PHONE') {
      const parts: string[] = [];
      if (pm.businessNumber) parts.push(`Phone: ${pm.businessNumber}`);
      if (pm.accountName) parts.push(`(${pm.accountName})`);
      lines.push(`• ${pm.name}: ${parts.join(' ')}`);
    } else {
      const parts: string[] = [];
      if (pm.businessNumber) parts.push(pm.businessNumber);
      if (acct) parts.push(`Ref: ${acct}`);
      if (pm.accountName) parts.push(`(${pm.accountName})`);
      lines.push(`• ${pm.name}: ${parts.join(' ')}`);
    }

    if (pm.instructions) {
      lines.push(`  Note: ${pm.instructions}`);
    }
  }

  return lines.join('\n');
}

/**
 * Read cached settings synchronously (for instant first-render in modals & statements)
 */
export function getAppSettingsSync(propertyId?: string | null): AppSettings {
  if (typeof window !== 'undefined') {
    try {
      const key = getPropertyStorageKey(propertyId);
      const local = localStorage.getItem(key);
      if (local) {
        return sanitizeAppSettings(JSON.parse(local));
      }
    } catch {
      // ignore parse errors
    }
  }
  return { ...EMPTY_PROPERTY_SETTINGS };
}

/**
 * Sanitize raw settings into a complete, type-safe AppSettings object
 */
export function sanitizeAppSettings(raw: any): AppSettings {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_PROPERTY_SETTINGS };

  // 1. Rent by unit type
  let rawRent = raw.rentByUnitType ?? raw.rent_by_unit_type;
  if (typeof rawRent === 'string') {
    try { rawRent = JSON.parse(rawRent); } catch {}
  }
  const rentByUnitType: Record<string, number> = {};
  if (rawRent && typeof rawRent === 'object') {
    for (const [key, val] of Object.entries(rawRent)) {
      const num = Number(val);
      if (!isNaN(num)) {
        rentByUnitType[key] = num;
      }
    }
  }

  // 5. Custom unit types & embedded config
  let rawTypes = raw.customUnitTypes ?? raw.custom_unit_types;
  if (typeof rawTypes === 'string') {
    try { rawTypes = JSON.parse(rawTypes); } catch {}
  }
  let embeddedConfig: any = null;
  const customUnitTypes: CustomUnitType[] = [];
  if (Array.isArray(rawTypes)) {
    rawTypes.forEach((t: any) => {
      if (t?.key === '__APATMA_CONFIG__' || t?.key === '__APATMA_META__') {
        embeddedConfig = t;
      } else {
        customUnitTypes.push(t);
      }
    });
  }

  // 2. Unit floor map
  let rawFloorMap = raw.unitFloorMap ?? raw.unit_floor_map ?? embeddedConfig?.unit_floor_map;
  if (typeof rawFloorMap === 'string') {
    try { rawFloorMap = JSON.parse(rawFloorMap); } catch {}
  }
  const unitFloorMap: Record<string, string> = {};
  if (rawFloorMap && typeof rawFloorMap === 'object') {
    for (const [key, val] of Object.entries(rawFloorMap)) {
      if (typeof val === 'string' && val.trim()) {
        unitFloorMap[key] = val.trim();
      }
    }
  }

  // 3. Payment methods (preserve empty array)
  let rawPm = raw.paymentMethods ?? raw.payment_methods ?? embeddedConfig?.payment_methods;
  if (typeof rawPm === 'string') {
    try { rawPm = JSON.parse(rawPm); } catch {}
  }
  const paymentMethods: PaymentMethodConfig[] = Array.isArray(rawPm) ? rawPm : [];

  // 4. Building floors (preserve empty array)
  let rawFloors = raw.buildingFloors ?? raw.building_floors;
  if (typeof rawFloors === 'string') {
    try { rawFloors = JSON.parse(rawFloors); } catch {}
  }
  const buildingFloors: string[] = Array.isArray(rawFloors) ? rawFloors : [];

  // 6. Custom utilities (preserve empty array or sanitize objects)
  let rawUtils = raw.customUtilities ?? raw.custom_utilities ?? embeddedConfig?.custom_utilities;
  if (typeof rawUtils === 'string') {
    try { rawUtils = JSON.parse(rawUtils); } catch {}
  }
  const customUtilities: CustomUtility[] = Array.isArray(rawUtils)
    ? rawUtils.map((u: any, idx: number) => ({
        id: String(u.id || `util_${idx}_${Date.now()}`),
        name: String(u.name || 'Utility').trim(),
        type: u.type === 'metered' ? 'metered' : 'fixed',
        rate: safeNumber(u.rate, 0),
        unit: u.unit ? String(u.unit) : (u.type === 'metered' ? 'unit' : 'month'),
        isBuiltIn: Boolean(u.isBuiltIn),
      }))
    : [];

  // 7. Security deposits (preserve custom configurations or default if set)
  let rawDeposits = raw.securityDeposits ?? raw.security_deposits ?? embeddedConfig?.security_deposits;
  if (typeof rawDeposits === 'string') {
    try { rawDeposits = JSON.parse(rawDeposits); } catch {}
  }
  const securityDeposits: SecurityDepositConfig[] = Array.isArray(rawDeposits)
    ? rawDeposits.map((d: any, idx: number) => ({
        id: String(d.id || `dep_${idx}_${Date.now()}`),
        name: String(d.name || 'Security Deposit').trim(),
        type: d.type === 'fixed_amount' ? 'fixed_amount' : 'months_rent',
        value: safeNumber(d.value, d.type === 'fixed_amount' ? 0 : 1),
        isBuiltIn: Boolean(d.isBuiltIn),
        description: d.description ? String(d.description).trim() : undefined,
      }))
    : [];

  // 8. Deposit period by unit type (months of rent deposit override per unit type)
  let rawDepByUnitType = raw.depositMonthsByUnitType ?? raw.deposit_months_by_unit_type ?? embeddedConfig?.deposit_months_by_unit_type;
  if (typeof rawDepByUnitType === 'string') {
    try { rawDepByUnitType = JSON.parse(rawDepByUnitType); } catch {}
  }
  const depositMonthsByUnitType: Record<string, number> = {};
  if (rawDepByUnitType && typeof rawDepByUnitType === 'object') {
    for (const [k, v] of Object.entries(rawDepByUnitType)) {
      const num = Number(v);
      if (!isNaN(num)) {
        depositMonthsByUnitType[k] = num;
      }
    }
  }

  // 9. Deposit amount by unit type (explicit KES rent deposit override per unit type)
  let rawDepAmtByUnitType = raw.depositAmountByUnitType ?? raw.deposit_amount_by_unit_type ?? embeddedConfig?.deposit_amount_by_unit_type;
  if (typeof rawDepAmtByUnitType === 'string') {
    try { rawDepAmtByUnitType = JSON.parse(rawDepAmtByUnitType); } catch {}
  }
  const depositAmountByUnitType: Record<string, number> = {};
  if (rawDepAmtByUnitType && typeof rawDepAmtByUnitType === 'object') {
    for (const [k, v] of Object.entries(rawDepAmtByUnitType)) {
      const num = Number(v);
      if (!isNaN(num)) {
        depositAmountByUnitType[k] = num;
      }
    }
  }

  // 10. Custom deposits by unit type (unitTypeKey -> { [depositId]: amount })
  let rawCustomDepByUnitType = raw.customDepositsByUnitType ?? raw.custom_deposits_by_unit_type ?? embeddedConfig?.custom_deposits_by_unit_type;
  if (typeof rawCustomDepByUnitType === 'string') {
    try { rawCustomDepByUnitType = JSON.parse(rawCustomDepByUnitType); } catch {}
  }
  const customDepositsByUnitType: Record<string, Record<string, number>> = {};
  if (rawCustomDepByUnitType && typeof rawCustomDepByUnitType === 'object') {
    for (const [utKey, depMap] of Object.entries(rawCustomDepByUnitType)) {
      if (depMap && typeof depMap === 'object') {
        customDepositsByUnitType[utKey] = {};
        for (const [depId, amt] of Object.entries(depMap as Record<string, any>)) {
          const num = Number(amt);
          if (!isNaN(num)) {
            customDepositsByUnitType[utKey][depId] = num;
          }
        }
      }
    }
  }

  return {
    defaultGarbageFee: safeNumber(raw.defaultGarbageFee ?? raw.default_garbage_fee, 0),
    defaultWaterRate: safeNumber(raw.defaultWaterRate ?? raw.default_water_rate, 0),
    rentByUnitType,
    depositMonthsByUnitType,
    depositAmountByUnitType,
    customDepositsByUnitType,
    buildingFloors,
    customUnitTypes,
    customUtilities,
    securityDeposits,
    paymentMethods,
    unitFloorMap,

    // General & Regional
    currency: typeof raw.currency === 'string' && raw.currency.trim() ? raw.currency.trim() : 'KES',
    currencySymbol: typeof raw.currencySymbol === 'string' && raw.currencySymbol.trim() ? raw.currencySymbol.trim() : (raw.currency === 'USD' ? '$' : raw.currency === 'EUR' ? '€' : raw.currency === 'GBP' ? '£' : 'Ksh'),
    timezone: typeof raw.timezone === 'string' && raw.timezone.trim() ? raw.timezone.trim() : 'Africa/Nairobi',
    language: typeof raw.language === 'string' && raw.language.trim() ? raw.language.trim() : 'en',
    dateFormat: typeof raw.dateFormat === 'string' && raw.dateFormat.trim() ? raw.dateFormat.trim() : 'DD/MM/YYYY',

    // Organization Profile
    organizationName: typeof raw.organizationName === 'string' ? raw.organizationName : (typeof raw.organization_name === 'string' ? raw.organization_name : ''),
    companyEmail: typeof raw.companyEmail === 'string' ? raw.companyEmail : (typeof raw.company_email === 'string' ? raw.company_email : ''),
    companyPhone: typeof raw.companyPhone === 'string' ? raw.companyPhone : (typeof raw.company_phone === 'string' ? raw.company_phone : ''),
    companyAddress: typeof raw.companyAddress === 'string' ? raw.companyAddress : (typeof raw.company_address === 'string' ? raw.company_address : ''),
    kraPin: typeof raw.kraPin === 'string' ? raw.kraPin : (typeof raw.kra_pin === 'string' ? raw.kra_pin : ''),

    // Rent Rules
    rentDueDay: safeNumber(raw.rentDueDay ?? raw.rent_due_day, 5),
    gracePeriodDays: safeNumber(raw.gracePeriodDays ?? raw.grace_period_days, 5),
    lateFeeType: ['none', 'fixed', 'percentage'].includes(raw.lateFeeType || raw.late_fee_type) ? (raw.lateFeeType || raw.late_fee_type) : 'none',
    lateFeeAmount: safeNumber(raw.lateFeeAmount ?? raw.late_fee_amount, 0),

    // Templates & Security
    invoiceWhatsappTemplate: typeof raw.invoiceWhatsappTemplate === 'string' ? raw.invoiceWhatsappTemplate : (typeof raw.invoice_whatsapp_template === 'string' ? raw.invoice_whatsapp_template : DEFAULT_GENERAL_SETTINGS.invoiceWhatsappTemplate),
    inactivityTimeoutMinutes: safeNumber(raw.inactivityTimeoutMinutes ?? raw.inactivity_timeout_minutes, 60),
    requireDeleteConfirmation: raw.requireDeleteConfirmation !== false && raw.require_delete_confirmation !== false,
  };
}

/**
 * Clear locally cached settings (call on logout / account switch)
 */
export function clearLocalSettingsCache(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('apatma_app_settings_') || k.startsWith('apatma_unit_floor_'))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  }
}

/**
 * Intelligently populate and reconstruct settings from actual property units
 * (ensures existing units' rent amounts, garbage fees, unit types, and floors populate the settings cards)
 */
export function populateSettingsFromUnits(
  existingSettings: AppSettings,
  units: Array<{
    unit_number?: string;
    unit_type?: string | null;
    rent_amount?: number | string | null;
    garbage_amount?: number | string | null;
    floor_number?: string | null;
  }>,
  fallbackSettings?: AppSettings
): AppSettings {
  const result: AppSettings = {
    defaultGarbageFee: existingSettings.defaultGarbageFee || fallbackSettings?.defaultGarbageFee || 0,
    defaultWaterRate: existingSettings.defaultWaterRate || fallbackSettings?.defaultWaterRate || 0,
    rentByUnitType: { ...(fallbackSettings?.rentByUnitType || {}), ...(existingSettings.rentByUnitType || {}) },
    buildingFloors: [...(existingSettings.buildingFloors.length > 0 ? existingSettings.buildingFloors : (fallbackSettings?.buildingFloors || []))],
    customUnitTypes: [...(existingSettings.customUnitTypes.length > 0 ? existingSettings.customUnitTypes : (fallbackSettings?.customUnitTypes || []))],
    customUtilities: [
      ...(Array.isArray(existingSettings.customUtilities) && existingSettings.customUtilities.length > 0
        ? existingSettings.customUtilities
        : Array.isArray(fallbackSettings?.customUtilities) && fallbackSettings.customUtilities.length > 0
        ? fallbackSettings.customUtilities
        : []),
    ],
    paymentMethods: [...(existingSettings.paymentMethods && existingSettings.paymentMethods.length > 0 ? existingSettings.paymentMethods : (fallbackSettings?.paymentMethods || []))],
    unitFloorMap: { ...(fallbackSettings?.unitFloorMap || {}), ...(existingSettings.unitFloorMap || {}) },
    securityDeposits: [
      ...(Array.isArray(existingSettings.securityDeposits) && existingSettings.securityDeposits.length > 0
        ? existingSettings.securityDeposits
        : Array.isArray(fallbackSettings?.securityDeposits) && fallbackSettings.securityDeposits.length > 0
        ? fallbackSettings.securityDeposits
        : []),
    ],
    depositMonthsByUnitType: {
      ...(fallbackSettings?.depositMonthsByUnitType || {}),
      ...(existingSettings.depositMonthsByUnitType || {}),
    },
    depositAmountByUnitType: {
      ...(fallbackSettings?.depositAmountByUnitType || {}),
      ...(existingSettings.depositAmountByUnitType || {}),
    },
    customDepositsByUnitType: {
      ...(fallbackSettings?.customDepositsByUnitType || {}),
      ...(existingSettings.customDepositsByUnitType || {}),
    },

    // General & Regional
    currency: existingSettings.currency || fallbackSettings?.currency || 'KES',
    currencySymbol: existingSettings.currencySymbol || fallbackSettings?.currencySymbol || 'Ksh',
    timezone: existingSettings.timezone || fallbackSettings?.timezone || 'Africa/Nairobi',
    language: existingSettings.language || fallbackSettings?.language || 'en',
    dateFormat: existingSettings.dateFormat || fallbackSettings?.dateFormat || 'DD/MM/YYYY',

    // Organization Profile
    organizationName: existingSettings.organizationName || fallbackSettings?.organizationName || '',
    companyEmail: existingSettings.companyEmail || fallbackSettings?.companyEmail || '',
    companyPhone: existingSettings.companyPhone || fallbackSettings?.companyPhone || '',
    companyAddress: existingSettings.companyAddress || fallbackSettings?.companyAddress || '',
    kraPin: existingSettings.kraPin || fallbackSettings?.kraPin || '',

    // Rent Rules
    rentDueDay: existingSettings.rentDueDay ?? fallbackSettings?.rentDueDay ?? 5,
    gracePeriodDays: existingSettings.gracePeriodDays ?? fallbackSettings?.gracePeriodDays ?? 5,
    lateFeeType: existingSettings.lateFeeType || fallbackSettings?.lateFeeType || 'none',
    lateFeeAmount: existingSettings.lateFeeAmount ?? fallbackSettings?.lateFeeAmount ?? 0,

    // Templates & Security
    invoiceWhatsappTemplate: existingSettings.invoiceWhatsappTemplate || fallbackSettings?.invoiceWhatsappTemplate || DEFAULT_GENERAL_SETTINGS.invoiceWhatsappTemplate,
    inactivityTimeoutMinutes: existingSettings.inactivityTimeoutMinutes ?? fallbackSettings?.inactivityTimeoutMinutes ?? 60,
    requireDeleteConfirmation: existingSettings.requireDeleteConfirmation ?? fallbackSettings?.requireDeleteConfirmation ?? true,
  };

  if (!units || units.length === 0) {
    return result;
  }

  const garbageCounts = new Map<number, number>();
  const unitTypesMap = new Map<string, { label: string; rentCounts: Map<number, number> }>();
  const floorsSet = new Set<string>(result.buildingFloors);

  for (const u of units) {
    // 1. Garbage
    const gVal = Number(u.garbage_amount);
    if (!isNaN(gVal) && gVal > 0) {
      garbageCounts.set(gVal, (garbageCounts.get(gVal) || 0) + 1);
    }

    // 2. Floor
    if (u.floor_number && u.floor_number.trim()) {
      floorsSet.add(u.floor_number.trim());
    }

    // 3. Unit type & rent
    const rawType = (u.unit_type || '').trim();
    if (rawType) {
      const key = normalizeUnitTypeKey(rawType);
      const rent = Number(u.rent_amount) || 0;
      if (!unitTypesMap.has(key)) {
        let label =
          key === 'BEDSITTER'
            ? 'Bedsitter'
            : key === 'ONE_BEDROOM'
            ? '1 Bedroom (1BD)'
            : key === 'TWO_BEDROOM'
            ? '2 Bedroom (2BD)'
            : key === 'THREE_BEDROOM'
            ? '3 Bedroom (3BD)'
            : key === 'STUDIO'
            ? 'Studio Apartment'
            : key === 'COMMERCIAL'
            ? 'Commercial / Shop'
            : rawType;
        unitTypesMap.set(key, { label, rentCounts: new Map() });
      }
      if (rent > 0) {
        const rCounts = unitTypesMap.get(key)!.rentCounts;
        rCounts.set(rent, (rCounts.get(rent) || 0) + 1);
      }
    }
  }

  // Set default garbage fee from most common garbage amount if not set
  if (!result.defaultGarbageFee && garbageCounts.size > 0) {
    let bestGarbage = 0;
    let maxCount = -1;
    for (const [gAmount, count] of garbageCounts.entries()) {
      if (count > maxCount) {
        maxCount = count;
        bestGarbage = gAmount;
      }
    }
    result.defaultGarbageFee = bestGarbage;
  }

  // Populate rentByUnitType and customUnitTypes
  for (const [key, { label, rentCounts }] of unitTypesMap.entries()) {
    if (!result.rentByUnitType[key] || result.rentByUnitType[key] === 0) {
      let bestRent = 0;
      let maxCount = -1;
      for (const [rAmount, count] of rentCounts.entries()) {
        if (count > maxCount) {
          maxCount = count;
          bestRent = rAmount;
        }
      }
      if (bestRent > 0) {
        result.rentByUnitType[key] = bestRent;
      }
    }

    if (!result.customUnitTypes.some((t) => t.key === key)) {
      result.customUnitTypes.push({
        key,
        label,
        isCustom: !['BEDSITTER', 'ONE_BEDROOM', 'TWO_BEDROOM'].includes(key),
      });
    }
  }

  // Floors
  if (result.buildingFloors.length === 0 && floorsSet.size > 0) {
    result.buildingFloors = Array.from(floorsSet);
  }

  return result;
}

/**
 * Load app settings (Authoritative sources: Supabase Cloud User Metadata + DB table + local cache + unit auto-population)
 */
export async function getAppSettings(propertyId?: string | null): Promise<AppSettings> {
  const targetPropertyId =
    propertyId ||
    (typeof window !== 'undefined' ? localStorage.getItem('apatma_active_property_id') : null);
  const storageKey = getPropertyStorageKey(targetPropertyId);

  // Stage 1: Try reading local cache first so UI renders immediately without flicker
  let cachedSettings: AppSettings | null = null;
  if (typeof window !== 'undefined') {
    try {
      const local = localStorage.getItem(storageKey);
      if (local) {
        const parsed = sanitizeAppSettings(JSON.parse(local));
        if (
          parsed.customUnitTypes.length > 0 ||
          (parsed.customUtilities && parsed.customUtilities.length > 0) ||
          Object.keys(parsed.rentByUnitType).length > 0 ||
          (parsed.paymentMethods && parsed.paymentMethods.length > 0) ||
          parsed.defaultGarbageFee > 0
        ) {
          cachedSettings = parsed;
        }
      }
    } catch {
      // ignore parse errors
    }
  }

  // Stage 2: Fetch authoritative remote settings from Supabase
  try {
    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser();

    let userMetaSettings: AppSettings | null = null;
    let globalUserMeta: AppSettings | null = null;
    if (currentUser?.user_metadata) {
      if (targetPropertyId && currentUser.user_metadata.property_settings?.[targetPropertyId]) {
        userMetaSettings = sanitizeAppSettings(currentUser.user_metadata.property_settings[targetPropertyId]);
      }
      if (currentUser.user_metadata.app_settings) {
        globalUserMeta = sanitizeAppSettings(currentUser.user_metadata.app_settings);
      }
    }

    // 2. Query the app_settings table in Supabase specifically for targetPropertyId
    let dbRows: any[] = [];
    if (targetPropertyId) {
      const { data: propRows } = await supabase
        .from('app_settings')
        .select('*')
        .eq('id', `settings_${targetPropertyId}`)
        .limit(1);
      if (propRows && propRows.length > 0) {
        dbRows = propRows;
      } else {
        const { data: latestRows } = await supabase
          .from('app_settings')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(1);
        if (latestRows && latestRows.length > 0) {
          dbRows = latestRows;
        }
      }
    } else {
      const { data: globalRows } = await supabase
        .from('app_settings')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(1);
      if (globalRows && globalRows.length > 0) {
        dbRows = globalRows;
      }
    }

    let remoteSettings: AppSettings = { ...EMPTY_PROPERTY_SETTINGS };

    if (dbRows && dbRows.length > 0) {
      const data = dbRows[0];

      let rawDbRent = data.rent_by_unit_type;
      if (typeof rawDbRent === 'string') {
        try { rawDbRent = JSON.parse(rawDbRent); } catch {}
      }

      const remoteRent: Record<string, number> = {
        ...(userMetaSettings?.rentByUnitType || cachedSettings?.rentByUnitType || {}),
        ...(rawDbRent && typeof rawDbRent === 'object' ? rawDbRent : {}),
      };

      if (data.rent_bedsitter) remoteRent.BEDSITTER = safeNumber(data.rent_bedsitter, remoteRent.BEDSITTER || 0);
      if (data.rent_1bd) remoteRent.ONE_BEDROOM = safeNumber(data.rent_1bd, remoteRent.ONE_BEDROOM || 0);
      if (data.rent_2bd) remoteRent.TWO_BEDROOM = safeNumber(data.rent_2bd, remoteRent.TWO_BEDROOM || 0);
      if (data.rent_3bd) remoteRent.THREE_BEDROOM = safeNumber(data.rent_3bd, remoteRent.THREE_BEDROOM || 0);
      if (data.rent_studio) remoteRent.STUDIO = safeNumber(data.rent_studio, remoteRent.STUDIO || 0);
      if (data.rent_commercial) remoteRent.COMMERCIAL = safeNumber(data.rent_commercial, remoteRent.COMMERCIAL || 0);

      // Payment methods
      let rawDbPm = data.payment_methods ?? data.paymentMethods;
      if (typeof rawDbPm === 'string') {
        try { rawDbPm = JSON.parse(rawDbPm); } catch {}
      }
      let remotePaymentMethods: PaymentMethodConfig[] = [];
      if (Array.isArray(rawDbPm) && rawDbPm.length > 0) {
        remotePaymentMethods = rawDbPm;
      } else if (userMetaSettings?.paymentMethods && userMetaSettings.paymentMethods.length > 0) {
        remotePaymentMethods = userMetaSettings.paymentMethods;
      } else if (cachedSettings?.paymentMethods && cachedSettings.paymentMethods.length > 0) {
        remotePaymentMethods = cachedSettings.paymentMethods;
      }

      // Building floors
      let rawDbFloors = data.building_floors ?? data.buildingFloors;
      if (typeof rawDbFloors === 'string') {
        try { rawDbFloors = JSON.parse(rawDbFloors); } catch {}
      }
      let remoteBuildingFloors: string[] = [];
      if (Array.isArray(rawDbFloors)) {
        remoteBuildingFloors = rawDbFloors;
      } else if (userMetaSettings?.buildingFloors) {
        remoteBuildingFloors = userMetaSettings.buildingFloors;
      } else if (cachedSettings?.buildingFloors) {
        remoteBuildingFloors = cachedSettings.buildingFloors;
      }

      // Custom unit types & embedded meta extraction
      let rawDbCustomTypes = data.custom_unit_types ?? data.customUnitTypes;
      if (typeof rawDbCustomTypes === 'string') {
        try { rawDbCustomTypes = JSON.parse(rawDbCustomTypes); } catch {}
      }
      let remoteCustomUnitTypes: CustomUnitType[] = [];
      let embeddedConfig: any = null;
      if (Array.isArray(rawDbCustomTypes)) {
        rawDbCustomTypes.forEach((t: any) => {
          if (t?.key === '__APATMA_CONFIG__' || t?.key === '__APATMA_META__') {
            embeddedConfig = t;
          } else {
            remoteCustomUnitTypes.push(t);
          }
        });
      } else if (userMetaSettings?.customUnitTypes) {
        remoteCustomUnitTypes = userMetaSettings.customUnitTypes;
      } else if (cachedSettings?.customUnitTypes) {
        remoteCustomUnitTypes = cachedSettings.customUnitTypes;
      }

      // Security deposits (prioritizing embedded config if present)
      const remoteSecurityDeposits =
        Array.isArray(embeddedConfig?.security_deposits) && embeddedConfig.security_deposits.length > 0
          ? embeddedConfig.security_deposits
          : Array.isArray(userMetaSettings?.securityDeposits) && userMetaSettings.securityDeposits.length > 0
          ? userMetaSettings.securityDeposits
          : Array.isArray(cachedSettings?.securityDeposits) && cachedSettings.securityDeposits.length > 0
          ? cachedSettings.securityDeposits
          : data.security_deposits || DEFAULT_SECURITY_DEPOSITS;

      // Deposit period by unit type (months)
      const remoteDepositMonths = {
        ...(cachedSettings?.depositMonthsByUnitType || {}),
        ...(userMetaSettings?.depositMonthsByUnitType || {}),
        ...(embeddedConfig?.deposit_months_by_unit_type && typeof embeddedConfig.deposit_months_by_unit_type === 'object'
          ? embeddedConfig.deposit_months_by_unit_type
          : {}),
      };

      // Deposit amount by unit type (explicit KES)
      const remoteDepositAmounts = {
        ...(cachedSettings?.depositAmountByUnitType || {}),
        ...(userMetaSettings?.depositAmountByUnitType || {}),
        ...(embeddedConfig?.deposit_amount_by_unit_type && typeof embeddedConfig.deposit_amount_by_unit_type === 'object'
          ? embeddedConfig.deposit_amount_by_unit_type
          : {}),
      };

      // Custom deposits by unit type (individual deposits override per unit type)
      const remoteCustomDeposits = {
        ...(cachedSettings?.customDepositsByUnitType || {}),
        ...(userMetaSettings?.customDepositsByUnitType || {}),
        ...(embeddedConfig?.custom_deposits_by_unit_type && typeof embeddedConfig.custom_deposits_by_unit_type === 'object'
          ? embeddedConfig.custom_deposits_by_unit_type
          : {}),
      };

      // Custom utilities
      let rawDbUtils = data.custom_utilities ?? data.customUtilities ?? embeddedConfig?.custom_utilities;
      if (typeof rawDbUtils === 'string') {
        try { rawDbUtils = JSON.parse(rawDbUtils); } catch {}
      }
      let remoteCustomUtilities: CustomUtility[] = [];
      if (Array.isArray(rawDbUtils) && rawDbUtils.length > 0) {
        remoteCustomUtilities = rawDbUtils;
      } else if (userMetaSettings?.customUtilities && userMetaSettings.customUtilities.length > 0) {
        remoteCustomUtilities = userMetaSettings.customUtilities;
      } else if (cachedSettings?.customUtilities && cachedSettings.customUtilities.length > 0) {
        remoteCustomUtilities = cachedSettings.customUtilities;
      }

      // Unit floor map
      let rawDbFloorMap = data.unit_floor_map ?? data.unitFloorMap ?? embeddedConfig?.unit_floor_map;
      if (typeof rawDbFloorMap === 'string') {
        try { rawDbFloorMap = JSON.parse(rawDbFloorMap); } catch {}
      }
      const remoteFloorMap = (rawDbFloorMap && typeof rawDbFloorMap === 'object')
        ? rawDbFloorMap
        : (userMetaSettings?.unitFloorMap || cachedSettings?.unitFloorMap || {});

      remoteSettings = sanitizeAppSettings({
        ...userMetaSettings,
        default_garbage_fee: data.default_garbage_fee,
        default_water_rate: data.default_water_rate,
        rentByUnitType: remoteRent,
        buildingFloors: remoteBuildingFloors,
        customUnitTypes: remoteCustomUnitTypes,
        customUtilities: remoteCustomUtilities,
        securityDeposits: remoteSecurityDeposits,
        depositMonthsByUnitType: remoteDepositMonths,
        depositAmountByUnitType: remoteDepositAmounts,
        customDepositsByUnitType: remoteCustomDeposits,
        paymentMethods: remotePaymentMethods,
        unitFloorMap: remoteFloorMap,
        currency: data.currency ?? userMetaSettings?.currency,
        currencySymbol: data.currency_symbol ?? userMetaSettings?.currencySymbol,
        timezone: data.timezone ?? userMetaSettings?.timezone,
        language: data.language ?? userMetaSettings?.language,
        dateFormat: data.date_format ?? userMetaSettings?.dateFormat,
        organizationName: data.organization_name ?? userMetaSettings?.organizationName,
        companyEmail: data.company_email ?? userMetaSettings?.companyEmail,
        companyPhone: data.company_phone ?? userMetaSettings?.companyPhone,
        companyAddress: data.company_address ?? userMetaSettings?.companyAddress,
        kraPin: data.kra_pin ?? userMetaSettings?.kraPin,
        rentDueDay: data.rent_due_day ?? userMetaSettings?.rentDueDay,
        gracePeriodDays: data.grace_period_days ?? userMetaSettings?.gracePeriodDays,
        lateFeeType: data.late_fee_type ?? userMetaSettings?.lateFeeType,
        lateFeeAmount: data.late_fee_amount ?? userMetaSettings?.lateFeeAmount,
        invoiceWhatsappTemplate: data.invoice_whatsapp_template ?? userMetaSettings?.invoiceWhatsappTemplate,
        inactivityTimeoutMinutes: data.inactivity_timeout_minutes ?? userMetaSettings?.inactivityTimeoutMinutes,
        requireDeleteConfirmation: data.require_delete_confirmation ?? userMetaSettings?.requireDeleteConfirmation,
      });
    } else if (userMetaSettings) {
      remoteSettings = userMetaSettings;
    } else if (globalUserMeta) {
      remoteSettings = globalUserMeta;
    } else if (cachedSettings) {
      remoteSettings = cachedSettings;
    }

    // Stage 3: If property has units in Supabase, auto-populate missing unit types / rent / garbage / floors from units
    try {
      let unitQuery = supabase.from('units').select('unit_number, unit_type, rent_amount, garbage_amount, floor_number');
      if (targetPropertyId) {
        unitQuery = unitQuery.eq('property_id', targetPropertyId);
      }
      const { data: propUnits } = await unitQuery;
      if (propUnits && propUnits.length > 0) {
        remoteSettings = populateSettingsFromUnits(remoteSettings, propUnits, globalUserMeta || undefined);
      }
    } catch (unitErr) {
      console.warn('Could not auto-populate settings from units:', unitErr);
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, JSON.stringify(remoteSettings));
    }

    return remoteSettings;
  } catch (err) {
    console.warn('Could not fetch remote app settings, using cached/empty:', err);
  }

  return cachedSettings || { ...EMPTY_PROPERTY_SETTINGS };
}

/**
 * Save app settings to Supabase (Cloud Auth DB + Public Table DB) and LocalStorage
 */
export async function saveAppSettings(
  settings: AppSettings,
  propertyId?: string | null,
  userProfile?: { fullName?: string; phone?: string }
): Promise<AppSettings> {
  // Sanitize all price and utility numbers
  const cleanSettings = sanitizeAppSettings(settings);
  const targetPropertyId =
    propertyId ||
    (typeof window !== 'undefined' ? localStorage.getItem('apatma_active_property_id') : null);
  const storageKey = getPropertyStorageKey(targetPropertyId);

  // 1. Always update LocalStorage immediately for instant local UI feedback (0ms)
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(storageKey, JSON.stringify(cleanSettings));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanSettings));
      window.dispatchEvent(new CustomEvent('apatma_settings_updated', { detail: cleanSettings }));
    } catch (e) {
      console.warn('Could not update localStorage settings:', e);
    }
  }

  // 2. Persist to Supabase concurrently (Auth user_metadata + app_settings table)
  const syncTasks: Promise<any>[] = [];

  // Task A: Supabase Auth user_metadata (Cloud DB-backed in auth.users)
  const metaTask = (async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      let user = sessionData?.session?.user;
      if (!user) {
        const { data: userData } = await supabase.auth.getUser();
        user = userData?.user ?? undefined;
      }

      if (user) {
        const existingMeta = user.user_metadata || {};
        const propertySettingsMap = { ...(existingMeta.property_settings || {}) };
        if (targetPropertyId) {
          propertySettingsMap[targetPropertyId] = cleanSettings;
        }

        const updateData: Record<string, any> = {
          app_settings: cleanSettings,
          property_settings: propertySettingsMap,
        };

        if (userProfile?.fullName) updateData.full_name = userProfile.fullName;
        if (userProfile?.phone) updateData.phone = userProfile.phone;

        const { error: metaError } = await supabase.auth.updateUser({
          data: updateData,
        });

        if (metaError) {
          console.warn('Could not save app_settings to user_metadata:', metaError.message);
        }
      }
    } catch (userErr) {
      console.warn('Error saving settings to user_metadata:', userErr);
    }
  })();
  syncTasks.push(metaTask);

  // Task B: Persist to app_settings table in Supabase
  const dbTask = (async () => {
    try {
      const { getCurrentUserOrgId } = await import('./propertyService');
      const orgId = await getCurrentUserOrgId();

      const settingId = targetPropertyId
        ? `settings_${targetPropertyId}`
        : orgId
        ? `settings_${orgId}`
        : 'default_settings';

      const cleanCustomTypes = cleanSettings.customUnitTypes.filter(
        (t) => t.key !== '__APATMA_CONFIG__' && t.key !== '__APATMA_META__'
      );

      const typesWithEmbeddedMeta = [
        ...cleanCustomTypes,
        {
          key: '__APATMA_CONFIG__',
          isMeta: true,
          custom_utilities: cleanSettings.customUtilities,
          security_deposits: cleanSettings.securityDeposits,
          deposit_months_by_unit_type: cleanSettings.depositMonthsByUnitType || {},
          deposit_amount_by_unit_type: cleanSettings.depositAmountByUnitType || {},
          custom_deposits_by_unit_type: cleanSettings.customDepositsByUnitType || {},
          payment_methods: cleanSettings.paymentMethods,
          unit_floor_map: cleanSettings.unitFloorMap || {},
        },
      ];

      const dbPayload: Record<string, any> = {
        id: settingId,
        organization_id: orgId || null,
        default_garbage_fee: cleanSettings.defaultGarbageFee,
        default_water_rate: cleanSettings.defaultWaterRate,
        rent_bedsitter: cleanSettings.rentByUnitType.BEDSITTER ?? 0,
        rent_1bd: cleanSettings.rentByUnitType.ONE_BEDROOM ?? 0,
        rent_2bd: cleanSettings.rentByUnitType.TWO_BEDROOM ?? 0,
        rent_3bd: cleanSettings.rentByUnitType.THREE_BEDROOM ?? 0,
        rent_studio: cleanSettings.rentByUnitType.STUDIO ?? 0,
        rent_commercial: cleanSettings.rentByUnitType.COMMERCIAL ?? 0,
        rent_by_unit_type: cleanSettings.rentByUnitType,
        building_floors: cleanSettings.buildingFloors,
        custom_unit_types: typesWithEmbeddedMeta,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase.from('app_settings').upsert([dbPayload]);
      if (error && error.code !== 'PGRST205' && !error.message?.includes('schema cache')) {
        console.warn('Could not save to app_settings table:', error.message);
      }

      // Sync updated payment methods to all existing portal invoices for this property
      if (cleanSettings.paymentMethods && cleanSettings.paymentMethods.length > 0 && targetPropertyId) {
        try {
          const { data: propRow } = await supabase
            .from('properties')
            .select('name')
            .eq('id', targetPropertyId)
            .maybeSingle();

          if (propRow?.name) {
            const defaultPm = cleanSettings.paymentMethods.find((m) => m.isDefault) || cleanSettings.paymentMethods[0];
            const instructions = formatPaymentMethodsText(cleanSettings.paymentMethods);
            const updateData: Record<string, any> = {
              payment_instructions: instructions,
              updated_at: new Date().toISOString(),
            };
            if (defaultPm?.businessNumber) {
              updateData.paybill_number = defaultPm.businessNumber;
            }
            if (defaultPm?.category === 'BANK' && defaultPm.accountNumber) {
              updateData.account_number = defaultPm.accountNumber;
            }
            await supabase
              .from('portal_invoices')
              .update(updateData)
              .ilike('property_name', propRow.name.trim());
          }
        } catch (portalSyncErr) {
          console.warn('Could not sync portal_invoices payment instructions:', portalSyncErr);
        }
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205' && !err?.message?.includes('schema cache')) {
        console.warn('Failed to persist app_settings table to Supabase:', err);
      }
    }
  })();
  syncTasks.push(dbTask);

  // Await cloud operations with a fast-return safety boundary
  await Promise.race([
    Promise.allSettled(syncTasks),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]);

  return cleanSettings;
}
