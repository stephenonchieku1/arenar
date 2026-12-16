'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  DollarSign,
  Calendar,
  Building2,
  Users,
  AlertTriangle,
  Droplets,
  CreditCard,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertCircle,
  Phone,
  MessageSquare,
  Home,
  Trash2,
  Zap,
  PieChart,
  Shield,
  Wifi,
  Car,
  Wrench,
  Smartphone,
  Landmark,
  Wallet,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency, formatUnitTypeFull, formatWhatsAppNumber } from '../../lib/formatters';
import { MONTH_NAMES } from '../../lib/ledgerService';
import { getDefaultRentForUnitType, getEffectiveUtilities, CustomUtility } from '../../lib/settingsService';
import { YearSelector } from '../../components/YearSelector';
import { ExportShareMenu } from '../../components/ExportShareMenu';
import { ExportReportOptions } from '../../lib/exportService';
import { renderAnalyticsChartsToCanvas } from '../../lib/chartCanvasGenerator';
import { buildInvoiceShareUrl } from '../../lib/invoiceLinkService';

// Harmonious, curated color palette for dynamic utilities
const UTILITY_PALETTES = [
  {
    color: '#0284C7', // Sky 600
    strokeColor: '#0284C7',
    twColor: 'text-sky-600 dark:text-sky-400',
    twDot: 'bg-sky-600',
    twBar: 'bg-sky-600',
  },
  {
    color: '#0D9488', // Teal 600
    strokeColor: '#0D9488',
    twColor: 'text-teal-600 dark:text-teal-400',
    twDot: 'bg-teal-600',
    twBar: 'bg-teal-600',
  },
  {
    color: '#64748B', // Slate 500
    strokeColor: '#64748B',
    twColor: 'text-slate-600 dark:text-slate-400',
    twDot: 'bg-slate-500',
    twBar: 'bg-slate-500',
  },
  {
    color: '#2563EB', // Blue 600
    strokeColor: '#2563EB',
    twColor: 'text-blue-600 dark:text-blue-400',
    twDot: 'bg-blue-600',
    twBar: 'bg-blue-600',
  },
  {
    color: '#475569', // Slate 600
    strokeColor: '#475569',
    twColor: 'text-slate-700 dark:text-slate-300',
    twDot: 'bg-slate-600',
    twBar: 'bg-slate-600',
  },
  {
    color: '#0891B2', // Cyan 600
    strokeColor: '#0891B2',
    twColor: 'text-cyan-600 dark:text-cyan-400',
    twDot: 'bg-cyan-600',
    twBar: 'bg-cyan-600',
  },
];

function getUtilityIcon(name: string, type?: string) {
  const n = (name || '').toLowerCase();
  if (n.includes('water') || n.includes('borehole') || n.includes('plumb') || n.includes('meter')) return Droplets;
  if (n.includes('garbage') || n.includes('waste') || n.includes('trash') || n.includes('sanitat') || n.includes('rubbish')) return Trash2;
  if (n.includes('electric') || n.includes('power') || n.includes('token') || n.includes('energy') || n.includes('kplc') || n.includes('generator')) return Zap;
  if (n.includes('security') || n.includes('guard') || n.includes('gate') || n.includes('watch') || n.includes('cctv')) return Shield;
  if (n.includes('wifi') || n.includes('internet') || n.includes('network') || n.includes('fiber') || n.includes('cable') || n.includes('tv')) return Wifi;
  if (n.includes('park') || n.includes('car') || n.includes('garage') || n.includes('vehicle')) return Car;
  if (n.includes('clean') || n.includes('maint') || n.includes('service') || n.includes('repair')) return Wrench;
  return Layers;
}

export default function AnalyticsPage() {
  const { isDark } = useTheme();
  const {
    units,
    tenants,
    properties,
    ledgerRows: rows,
    appSettings,
    loading,
    year,
    setYear,
    activePropertyId,
    setActivePropertyId,
    activePropertyName,
  } = useData();

  // Selected Scope: 'ALL' for Full Year YTD, or 0..11 for specific month
  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>('ALL');

  // Utilities circle chart view mode: 'BILLED' or 'COLLECTED'
  const [utilitiesChartMode, setUtilitiesChartMode] = useState<'BILLED' | 'COLLECTED'>('BILLED');
  const [hoveredUtilityKey, setHoveredUtilityKey] = useState<string | null>(null);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIndex = now.getMonth();

  // -------------------------------------------------------------
  // COMPUTED ANALYTICS DATA PIPELINE
  // -------------------------------------------------------------
  const analytics = useMemo(() => {
    const isFullYear = selectedMonth === 'ALL';
    const activeMonthIndices = isFullYear
      ? Array.from({ length: 12 }, (_, i) => i)
      : [selectedMonth as number];

    // Total units & properties
    const totalUnitsCount = rows.length || units.length || 0;
    const occupiedUnitsCount = rows.filter((r) => r.tenantId && r.tenantName).length;
    const vacantUnitsCount = Math.max(0, totalUnitsCount - occupiedUnitsCount);
    const physicalOccupancyRate = totalUnitsCount > 0 ? (occupiedUnitsCount / totalUnitsCount) * 100 : 0;

    // -------------------------------------------------------------
    // DYNAMIC UTILITIES DISCOVERY (FROM USER CONFIG + BILLS)
    // -------------------------------------------------------------
    const configuredUtils = getEffectiveUtilities(appSettings);
    const dynamicUtilsMap = new Map<
      string,
      {
        id: string;
        name: string;
        type: 'fixed' | 'metered';
        rate: number;
        unit?: string;
        isWater: boolean;
        isGarbage: boolean;
      }
    >();

    configuredUtils.forEach((u) => {
      const normKey = u.id.toLowerCase();
      const isWater = normKey === 'util_water' || u.name.toLowerCase().includes('water');
      const isGarbage = normKey === 'util_garbage' || u.name.toLowerCase().includes('garbage');
      dynamicUtilsMap.set(normKey, {
        id: u.id,
        name: u.name,
        type: u.type,
        rate: Number(u.rate) || 0,
        unit: u.unit || (u.type === 'metered' ? 'm³' : 'month'),
        isWater,
        isGarbage,
      });
    });

    // Discover any additional distinct bill types created by the user in bills
    rows.forEach((row) => {
      row.months.forEach((m) => {
        (m.bills || []).forEach((b) => {
          const bType = (b.bill_type || '').trim();
          const bTypeUpper = bType.toUpperCase();
          if (!bType || bTypeUpper === 'RENT') return;

          let matched = false;
          for (const [key, util] of dynamicUtilsMap.entries()) {
            if (
              key === bType.toLowerCase() ||
              util.name.toLowerCase() === bType.toLowerCase() ||
              (util.isWater && bTypeUpper === 'WATER') ||
              (util.isGarbage && bTypeUpper === 'GARBAGE')
            ) {
              matched = true;
              break;
            }
          }

          if (!matched) {
            const id = `util_${bType.toLowerCase().replace(/\s+/g, '_')}`;
            const name = bType
              .split('_')
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
              .join(' ');
            const isMetered = Number(b.consumption) > 0 || Number(b.current_reading) > 0;
            dynamicUtilsMap.set(id, {
              id,
              name,
              type: isMetered ? 'metered' : 'fixed',
              rate: Number(b.amount) || 0,
              unit: isMetered ? 'units' : 'month',
              isWater: name.toLowerCase().includes('water'),
              isGarbage: name.toLowerCase().includes('garbage'),
            });
          }
        });
      });
    });

    const dynamicUtilsList = Array.from(dynamicUtilsMap.values());

    // Monthly aggregates across all 12 months for trends
    const monthlyTrends = Array.from({ length: 12 }, (_, mIdx) => {
      let billed = 0;
      let collected = 0;
      let rentBilled = 0;
      let rentCollected = 0;
      const utilsBilled: Record<string, number> = {};
      const utilsCollected: Record<string, number> = {};
      const utilsConsumption: Record<string, number> = {};

      dynamicUtilsList.forEach((u) => {
        utilsBilled[u.id] = 0;
        utilsCollected[u.id] = 0;
        utilsConsumption[u.id] = 0;
      });

      rows.forEach((row) => {
        const mData = row.months[mIdx];
        if (mData) {
          const mBilled = Number(mData.billed) || 0;
          const mPaid = Number(mData.paid) || 0;
          billed += mBilled;
          collected += mPaid;

          // Itemized rent in this month
          let uRentB = 0;
          const rowUtilsB: Record<string, number> = {};
          const rowUtilsCons: Record<string, number> = {};
          dynamicUtilsList.forEach((u) => {
            rowUtilsB[u.id] = 0;
            rowUtilsCons[u.id] = 0;
          });

          (mData.bills || []).forEach((b) => {
            const bAmt = Number(b.amount) || 0;
            const bType = (b.bill_type || '').toUpperCase();
            if (bType === 'RENT') {
              uRentB += bAmt;
            } else {
              const matchedUtil = dynamicUtilsList.find(
                (u) =>
                  u.id.toLowerCase() === b.bill_type.toLowerCase() ||
                  u.name.toLowerCase() === b.bill_type.toLowerCase() ||
                  (u.isWater && bType === 'WATER') ||
                  (u.isGarbage && bType === 'GARBAGE') ||
                  (b.description && b.description.toLowerCase().includes(u.name.toLowerCase()))
              );
              if (matchedUtil) {
                rowUtilsB[matchedUtil.id] = (rowUtilsB[matchedUtil.id] || 0) + bAmt;
                if (matchedUtil.isWater || matchedUtil.type === 'metered') {
                  rowUtilsCons[matchedUtil.id] = (rowUtilsCons[matchedUtil.id] || 0) + (Number(b.consumption) || 0);
                }
              }
            }
          });

          // Fallbacks for occupied units if rent/fixed utilities weren't explicitly itemized:
          const isOccupied = row.tenantName && !mData.isBeforeMoveIn && !mData.isAfterMoveOut;
          if (isOccupied && mBilled > 0) {
            if (uRentB === 0) {
              uRentB = Number(row.rentAmount) || 0;
            }
            dynamicUtilsList.forEach((u) => {
              if (rowUtilsB[u.id] === 0) {
                if (u.isGarbage) {
                  rowUtilsB[u.id] = Number(row.garbageAmount) || u.rate || 0;
                } else if (u.type === 'fixed' && u.rate > 0) {
                  rowUtilsB[u.id] = u.rate;
                }
              }
            });
          }

          // Balance / reconcile itemized amounts against total mBilled
          let finalRentB = uRentB;
          const finalUtilsB: Record<string, number> = {};
          dynamicUtilsList.forEach((u) => {
            finalUtilsB[u.id] = rowUtilsB[u.id];
          });

          if (mBilled > 0) {
            const sumUtils = Object.values(finalUtilsB).reduce((acc, v) => acc + v, 0);
            const uBilledTotal = finalRentB + sumUtils;
            if (uBilledTotal > 0 && Math.abs(uBilledTotal - mBilled) > 1) {
              const ratio = mBilled / uBilledTotal;
              finalRentB = Math.round(finalRentB * ratio);
              dynamicUtilsList.forEach((u) => {
                finalUtilsB[u.id] = Math.round(finalUtilsB[u.id] * ratio);
              });
            } else if (uBilledTotal === 0) {
              finalRentB = mBilled;
            }
          } else {
            finalRentB = 0;
            dynamicUtilsList.forEach((u) => {
              finalUtilsB[u.id] = 0;
            });
          }

          // Allocate collections:
          let uRentPaid = 0;
          const uUtilsPaid: Record<string, number> = {};
          dynamicUtilsList.forEach((u) => {
            uUtilsPaid[u.id] = 0;
          });

          // Map payments with explicit bill_id
          const billTypeMap = new Map<string, string>();
          (mData.bills || []).forEach((b) => {
            if (b.id) billTypeMap.set(b.id, (b.bill_type || '').toUpperCase());
          });

          let explicitlyPaid = 0;
          (mData.payments || []).forEach((p) => {
            const pAmt = Number(p.amount) || 0;
            if (p.bill_id && billTypeMap.has(p.bill_id)) {
              const bType = billTypeMap.get(p.bill_id)!;
              if (bType === 'RENT') {
                uRentPaid += pAmt;
                explicitlyPaid += pAmt;
              } else {
                const matchedUtil = dynamicUtilsList.find(
                  (u) =>
                    u.id.toLowerCase() === bType.toLowerCase() ||
                    u.name.toLowerCase() === bType.toLowerCase() ||
                    (u.isWater && bType === 'WATER') ||
                    (u.isGarbage && bType === 'GARBAGE')
                );
                if (matchedUtil) {
                  uUtilsPaid[matchedUtil.id] = (uUtilsPaid[matchedUtil.id] || 0) + pAmt;
                  explicitlyPaid += pAmt;
                }
              }
            }
          });

          const unallocatedPaid = Math.max(0, mPaid - explicitlyPaid);
          if (unallocatedPaid > 0) {
            const sumUtilsB = Object.values(finalUtilsB).reduce((acc, v) => acc + v, 0);
            const sumB = finalRentB + sumUtilsB;
            if (sumB > 0) {
              uRentPaid += (unallocatedPaid * finalRentB) / sumB;
              dynamicUtilsList.forEach((u) => {
                uUtilsPaid[u.id] = (uUtilsPaid[u.id] || 0) + (unallocatedPaid * finalUtilsB[u.id]) / sumB;
              });
            } else {
              uRentPaid += unallocatedPaid;
            }
          }

          rentBilled += finalRentB;
          rentCollected += uRentPaid;

          dynamicUtilsList.forEach((u) => {
            utilsBilled[u.id] = (utilsBilled[u.id] || 0) + finalUtilsB[u.id];
            utilsCollected[u.id] = (utilsCollected[u.id] || 0) + uUtilsPaid[u.id];
            utilsConsumption[u.id] = (utilsConsumption[u.id] || 0) + rowUtilsCons[u.id];
          });
        }
      });

      const efficiency = billed > 0 ? Math.min(100, (collected / billed) * 100) : 0;
      return {
        monthIndex: mIdx,
        monthName: MONTH_NAMES[mIdx],
        billed,
        collected,
        efficiency,
        rentBilled,
        rentCollected,
        utilsBilled,
        utilsCollected,
        utilsConsumption,
      };
    });

    // Scoped metrics based on selectedMonth filter
    let totalBilled = 0;
    let totalCollected = 0;
    let totalRentBilled = 0;
    let totalRentCollected = 0;
    const totalsUtilsBilled: Record<string, number> = {};
    const totalsUtilsCollected: Record<string, number> = {};
    const totalsUtilsConsumption: Record<string, number> = {};

    dynamicUtilsList.forEach((u) => {
      totalsUtilsBilled[u.id] = 0;
      totalsUtilsCollected[u.id] = 0;
      totalsUtilsConsumption[u.id] = 0;
    });

    activeMonthIndices.forEach((mIdx) => {
      const m = monthlyTrends[mIdx];
      totalBilled += m.billed;
      totalCollected += m.collected;
      totalRentBilled += m.rentBilled;
      totalRentCollected += m.rentCollected;
      dynamicUtilsList.forEach((u) => {
        totalsUtilsBilled[u.id] += m.utilsBilled[u.id] || 0;
        totalsUtilsCollected[u.id] += m.utilsCollected[u.id] || 0;
        totalsUtilsConsumption[u.id] += m.utilsConsumption[u.id] || 0;
      });
    });

    // Backward-compatibility references for water & garbage
    const waterUtil = dynamicUtilsList.find((u) => u.isWater);
    const totalWaterBilled = waterUtil ? totalsUtilsBilled[waterUtil.id] || 0 : 0;
    const totalWaterCollected = waterUtil ? totalsUtilsCollected[waterUtil.id] || 0 : 0;
    const totalWaterConsumption = waterUtil ? totalsUtilsConsumption[waterUtil.id] || 0 : 0;

    const garbageUtil = dynamicUtilsList.find((u) => u.isGarbage);
    const totalGarbageBilled = garbageUtil ? totalsUtilsBilled[garbageUtil.id] || 0 : 0;
    const totalGarbageCollected = garbageUtil ? totalsUtilsCollected[garbageUtil.id] || 0 : 0;

    const collectionEfficiency = totalBilled > 0 ? Math.min(100, (totalCollected / totalBilled) * 100) : 0;

    // Tenant deposit map for liability calculation
    const tenantDepositMap = new Map<string, number>();
    (tenants || []).forEach((t) => {
      if (t.id) tenantDepositMap.set(t.id, Number(t.deposit) || 0);
    });

    // Estimated monthly vacancy loss (rent of vacant units)
    const monthlyVacancyLoss = rows
      .filter((r) => !r.tenantName || r.unitStatus === 'VACANT')
      .reduce((sum, r) => sum + (Number(r.rentAmount) || getDefaultRentForUnitType(r.unitType, appSettings) || 15000), 0);

    // Revenue per Available Unit (RevPAU)
    const revPau = totalUnitsCount > 0 ? totalCollected / totalUnitsCount : 0;

    // Arrears & Risk Intelligence
    const delinquentRows: Array<{
      row: typeof rows[0];
      balance: number;
      deposit: number;
      isExposure: boolean;
      exposureAmount: number;
    }> = [];

    let totalCumulativeArrears = 0;
    let totalDepositHeld = 0;
    let totalExposureAmount = 0;
    let countExposureUnits = 0;

    // Debt Aging Buckets
    let arrears0to30 = 0;
    let arrears31to60 = 0;
    let arrears61to90 = 0;
    let arrears90Plus = 0;

    rows.forEach((r) => {
      const deposit = r.tenantId ? tenantDepositMap.get(r.tenantId) || 0 : 0;
      if (r.tenantId) totalDepositHeld += deposit;

      // When viewing Full Year ('ALL'), balance is the unit's net arrears across the entire year (r.totalBalance)
      // When viewing a specific month (0..11), balance is that month's unpaid balance (r.months[selectedMonth].balance)
      const balance = isFullYear
        ? (Number(r.totalBalance) || 0)
        : (r.months[selectedMonth as number]?.balance || 0);

      if (balance > 0) {
        totalCumulativeArrears += balance;
        const isExposure = balance > deposit;
        const exposureAmount = isExposure ? balance - deposit : 0;
        if (isExposure) {
          countExposureUnits++;
          totalExposureAmount += exposureAmount;
        }

        delinquentRows.push({
          row: r,
          balance,
          deposit,
          isExposure,
          exposureAmount,
        });
      }

      // Debt Aging Breakdown:
      if (isFullYear) {
        // Distribute each unpaid month according to its age relative to currentMonthIndex
        r.months.forEach((m) => {
          if (m.balance > 0) {
            let monthsAgo = 0;
            if (year < currentYear) {
              monthsAgo = 99; // Past year unpaid months are 90+ days overdue
            } else if (year > currentYear) {
              monthsAgo = 0; // Future year
            } else {
              monthsAgo = currentMonthIndex - m.monthIndex;
            }

            if (monthsAgo <= 0) arrears0to30 += m.balance;
            else if (monthsAgo === 1) arrears31to60 += m.balance;
            else if (monthsAgo === 2) arrears61to90 += m.balance;
            else arrears90Plus += m.balance;
          }
        });
      } else if (balance > 0) {
        let monthsAgo = 0;
        if (year < currentYear) {
          monthsAgo = 99;
        } else if (year > currentYear) {
          monthsAgo = 0;
        } else {
          monthsAgo = currentMonthIndex - (selectedMonth as number);
        }

        if (monthsAgo <= 0) arrears0to30 += balance;
        else if (monthsAgo === 1) arrears31to60 += balance;
        else if (monthsAgo === 2) arrears61to90 += balance;
        else arrears90Plus += balance;
      }
    });

    delinquentRows.sort((a, b) => b.balance - a.balance);

    // Tenant Payment Reliability Tiering (Tier A to D)
    let tierA = 0; // Prompt: paid on or before 5th
    let tierB = 0; // Reliable: paid 6th - 10th
    let tierC = 0; // Follow-up: paid 11th - 20th
    let tierD = 0; // Chronic / Overdue

    // Payment Velocity Day Buckets
    const paymentDayDistribution = {
      'Days 1-5': 0,
      'Days 6-10': 0,
      'Days 11-15': 0,
      'Days 16-20': 0,
      'Days 21-31': 0,
    };

    // Payment Methods & Channels distribution
    const paymentChannels = {
      mpesa: { amount: 0, count: 0 },
      bank: { amount: 0, count: 0 },
      cash: { amount: 0, count: 0 },
      cheque: { amount: 0, count: 0 },
      other: { amount: 0, count: 0 },
    };

    const paymentMethods = {
      'M-Pesa': 0,
      'Bank Transfer': 0,
      Cash: 0,
      Cheque: 0,
      Other: 0,
    };

    rows.forEach((r) => {
      let paidEarly = false;
      let hasLate = false;

      activeMonthIndices.forEach((mIdx) => {
        const m = r.months[mIdx];
        if (m && m.payments) {
          m.payments.forEach((p) => {
            const pAmt = Number(p.amount) || 0;
            const pMethod = (p.payment_method || '').toUpperCase();
            if (pMethod.includes('MPESA') || pMethod.includes('M-PESA') || pMethod.includes('MOBILE') || pMethod.includes('PAYBILL') || pMethod.includes('TILL')) {
              paymentMethods['M-Pesa'] += pAmt;
              paymentChannels.mpesa.amount += pAmt;
              paymentChannels.mpesa.count += 1;
            } else if (pMethod.includes('BANK') || pMethod.includes('TRANSFER') || pMethod.includes('EFT') || pMethod.includes('RTGS')) {
              paymentMethods['Bank Transfer'] += pAmt;
              paymentChannels.bank.amount += pAmt;
              paymentChannels.bank.count += 1;
            } else if (pMethod.includes('CASH')) {
              paymentMethods['Cash'] += pAmt;
              paymentChannels.cash.amount += pAmt;
              paymentChannels.cash.count += 1;
            } else if (pMethod.includes('CHEQUE')) {
              paymentMethods['Cheque'] += pAmt;
              paymentChannels.cheque.amount += pAmt;
              paymentChannels.cheque.count += 1;
            } else {
              paymentMethods['Other'] += pAmt;
              paymentChannels.other.amount += pAmt;
              paymentChannels.other.count += 1;
            }

            if (p.payment_date) {
              const day = new Date(p.payment_date).getDate();
              if (day <= 5) {
                paymentDayDistribution['Days 1-5'] += pAmt;
                paidEarly = true;
              } else if (day <= 10) {
                paymentDayDistribution['Days 6-10'] += pAmt;
              } else if (day <= 15) {
                paymentDayDistribution['Days 11-15'] += pAmt;
                hasLate = true;
              } else if (day <= 20) {
                paymentDayDistribution['Days 16-20'] += pAmt;
                hasLate = true;
              } else {
                paymentDayDistribution['Days 21-31'] += pAmt;
                hasLate = true;
              }
            }
          });
        }
      });

      if (r.tenantId) {
        if (r.totalBalance > 0) tierD++;
        else if (paidEarly && !hasLate) tierA++;
        else if (!hasLate) tierB++;
        else tierC++;
      }
    });

    // Water Consumers Leaderboard & Anomaly Detection
    const waterUnitStats: Array<{
      unitNumber: string;
      tenantName: string;
      consumption: number;
      billed: number;
      rate: number;
      isSpike: boolean;
    }> = [];

    const targetWaterMonth = isFullYear ? Math.min(11, currentMonthIndex) : (selectedMonth as number);
    rows.forEach((r) => {
      const m = r.months[targetWaterMonth];
      if (m && m.bills) {
        const wBill = m.bills.find((b) => b.bill_type === 'WATER');
        if (wBill) {
          const cons = Number(wBill.consumption) || 0;
          const amt = Number(wBill.amount) || 0;
          const rate = Number(wBill.rate) || 150;
          waterUnitStats.push({
            unitNumber: r.unitNumber,
            tenantName: r.tenantName || 'Unallocated',
            consumption: cons,
            billed: amt,
            rate,
            isSpike: cons > 15,
          });
        }
      }
    });

    waterUnitStats.sort((a, b) => b.consumption - a.consumption);
    const topWaterConsumers = waterUnitStats.slice(0, 5);
    const averageWaterPerUnit =
      occupiedUnitsCount > 0 ? (totalWaterConsumption / occupiedUnitsCount).toFixed(1) : '0';

    // Unit Type Breakdown
    const unitTypeMap = new Map<
      string,
      { count: number; occupied: number; totalRent: number; collected: number }
    >();

    rows.forEach((r) => {
      const typeKey = r.unitType || 'STANDARD';
      const existing = unitTypeMap.get(typeKey) || { count: 0, occupied: 0, totalRent: 0, collected: 0 };
      existing.count += 1;
      if (r.tenantName) existing.occupied += 1;
      existing.totalRent += Number(r.rentAmount) || 0;

      activeMonthIndices.forEach((mIdx) => {
        existing.collected += r.months[mIdx]?.paid || 0;
      });

      unitTypeMap.set(typeKey, existing);
    });

    const unitTypeBreakdown = Array.from(unitTypeMap.entries()).map(([type, data]) => ({
      type: formatUnitTypeFull(type),
      totalUnits: data.count,
      occupiedUnits: data.occupied,
      occupancyRate: data.count > 0 ? (data.occupied / data.count) * 100 : 0,
      averageRent: data.count > 0 ? data.totalRent / data.count : 0,
      totalCollected: data.collected,
    }));

    // Forecasted Inflow for Next Month
    const activeBaseRents = rows
      .filter((r) => r.tenantId && r.tenantName)
      .reduce((sum, r) => sum + (Number(r.rentAmount) || 0), 0);
    const activeGarbageFees = rows
      .filter((r) => r.tenantId && r.tenantName)
      .reduce((sum, r) => sum + (Number(r.garbageAmount) || 200), 0);
    const avgMonthlyWaterEstimate = totalWaterBilled / Math.max(1, activeMonthIndices.length);
    const forecastedInflow = activeBaseRents + activeGarbageFees + avgMonthlyWaterEstimate;

    const rentCategory = {
      key: 'rent',
      label: 'Rent Income',
      icon: Home,
      billed: totalRentBilled,
      collected: totalRentCollected,
      color: '#7C3AED', // Purple / Violet 600
      strokeColor: '#7C3AED',
      twColor: 'text-purple-600 dark:text-purple-400',
      twDot: 'bg-purple-600 dark:bg-purple-500',
      twBar: 'bg-purple-600 dark:bg-purple-500',
      extraText: null,
    };

    const utilityCategoriesList = dynamicUtilsList.map((u, idx) => {
      const palette = UTILITY_PALETTES[idx % UTILITY_PALETTES.length];
      const icon = getUtilityIcon(u.name, u.type);
      const bAmt = totalsUtilsBilled[u.id] || 0;
      const cAmt = totalsUtilsCollected[u.id] || 0;
      const cons = totalsUtilsConsumption[u.id] || 0;

      return {
        key: u.id,
        label: u.name,
        icon,
        billed: bAmt,
        collected: cAmt,
        consumption: cons,
        unit: u.unit,
        color: palette.color,
        strokeColor: palette.strokeColor,
        twColor: palette.twColor,
        twDot: palette.twDot,
        twBar: palette.twBar,
        extraText: u.isWater && cons > 0 ? `${cons.toLocaleString()} m³` : null,
      };
    });

    const allCategories = [rentCategory, ...utilityCategoriesList];
    const totalUtilitiesBilled = Math.max(0, totalBilled - totalRentBilled);
    const totalUtilitiesCollected = Math.max(0, totalCollected - totalRentCollected);

    return {
      totalUnitsCount,
      occupiedUnitsCount,
      vacantUnitsCount,
      physicalOccupancyRate,
      monthlyTrends,
      totalBilled,
      totalCollected,
      collectionEfficiency,
      monthlyVacancyLoss,
      revPau,
      totalCumulativeArrears,
      totalDepositHeld,
      countExposureUnits,
      totalExposureAmount,
      totalDelinquentUnits: delinquentRows.length,
      delinquentRows: delinquentRows.slice(0, 6),
      arrearsBuckets: {
        '0-30 Days': arrears0to30,
        '31-60 Days': arrears31to60,
        '61-90 Days': arrears61to90,
        '90+ Days': arrears90Plus,
      },
      tenantTiers: { tierA, tierB, tierC, tierD },
      paymentDayDistribution,
      paymentMethods,
      paymentChannels: {
        mpesa: paymentChannels.mpesa,
        bank: paymentChannels.bank,
        cash: {
          amount: paymentChannels.cash.amount + paymentChannels.cheque.amount + paymentChannels.other.amount,
          count: paymentChannels.cash.count + paymentChannels.cheque.count + paymentChannels.other.count,
        },
        totalCount:
          paymentChannels.mpesa.count +
          paymentChannels.bank.count +
          paymentChannels.cash.count +
          paymentChannels.cheque.count +
          paymentChannels.other.count,
        digitalPct:
          totalCollected > 0
            ? ((paymentChannels.mpesa.amount + paymentChannels.bank.amount) / totalCollected) * 100
            : 0,
      },
      topWaterConsumers,
      averageWaterPerUnit,
      unitTypeBreakdown,
      forecastedInflow,
      revenueShares: {
        rent: totalRentBilled,
        water: totalWaterBilled,
        garbage: totalGarbageBilled,
        other: 0,
      },
      rentCategory,
      utilityCategoriesList,
      allCategories,
      totalRentBilled,
      totalRentCollected,
      totalUtilitiesBilled,
      totalUtilitiesCollected,
      utilitiesBreakdown: {
        rent: rentCategory,
        totalBilled,
        totalCollected,
        utilitiesBilled: totalUtilitiesBilled,
        utilitiesCollected: totalUtilitiesCollected,
        allCategories,
      },
    };
  }, [rows, units, tenants, selectedMonth, currentMonthIndex, appSettings]);

  // Max value for dual bar chart normalization
  const maxBarValue = useMemo(() => {
    let max = 1;
    analytics.monthlyTrends.forEach((m) => {
      if (m.billed > max) max = m.billed;
      if (m.collected > max) max = m.collected;
    });
    return max;
  }, [analytics.monthlyTrends]);

  // Universal Export & Share Options for Analytics & Financial Performance
  const analyticsExportOptions: ExportReportOptions = useMemo(() => {
    const propertyObj = properties.find((p) => p.id === activePropertyId);
    const propName = activePropertyId === 'ALL' || !propertyObj ? 'All Properties' : propertyObj.name;
    const scopeLabel = selectedMonth === 'ALL' ? `Full Year ${year}` : `${MONTH_NAMES[selectedMonth as number]} ${year}`;

    // Executive Summary Metrics for Export Headers
    const summaryCards = [
      {
        label: 'Total Invoiced',
        value: formatCurrency(analytics.totalBilled),
        highlight: true,
      },
      {
        label: 'Total Collected',
        value: formatCurrency(analytics.totalCollected),
      },
      {
        label: 'Collection Rate',
        value: `${analytics.collectionEfficiency.toFixed(1)}%`,
      },
      {
        label: 'Occupancy Rate',
        value: `${analytics.physicalOccupancyRate.toFixed(1)}% (${analytics.occupiedUnitsCount}/${analytics.totalUnitsCount} Units)`,
      },
      {
        label: 'Outstanding Arrears',
        value: formatCurrency(analytics.totalCumulativeArrears),
      },
    ];

    const getChartExport = async () => {
      return await renderAnalyticsChartsToCanvas({
        title: `${propName} - Financial Analytics & Revenue Report`,
        propertyName: propName,
        scopeLabel,
        year,
        totalBilled: analytics.totalBilled,
        totalCollected: analytics.totalCollected,
        collectionEfficiency: analytics.collectionEfficiency,
        physicalOccupancyRate: analytics.physicalOccupancyRate,
        occupiedUnitsCount: analytics.occupiedUnitsCount,
        totalUnitsCount: analytics.totalUnitsCount,
        totalCumulativeArrears: analytics.totalCumulativeArrears,
        monthlyTrends: analytics.monthlyTrends,
        categories: analytics.allCategories,
      });
    };

    if (selectedMonth === 'ALL') {
      // 12-Month Historical Trend Data
      return {
        title: `${propName} - Financial Analytics & Revenue Report`,
        subtitle: `Scope: ${scopeLabel} • Generated on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`,
        filename: `Financial_Analytics_${propName.replace(/\s+/g, '_')}_${year}`,
        propertyName: propName,
        dateRange: scopeLabel,
        summaryCards,
        columns: [
          { header: 'Month', accessor: (d: any) => `${d.monthName} ${year}`, align: 'left', width: '100px' },
          { header: 'Total Invoiced', accessor: (d: any) => formatCurrency(d.billed), align: 'right', width: '120px' },
          { header: 'Rent Income', accessor: (d: any) => formatCurrency(d.rentCollected), align: 'right', width: '110px' },
          { header: 'Utilities Collected', accessor: (d: any) => formatCurrency(d.utilitiesCollected), align: 'right', width: '130px' },
          { header: 'Total Collected', accessor: (d: any) => formatCurrency(d.collected), align: 'right', width: '120px' },
          { header: 'Collection Rate', accessor: (d: any) => `${d.collectionRate.toFixed(1)}%`, align: 'center', width: '110px' },
        ],
        data: analytics.monthlyTrends,
        additionalSections: [
          {
            title: 'REVENUE & UTILITIES BREAKDOWN',
            subtitle: `Total Billed: ${formatCurrency(analytics.totalBilled)} • Total Collected: ${formatCurrency(analytics.totalCollected)}`,
            columns: [
              { header: 'Income Channel / Utility', accessor: (d: any) => d.label, align: 'left' },
              { header: 'Invoiced Amount', accessor: (d: any) => formatCurrency(d.billed), align: 'right' },
              { header: 'Collected Amount', accessor: (d: any) => formatCurrency(d.collected), align: 'right' },
              {
                header: 'Collection Rate',
                accessor: (d: any) => (d.billed > 0 ? `${((d.collected / d.billed) * 100).toFixed(1)}%` : '0.0%'),
                align: 'center',
              },
              {
                header: 'Share of Total',
                accessor: (d: any) =>
                  analytics.totalBilled > 0 ? `${((d.billed / analytics.totalBilled) * 100).toFixed(1)}%` : '0.0%',
                align: 'center',
              },
            ],
            data: analytics.allCategories,
          },
          ...(analytics.delinquentRows.length > 0
            ? [
                {
                  title: 'HIGHEST OUTSTANDING BALANCES',
                  subtitle: `Total Cumulative Arrears: ${formatCurrency(analytics.totalCumulativeArrears)}`,
                  columns: [
                    { header: 'Unit', accessor: (d: any) => d.unitNumber, align: 'left' },
                    { header: 'Tenant Name', accessor: (d: any) => d.tenantName || 'Unallocated', align: 'left' },
                    { header: 'Outstanding Balance', accessor: (d: any) => formatCurrency(d.totalBalance), align: 'right' },
                    { header: 'Deposit Held', accessor: (d: any) => formatCurrency(d.depositHeld), align: 'right' },
                  ],
                  data: analytics.delinquentRows,
                },
              ]
            : []),
        ],
        getChartExport,
      };
    } else {
      // Single Month Breakdown by Income Channel
      return {
        title: `${propName} - Monthly Income & Utilities Report`,
        subtitle: `Scope: ${scopeLabel} • Generated on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`,
        filename: `Monthly_Analytics_${propName.replace(/\s+/g, '_')}_${MONTH_NAMES[selectedMonth as number]}_${year}`,
        propertyName: propName,
        dateRange: scopeLabel,
        summaryCards,
        columns: [
          { header: 'Income Channel / Utility', accessor: (d: any) => d.label, align: 'left', width: '160px' },
          { header: 'Invoiced Amount', accessor: (d: any) => formatCurrency(d.billed), align: 'right', width: '120px' },
          { header: 'Collected Amount', accessor: (d: any) => formatCurrency(d.collected), align: 'right', width: '120px' },
          {
            header: 'Collection Rate',
            accessor: (d: any) => `${d.billed > 0 ? ((d.collected / d.billed) * 100).toFixed(1) : 0}%`,
            align: 'center',
            width: '110px',
          },
          { header: 'Consumption / Details', accessor: (d: any) => d.extraText || '-', align: 'left', width: '130px' },
        ],
        data: analytics.allCategories,
        additionalSections: [
          {
            title: `ANNUAL MONTHLY COLLECTIONS TREND (${year})`,
            subtitle: `12-Month Historical Invoiced vs Collected`,
            columns: [
              { header: 'Month', accessor: (d: any) => `${d.monthName} ${year}`, align: 'left' },
              { header: 'Total Invoiced', accessor: (d: any) => formatCurrency(d.billed), align: 'right' },
              { header: 'Total Collected', accessor: (d: any) => formatCurrency(d.collected), align: 'right' },
              { header: 'Collection Rate', accessor: (d: any) => `${d.collectionRate.toFixed(1)}%`, align: 'center' },
            ],
            data: analytics.monthlyTrends,
          },
        ],
        getChartExport,
      };
    }
  }, [
    activePropertyId,
    properties,
    selectedMonth,
    year,
    analytics.totalBilled,
    analytics.totalCollected,
    analytics.collectionEfficiency,
    analytics.physicalOccupancyRate,
    analytics.occupiedUnitsCount,
    analytics.totalUnitsCount,
    analytics.totalCumulativeArrears,
    analytics.monthlyTrends,
    analytics.allCategories,
    analytics.delinquentRows,
  ]);

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors pb-16">
      <main className="w-full px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Top Control Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-wide text-slate-900 dark:text-white">
              Financial Analytics
            </h1>
            <p suppressHydrationWarning className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Comprehensive collections, revenue distribution, and occupancy insights for {activePropertyName}
            </p>
          </div>

          {/* Scope Selectors & Actions */}
          <div className="flex items-center flex-wrap gap-2.5">
            {/* Year Selector */}
            <YearSelector year={year} onChange={setYear} size="sm" />

            {/* Scope Selector: YTD or Month with calendar icon and chevron */}
            <div className="relative inline-flex items-center">
              <Calendar className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                className="appearance-none pl-8.5 pr-8 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-white dark:bg-slate-900/90 border-[1.5px] border-[#586c87] dark:border-slate-500 text-[#586c87] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#586c87]/20 cursor-pointer transition-all"
              >
                <option value="ALL">Full Year {year} (YTD)</option>
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m} {year}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>

            {/* Property Selector with chevron safely padded within */}
            {properties.length > 1 && (
              <div className="relative inline-flex items-center">
                <select
                  value={activePropertyId}
                  onChange={(e) => setActivePropertyId(e.target.value)}
                  className="appearance-none pl-3.5 pr-8 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-white dark:bg-slate-900/90 border-[1.5px] border-[#586c87] dark:border-slate-500 text-[#586c87] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#586c87]/20 cursor-pointer transition-all max-w-[200px] truncate"
                >
                  <option value="ALL">All Properties</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            )}

            {/* Universal Export Menu */}
            <ExportShareMenu
              options={analyticsExportOptions}
              label="EXPORT"
              variant="outline"
              size="sm"
            />
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* EXECUTIVE KPI CARDS */}
        {/* ----------------------------------------------------------------- */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {/* Card 1: Total Collected */}
          <div className="relative overflow-hidden bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
            <div className="absolute top-0 inset-x-0 h-1 bg-emerald-500" />
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Collected
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80 flex items-center justify-center shrink-0 shadow-2xs">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
                {formatCurrency(analytics.totalCollected)}
              </div>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Inflow Rate</span>
              <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                <TrendingUp className="w-3 h-3" />
                {analytics.collectionEfficiency.toFixed(1)}%
              </span>
            </div>
          </div>

          {/* Card 2: Total Invoiced */}
          <div className="relative overflow-hidden bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
            <div className="absolute top-0 inset-x-0 h-1 bg-sky-500" />
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Invoiced
                </span>
                <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400 border border-sky-200/80 dark:border-sky-800/80 flex items-center justify-center shrink-0 shadow-2xs">
                  <CreditCard className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
                {formatCurrency(analytics.totalBilled)}
              </div>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Scope</span>
              <span className="font-bold text-sky-600 dark:text-sky-400">
                Rent & Utilities
              </span>
            </div>
          </div>

          {/* Card 3: Total Arrears */}
          <div className="relative overflow-hidden bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
            <div
              className={`absolute top-0 inset-x-0 h-1 ${
                analytics.totalCumulativeArrears > 0 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Arrears
                </span>
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                    analytics.totalCumulativeArrears > 0
                      ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/80'
                      : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80'
                  }`}
                >
                  {analytics.totalCumulativeArrears > 0 ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                </div>
              </div>
              <div
                className={`text-2xl font-black tracking-tight mt-1 ${
                  analytics.totalCumulativeArrears > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatCurrency(analytics.totalCumulativeArrears)}
              </div>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Pending Units</span>
              <span
                className={`font-bold ${
                  analytics.totalDelinquentUnits > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {analytics.totalDelinquentUnits > 0
                  ? `${analytics.totalDelinquentUnits} units`
                  : '0 units (Clean)'}
              </span>
            </div>
          </div>

          {/* Card 4: Occupancy Rate */}
          <div className="relative overflow-hidden bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
            <div className="absolute top-0 inset-x-0 h-1 bg-purple-500" />
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Occupancy Rate
                </span>
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400 border border-purple-200/80 dark:border-purple-800/80 flex items-center justify-center shrink-0 shadow-2xs">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
                {analytics.physicalOccupancyRate.toFixed(1)}%
              </div>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Units</span>
                <span className="font-bold text-purple-600 dark:text-purple-400">
                  {analytics.occupiedUnitsCount} of {analytics.totalUnitsCount} Occupied
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, Math.max(0, analytics.physicalOccupancyRate))}%` }}
                  className="h-full rounded-full bg-purple-600 dark:bg-purple-500 transition-all duration-500"
                />
              </div>
            </div>
          </div>

          {/* Card 5: Monthly Vacancy Loss */}
          <div className="relative overflow-hidden bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
            <div
              className={`absolute top-0 inset-x-0 h-1 ${
                analytics.monthlyVacancyLoss > 0 ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
            />
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Vacancy Loss
                </span>
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                    analytics.monthlyVacancyLoss > 0
                      ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200/80 dark:border-rose-900/60'
                      : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80'
                  }`}
                >
                  <Home className="w-4 h-4" />
                </div>
              </div>
              <div
                className={`text-2xl font-black tracking-tight mt-1 ${
                  analytics.monthlyVacancyLoss > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatCurrency(analytics.monthlyVacancyLoss)}
              </div>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Unoccupied</span>
              <span
                className={`font-bold ${
                  analytics.vacantUnitsCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {analytics.vacantUnitsCount > 0
                  ? `${analytics.vacantUnitsCount} doors empty`
                  : '0 vacant (Full)'}
              </span>
            </div>
          </div>

          {/* Card 6: Deposits Held */}
          <div className="relative overflow-hidden bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
            <div className="absolute top-0 inset-x-0 h-1 bg-teal-500" />
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Deposits Held
                </span>
                <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400 border border-teal-200/80 dark:border-teal-800/80 flex items-center justify-center shrink-0 shadow-2xs">
                  <ShieldAlert className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
                {formatCurrency(analytics.totalDepositHeld)}
              </div>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Coverage</span>
              <span
                className={`font-bold ${
                  analytics.countExposureUnits > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-teal-600 dark:text-teal-400'
                }`}
              >
                {analytics.countExposureUnits > 0
                  ? `${analytics.countExposureUnits} exposed`
                  : '100% Covered'}
              </span>
            </div>
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* ROW 1: MONTHLY INFLOW & BILLING TREND + REVENUE BREAKDOWN */}
        {/* ----------------------------------------------------------------- */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Dual Bar Trend Chart */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm sm:text-base font-black uppercase tracking-wide text-slate-900 dark:text-white">
                  Monthly Collections & Invoices ({year})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Comparison of amounts invoiced and payments collected each month
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-semibold">
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded-sm bg-slate-200 dark:bg-slate-700" />
                  <span className="text-slate-600 dark:text-slate-400">Invoiced</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded-sm bg-sky-600 dark:bg-sky-500" />
                  <span className="text-slate-600 dark:text-slate-400">Collected</span>
                </div>
              </div>
            </div>

            {/* Chart */}
            <div className="pt-4">
              <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 h-56 items-end pb-6 border-b border-slate-100 dark:border-slate-800">
                {analytics.monthlyTrends.map((m) => {
                  const billedHeightPct = maxBarValue > 0 ? (m.billed / maxBarValue) * 100 : 0;
                  const collectedHeightPct = maxBarValue > 0 ? (m.collected / maxBarValue) * 100 : 0;
                  const isCurrent = m.monthIndex === currentMonthIndex && year === currentYear;

                  return (
                    <div
                      key={m.monthIndex}
                      className="group flex flex-col items-center h-full justify-end relative cursor-pointer"
                    >
                      {/* Tooltip on Hover */}
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full mb-2 bg-slate-900 dark:bg-slate-800 text-white p-2.5 rounded-lg text-xs pointer-events-none z-20 whitespace-nowrap shadow-xl space-y-1 border border-slate-700">
                        <div className="font-bold text-slate-100">
                          {m.monthName} {year}
                        </div>
                        <div className="text-slate-400">Invoiced: <span className="font-mono text-white">{formatCurrency(m.billed)}</span></div>
                        <div className="text-slate-400">Collected: <span className="font-mono text-sky-400 font-bold">{formatCurrency(m.collected)}</span></div>
                        <div className="text-slate-400">
                          Collection Rate: <span className="font-bold text-white">{m.efficiency.toFixed(1)}%</span>
                        </div>
                      </div>

                      {/* Efficiency Tag above bars */}
                      {m.billed > 0 && (
                        <span className="text-[10px] font-bold text-slate-400 mb-1">
                          {m.efficiency.toFixed(0)}%
                        </span>
                      )}

                      {/* Bars Container */}
                      <div className="w-full flex items-end justify-center gap-1.5 h-44">
                        {/* Billed Bar */}
                        <div
                          style={{ height: `${Math.max(4, billedHeightPct)}%` }}
                          className="w-1/2 rounded-t-sm bg-slate-200 dark:bg-slate-700/80 transition-all group-hover:bg-slate-300 dark:group-hover:bg-slate-600"
                        />
                        {/* Collected Bar: Unified single color to eliminate confusion */}
                        <div
                          style={{ height: `${Math.max(4, collectedHeightPct)}%` }}
                          className="w-1/2 rounded-t-sm bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 transition-all"
                        />
                      </div>

                      {/* Month Label */}
                      <span
                        className={`text-[10px] font-bold mt-2 uppercase ${
                          isCurrent
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {m.monthName}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Revenue Stream Breakdown */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 flex flex-col">
            <div>
              <h2 className="text-sm sm:text-base font-black uppercase tracking-wide text-slate-900 dark:text-white">
                Revenue Sources
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Billing breakdown across rent and utility channels
              </p>
            </div>

            {/* Progress Bars for Streams */}
            <div className="space-y-3.5 pt-1">
              {analytics.allCategories.map((cat) => {
                const share =
                  analytics.totalBilled > 0
                    ? (cat.billed / analytics.totalBilled) * 100
                    : 0;
                return (
                  <div key={cat.key} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-slate-700 dark:text-slate-300">{cat.label}</span>
                      <span className="text-slate-900 dark:text-white">
                        {formatCurrency(cat.billed)}{' '}
                        <span className="text-slate-400 font-normal">({share.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, Math.max(0, share))}%` }}
                        className={`h-full rounded-full ${cat.twBar}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* ROW 2: DEBT SCHEDULE & TOP BALANCES */}
        {/* ----------------------------------------------------------------- */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Utilities & Rent Distribution Circle Chart */}
          {(() => {
            const isBilledMode = utilitiesChartMode === 'BILLED';
            const activeTotal = isBilledMode ? analytics.totalBilled : analytics.totalCollected;
            const rentVal = isBilledMode ? analytics.rentCategory.billed : analytics.rentCategory.collected;
            const allUtilitiesVal = isBilledMode ? analytics.totalUtilitiesBilled : analytics.totalUtilitiesCollected;

            const rentPct = activeTotal > 0 ? (rentVal / activeTotal) * 100 : 0;
            const utilPct = activeTotal > 0 ? (allUtilitiesVal / activeTotal) * 100 : 0;

            const categoryItems = analytics.allCategories.map((cat) => {
              const val = isBilledMode ? cat.billed : cat.collected;
              const otherVal = isBilledMode ? cat.collected : cat.billed;
              const pct = activeTotal > 0 ? (val / activeTotal) * 100 : 0;
              return {
                ...cat,
                val,
                otherVal,
                pct,
              };
            });

            // Donut chart stroke calculations: radius 46, circumference 2 * pi * 46 = 289.0265
            const C = 289.0265;
            let currentOffset = 0;
            const segments = categoryItems.map((cat) => {
              const share = activeTotal > 0 ? cat.val / activeTotal : 0;
              const strokeLength = share * C;
              const gap = categoryItems.filter((c) => c.val > 0).length > 1 && strokeLength > 4 ? 2 : 0;
              const dashArray = `${Math.max(0, strokeLength - gap)} ${C - Math.max(0, strokeLength - gap)}`;
              const dashOffset = -currentOffset;
              currentOffset += strokeLength;

              return {
                ...cat,
                share,
                dashArray,
                dashOffset,
              };
            });

            const hoveredCategory = hoveredUtilityKey
              ? categoryItems.find((c) => c.key === hoveredUtilityKey) || null
              : null;

            return (
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
                {/* Header with Title and Mode Switcher */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border border-purple-200/80 dark:border-purple-900/60 flex items-center justify-center shrink-0">
                      <PieChart className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-black uppercase tracking-wide text-slate-900 dark:text-white">
                        Utilities & Rent Distribution
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Separation of rent income vs metered & fixed user utilities
                      </p>
                    </div>
                  </div>

                  {/* Mode Segmented Toggle (Export Design) */}
                  <div className="flex items-center bg-white dark:bg-slate-900/90 p-1 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 shadow-2xs text-xs font-bold uppercase tracking-wider self-start sm:self-auto">
                    <button
                      id="toggle-utilities-invoiced"
                      type="button"
                      onClick={() => setUtilitiesChartMode('BILLED')}
                      className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        isBilledMode
                          ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                          : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Invoiced
                    </button>
                    <button
                      id="toggle-utilities-collected"
                      type="button"
                      onClick={() => setUtilitiesChartMode('COLLECTED')}
                      className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        !isBilledMode
                          ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-xs'
                          : 'text-[#586c87] dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Collected
                    </button>
                  </div>
                </div>

                {/* Enlarged Donut Chart + Clean Interactive Legend Overview */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center pt-2">
                  {/* Circle SVG */}
                  <div className="sm:col-span-5 flex justify-center">
                    <div className="relative w-52 h-52 sm:w-60 sm:h-60 lg:w-64 lg:h-64 flex items-center justify-center shrink-0">
                      <svg
                        viewBox="0 0 120 120"
                        className="w-full h-full transform -rotate-90 filter drop-shadow-xs"
                      >
                        {/* Background track circle */}
                        <circle
                          cx="60"
                          cy="60"
                          r="46"
                          fill="none"
                          stroke="currentColor"
                          className="text-slate-100 dark:text-slate-800"
                          strokeWidth="10"
                        />

                        {/* Dynamic Slices */}
                        {activeTotal > 0 &&
                          segments.map((seg) => {
                            if (seg.val <= 0) return null;
                            const isHovered = hoveredUtilityKey === seg.key;
                            const isMuted = hoveredUtilityKey !== null && !isHovered;

                            return (
                              <circle
                                key={seg.key}
                                cx="60"
                                cy="60"
                                r="46"
                                fill="none"
                                stroke={seg.strokeColor}
                                strokeWidth={isHovered ? 13 : 10}
                                strokeDasharray={seg.dashArray}
                                strokeDashoffset={seg.dashOffset}
                                strokeLinecap="butt"
                                className={`transition-all duration-200 cursor-pointer ${
                                  isMuted ? 'opacity-30' : 'opacity-100'
                                }`}
                                onMouseEnter={() => setHoveredUtilityKey(seg.key)}
                                onMouseLeave={() => setHoveredUtilityKey(null)}
                              />
                            );
                          })}
                      </svg>

                      {/* Center Display */}
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
                        <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 truncate max-w-[145px]">
                          {hoveredCategory
                            ? hoveredCategory.label
                            : isBilledMode
                            ? 'Total Invoiced'
                            : 'Total Cash'}
                        </span>
                        <span className="text-base sm:text-lg lg:text-xl font-black text-slate-900 dark:text-white tracking-tight mt-0.5">
                          {formatCurrency(hoveredCategory ? hoveredCategory.val : activeTotal)}
                        </span>
                        <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 max-w-[145px] leading-tight text-center">
                          {hoveredCategory
                            ? `${hoveredCategory.pct.toFixed(1)}% share`
                            : `${rentPct.toFixed(0)}% Rent · ${utilPct.toFixed(0)}% Utils`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Clean Side Overview & Interactive Legend */}
                  <div className="sm:col-span-7 flex flex-col justify-between space-y-3">
                    {/* Scope & Mode Status Bar */}
                    <div className="flex items-center justify-between text-xs px-1 text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>Scope:</span>
                        <strong className="text-slate-700 dark:text-slate-200">
                          {selectedMonth === 'ALL'
                            ? `Full Year ${year}`
                            : `${MONTH_NAMES[selectedMonth as number]} ${year}`}
                        </strong>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${isBilledMode ? 'bg-slate-700 dark:bg-slate-300' : 'bg-sky-600'}`} />
                        <span>Mode:</span>
                        <strong className="text-slate-700 dark:text-slate-200">
                          {isBilledMode ? 'Invoiced Amount' : 'Collected Cash'}
                        </strong>
                      </span>
                    </div>

                    {/* Interactive Category Legend */}
                    <div className="space-y-1.5 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1 px-1">
                        Active Income Channels ({categoryItems.length})
                      </div>
                      <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                        {categoryItems.map((cat) => {
                          const isHovered = hoveredUtilityKey === cat.key;
                          return (
                            <div
                              key={cat.key}
                              onMouseEnter={() => setHoveredUtilityKey(cat.key)}
                              onMouseLeave={() => setHoveredUtilityKey(null)}
                              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                                isHovered
                                  ? 'bg-white dark:bg-slate-800 shadow-2xs font-bold text-slate-900 dark:text-white'
                                  : 'hover:bg-white/60 dark:hover:bg-slate-800/60 font-medium text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: cat.color }}
                                />
                                <span className="truncate">
                                  {cat.label}
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {formatCurrency(cat.val)}
                                </span>
                                <span className="text-[10px] text-slate-400 w-11 text-right">
                                  ({cat.pct.toFixed(1)}%)
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Category Breakdown Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {categoryItems.map((cat) => {
                    const isHovered = hoveredUtilityKey === cat.key;
                    const IconComp = cat.icon;
                    const colRate = isBilledMode
                      ? cat.billed > 0
                        ? (cat.collected / cat.billed) * 100
                        : 0
                      : cat.billed > 0
                      ? (cat.collected / cat.billed) * 100
                      : 0;

                    return (
                      <div
                        key={cat.key}
                        id={`card-utility-${cat.key}`}
                        onMouseEnter={() => setHoveredUtilityKey(cat.key)}
                        onMouseLeave={() => setHoveredUtilityKey(null)}
                        className={`p-3.5 rounded-xl border transition-all duration-150 cursor-pointer bg-white dark:bg-slate-900 ${
                          isHovered
                            ? 'border-slate-400 dark:border-slate-600 shadow-2xs'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                              <IconComp className={`w-4 h-4 ${cat.twColor}`} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {cat.label}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {isBilledMode ? (
                                  <>
                                    Collected: {formatCurrency(cat.collected)}{' '}
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                                      ({colRate.toFixed(0)}%)
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    Invoiced: {formatCurrency(cat.billed)}{' '}
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                                      ({colRate.toFixed(0)}% paid)
                                    </span>
                                  </>
                                )}
                                {cat.extraText ? ` · ${cat.extraText}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                              {formatCurrency(cat.val)}
                            </div>
                            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              {cat.pct.toFixed(1)}%
                            </div>
                          </div>
                        </div>

                        {/* Progress Bar within Card */}
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2.5">
                          <div
                            style={{ width: `${Math.min(100, Math.max(0, cat.pct))}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${cat.twBar}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Highest Outstanding Balances */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-sm sm:text-base font-black uppercase tracking-wide text-slate-900 dark:text-white">
                    Highest Outstanding Balances
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Accounts with the largest pending arrears
                  </p>
                </div>
                <Link
                  href="/annual-ledger"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-xs font-bold uppercase tracking-wider shadow-2xs transition-all active:scale-95 cursor-pointer"
                  title="View full Annual Ledger"
                >
                  <span>Annual Ledger</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
                </Link>
              </div>

              {analytics.delinquentRows.length === 0 ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto mb-1">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  </div>
                  <p className="font-bold text-slate-700 dark:text-slate-200 text-xs">No Outstanding Arrears</p>
                  <p className="text-xs text-slate-400">All tenant accounts are fully settled for this period.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-1">
                  {analytics.delinquentRows.map(({ row, balance, deposit }) => {
                    const cleanPhone = formatWhatsAppNumber(row.tenantPhone || row.tenantWhatsapp);
                    const onlineUrl = buildInvoiceShareUrl({
                      p: activePropertyName || 'Apartment Management',
                      u: row.unitNumber,
                      ut: row.unitType,
                      t: row.tenantName || 'Resident',
                      m: `${MONTH_NAMES[selectedMonth === 'ALL' ? currentMonthIndex : selectedMonth]} ${year}`,
                      inv: `INV-${year}-${row.unitNumber.replace(/[^a-zA-Z0-9]/g, '')}`,
                      due: `05 ${MONTH_NAMES[selectedMonth === 'ALL' ? currentMonthIndex : selectedMonth]} ${year}`,
                      billed: balance,
                      paid: 0,
                      bal: balance,
                      arr: balance,
                      items: [{ name: 'Outstanding Balance & Rent', amount: balance }],
                      accNumber: row.unitNumber,
                      tid: row.tenantId || undefined,
                      uid: row.unitId || undefined,
                      monthsData: row.months,
                    });
                    const linkBlock = onlineUrl ? `\n\n*View & Download Full Invoice Statement:*\n${onlineUrl}\n` : '';
                    const reminderMsg = `Hello ${row.tenantName}, this is a reminder from ${activePropertyName} regarding outstanding arrears of ${formatCurrency(balance)} for Unit ${row.unitNumber}.${linkBlock}\nPlease remit at your earliest convenience. Thank you.`;
                    const waUrl = cleanPhone
                      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(reminderMsg)}`
                      : '#';

                    return (
                      <div
                        key={row.unitId}
                        className="py-3 flex items-center justify-between gap-3 text-xs group hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-lg transition-colors"
                      >
                        {/* Unit & Tenant Info */}
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center shrink-0">
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider leading-none">
                              UNIT
                            </span>
                            <span className="text-xs font-black text-slate-900 dark:text-white leading-none mt-1">
                              {row.unitNumber}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate text-xs sm:text-sm">
                              {row.tenantName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                              <span>Deposit: {formatCurrency(deposit)}</span>
                              {row.unitType && (
                                <>
                                  <span className="text-slate-300 dark:text-slate-600">•</span>
                                  <span>{formatUnitTypeFull(row.unitType)}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Balance & WhatsApp Action */}
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                              Pending
                            </div>
                            <div className="font-black text-slate-900 dark:text-white text-sm">
                              {formatCurrency(balance)}
                            </div>
                          </div>

                          {cleanPhone ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white border-[1.5px] border-slate-900 dark:border-slate-700 shadow-2xs hover:shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
                              title="Send WhatsApp Reminder"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-white" />
                              <span>Remind</span>
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400 italic px-2 py-1">No phone</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Total Arrears Card Summary Footer */}
            {analytics.delinquentRows.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Showing top {analytics.delinquentRows.length} outstanding accounts
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  Total Arrears: {formatCurrency(analytics.totalCumulativeArrears)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* ROW 3: WATER UTILITY USAGE & PAYMENT TIMELINESS */}
        {/* ----------------------------------------------------------------- */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Water Utility Usage */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 border border-sky-200/80 dark:border-sky-900/60 flex items-center justify-center shrink-0">
                  <Droplets className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-black uppercase tracking-wide text-slate-900 dark:text-white">
                    Water Meter Usage & Billing
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Average: {analytics.averageWaterPerUnit} m³ per unit · Total: {analytics.revenueShares.water > 0 ? formatCurrency(analytics.revenueShares.water) : 'KES 0'}
                  </p>
                </div>
              </div>
              <Link
                href="/bills"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-xs font-bold uppercase tracking-wider shadow-2xs transition-all active:scale-95 cursor-pointer"
                title="Open Water Bills Register"
              >
                <span>Water Register</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
              </Link>
            </div>

            {/* Top Water Consumers Table */}
            <div className="overflow-auto max-h-80">
              <table className="w-full text-left text-xs border-separate border-spacing-0">
                <thead className="sticky top-0 z-20 shadow-xs">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900">
                    <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3">Unit</th>
                    <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3">Tenant</th>
                    <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3 text-center">Usage (m³)</th>
                    <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3 text-right">Billed Amount</th>
                    <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  {analytics.topWaterConsumers.map((w) => (
                    <tr key={w.unitNumber} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">Unit {w.unitNumber}</td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{w.tenantName}</td>
                      <td className="py-2.5 px-3 text-center font-bold text-slate-900 dark:text-white">
                        {w.consumption} m³
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 dark:text-white">
                        {formatCurrency(w.billed)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {w.isSpike ? (
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                            High Usage
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Normal</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {analytics.topWaterConsumers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400 italic">
                        No water readings logged for this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment Channels & Settlement Breakdown (Sample 2) */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-900/60 flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-black uppercase tracking-wide text-slate-900 dark:text-white">
                      Payment Channels & Settlement
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Inflow volume and transaction share across collection methods
                    </p>
                  </div>
                </div>
                <Link
                  href="/payments"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-[1.5px] border-[#586c87] dark:border-slate-500 bg-white dark:bg-slate-900/90 text-[#586c87] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-xs font-bold uppercase tracking-wider shadow-2xs transition-all active:scale-95 cursor-pointer"
                  title="View Payments Register"
                >
                  <span>Payments Log</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#586c87] dark:text-slate-300" />
                </Link>
              </div>

              {/* 3 Channel Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3">
                {/* M-Pesa Card */}
                <div className="p-3.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/80 bg-emerald-50/30 dark:bg-emerald-950/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div className="w-6 h-6 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                        <Smartphone className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        M-Pesa
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      {analytics.totalCollected > 0
                        ? `${((analytics.paymentChannels.mpesa.amount / analytics.totalCollected) * 100).toFixed(0)}%`
                        : '0%'}
                    </span>
                  </div>
                  <div>
                    <div className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                      {formatCurrency(analytics.paymentChannels.mpesa.amount)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {analytics.paymentChannels.mpesa.count} transaction{analytics.paymentChannels.mpesa.count === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>

                {/* Bank Transfer Card */}
                <div className="p-3.5 rounded-xl border border-sky-200/80 dark:border-sky-800/80 bg-sky-50/30 dark:bg-sky-950/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div className="w-6 h-6 rounded-md bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 flex items-center justify-center">
                        <Landmark className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Bank Transfer
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400">
                      {analytics.totalCollected > 0
                        ? `${((analytics.paymentChannels.bank.amount / analytics.totalCollected) * 100).toFixed(0)}%`
                        : '0%'}
                    </span>
                  </div>
                  <div>
                    <div className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                      {formatCurrency(analytics.paymentChannels.bank.amount)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {analytics.paymentChannels.bank.count} transaction{analytics.paymentChannels.bank.count === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>

                {/* Cash & Cheque Card */}
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
                        <CreditCard className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Cash & Others
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {analytics.totalCollected > 0
                        ? `${((analytics.paymentChannels.cash.amount / analytics.totalCollected) * 100).toFixed(0)}%`
                        : '0%'}
                    </span>
                  </div>
                  <div>
                    <div className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                      {formatCurrency(analytics.paymentChannels.cash.amount)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {analytics.paymentChannels.cash.count} receipt{analytics.paymentChannels.cash.count === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Multi-Segment Settlement Distribution Bar */}
              <div className="pt-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Settlement Method Share:
                  </span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {analytics.paymentChannels.digitalPct.toFixed(0)}% Digital / Traceable
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                  {analytics.totalCollected > 0 ? (
                    <>
                      <div
                        style={{ width: `${(analytics.paymentChannels.mpesa.amount / analytics.totalCollected) * 100}%` }}
                        className="h-full bg-emerald-500"
                        title={`M-Pesa: ${formatCurrency(analytics.paymentChannels.mpesa.amount)}`}
                      />
                      <div
                        style={{ width: `${(analytics.paymentChannels.bank.amount / analytics.totalCollected) * 100}%` }}
                        className="h-full bg-sky-500"
                        title={`Bank: ${formatCurrency(analytics.paymentChannels.bank.amount)}`}
                      />
                      <div
                        style={{ width: `${(analytics.paymentChannels.cash.amount / analytics.totalCollected) * 100}%` }}
                        className="h-full bg-amber-400"
                        title={`Cash & Others: ${formatCurrency(analytics.paymentChannels.cash.amount)}`}
                      />
                    </>
                  ) : (
                    <div className="w-full h-full bg-slate-200 dark:bg-slate-700" />
                  )}
                </div>
              </div>
            </div>

            {/* Reconciliation Footer */}
            <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Total Receipts Logged: <strong className="text-slate-900 dark:text-white font-bold">{analytics.paymentChannels.totalCount}</strong>
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                Avg Payment: <strong className="text-slate-900 dark:text-white font-bold">{analytics.paymentChannels.totalCount > 0 ? formatCurrency(analytics.totalCollected / analytics.paymentChannels.totalCount) : 'KES 0'}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* ROW 4: UNIT PERFORMANCE MATRIX */}
        {/* ----------------------------------------------------------------- */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-black uppercase tracking-wide text-slate-900 dark:text-white">
                  Performance by Unit Type
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Occupancy, average rent, and collections across unit categories
                </p>
              </div>
            </div>
            <div className="text-xs font-semibold text-slate-500 self-start sm:self-auto px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              Total Portfolio:{' '}
              <strong className="text-slate-900 dark:text-white font-bold ml-1">
                {analytics.totalUnitsCount} Units ({analytics.physicalOccupancyRate.toFixed(0)}% Occupied)
              </strong>
            </div>
          </div>

          <div className="overflow-auto max-h-96">
            <table className="w-full text-left text-xs border-separate border-spacing-0">
              <thead className="sticky top-0 z-20 shadow-xs">
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900">
                  <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3">Unit Category</th>
                  <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3 text-center">Total Doors</th>
                  <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3 text-center">Occupied</th>
                  <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3 text-center">Occupancy Rate</th>
                  <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3 text-right">Average Rent Income</th>
                  <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5 px-3 text-right">Total Revenue Realized</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                {analytics.unitTypeBreakdown.map((item) => (
                  <tr key={item.type} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">
                      {item.type}
                    </td>
                    <td className="py-3 px-3 text-center text-slate-600 dark:text-slate-400">
                      {item.totalUnits}
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-800 dark:text-slate-200">
                      {item.occupiedUnits}
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-900 dark:text-white">
                      {item.occupancyRate.toFixed(0)}%
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300 font-bold">
                      {formatCurrency(item.averageRent)}
                    </td>
                    <td className="py-3 px-3 text-right font-black text-slate-900 dark:text-white">
                      {formatCurrency(item.totalCollected)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
