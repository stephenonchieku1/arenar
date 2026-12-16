import React from 'react';
import {
  ChevronDown,
  Shield,
  Plus,
  Trash2,
  Droplets,
  Zap,
  KeyRound,
  Save,
} from 'lucide-react';
import { DynamicButton } from '../../../components/DynamicButton';
import { SettingsCard } from './SettingsCard';
import {
  AppSettings,
  SecurityDepositConfig,
  DepositCalculationType,
  getEffectiveSecurityDeposits,
  calculateMoveInDepositsForUnitType,
  isRentDepositRule,
  BUILTIN_UNIT_TYPES,
} from '../../../lib/settingsService';

interface BillingTabProps {
  settings: AppSettings;
  updateSetting: (key: keyof AppSettings, value: any) => void;
  newDepositName: string;
  setNewDepositName: (val: string) => void;
  onAddSecurityDeposit: () => void;
  onRemoveSecurityDeposit: (id: string) => void;
  onUpdateUnitTypeRentDepositAmount: (
    unitTypeKey: string,
    rawVal: string,
    monthlyRent: number
  ) => void;
  onUpdateUnitTypeCustomDeposit: (
    unitTypeKey: string,
    depositId: string,
    rawVal: string
  ) => void;
  onSave: () => void;
  isSaving: boolean;
}

export const BillingTab: React.FC<BillingTabProps> = React.memo(
  ({
    settings,
    updateSetting,
    newDepositName,
    setNewDepositName,
    onAddSecurityDeposit,
    onRemoveSecurityDeposit,
    onUpdateUnitTypeRentDepositAmount,
    onUpdateUnitTypeCustomDeposit,
    onSave,
    isSaving,
  }) => {
    const securityDeps = getEffectiveSecurityDeposits(settings);
    const hasRentDeposit = securityDeps.some((d) => isRentDepositRule(d));
    const otherDeposits = securityDeps.filter((d) => !isRentDepositRule(d));
    const displayTypes =
      Array.isArray(settings.customUnitTypes) &&
      settings.customUnitTypes.length > 0
        ? settings.customUnitTypes
        : BUILTIN_UNIT_TYPES;

    return (
      <div className="space-y-6">
        {/* Core Rules & Policies */}
        <SettingsCard
          title="Rent Schedules & Utilities"
          description="Establish monthly rent due days, grace periods, utility rates, and late fee penalties."
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Rent Due Day
              </label>
              <div className="relative inline-flex w-full items-center">
                <select
                  value={settings.rentDueDay ?? 5}
                  onChange={(e) => updateSetting('rentDueDay', Number(e.target.value))}
                  className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-3.5 pr-9 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all cursor-pointer"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 28].map((d) => (
                    <option key={d} value={d}>
                      {d}
                      {d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th'} of each month
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Grace Period (Days)
              </label>
              <input
                type="number"
                min="0"
                max="30"
                value={settings.gracePeriodDays ?? 5}
                onChange={(e) =>
                  updateSetting('gracePeriodDays', Math.max(0, Number(e.target.value)))
                }
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Water Rate ({settings.currencySymbol || 'Ksh'} per unit)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={settings.defaultWaterRate ?? 0}
                onChange={(e) =>
                  updateSetting('defaultWaterRate', Math.max(0, Number(e.target.value)))
                }
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Garbage Fee ({settings.currencySymbol || 'Ksh'} / mo)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={settings.defaultGarbageFee ?? 0}
                onChange={(e) =>
                  updateSetting('defaultGarbageFee', Math.max(0, Number(e.target.value)))
                }
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Late Penalty Policy
              </label>
              <div className="relative inline-flex w-full items-center">
                <select
                  value={settings.lateFeeType || 'none'}
                  onChange={(e) => updateSetting('lateFeeType', e.target.value as any)}
                  className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-3.5 pr-9 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all cursor-pointer"
                >
                  <option value="none">No Penalty (Disabled)</option>
                  <option value="fixed">Fixed Penalty Charge</option>
                  <option value="percentage">Percentage of Rent</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {settings.lateFeeType !== 'none' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Late Fee Amount (
                  {settings.lateFeeType === 'percentage'
                    ? '%'
                    : settings.currencySymbol || 'Ksh'}
                  )
                </label>
                <input
                  type="number"
                  min="0"
                  value={settings.lateFeeAmount ?? 0}
                  onChange={(e) =>
                    updateSetting('lateFeeAmount', Math.max(0, Number(e.target.value)))
                  }
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
                />
              </div>
            )}
          </div>
        </SettingsCard>

        {/* Move-In Security Deposits Card */}
        <SettingsCard
          title="Move-In Security Deposits & Tariff Rules"
          description="Define deposit types required upfront (e.g. Rent Deposit, Water Guarantee) and unit schedules."
        >
          <div className="space-y-6">
            {/* Add Custom Deposit */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-xl">
              <input
                type="text"
                placeholder="Deposit Name (e.g. Water Deposit, Key Guarantee)"
                value={newDepositName}
                onChange={(e) => setNewDepositName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onAddSecurityDeposit();
                  }
                }}
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 shadow-2xs"
              />
              <button
                type="button"
                onClick={onAddSecurityDeposit}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-xs font-bold shadow-2xs transition-all cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Deposit</span>
              </button>
            </div>

            {/* Active Security Deposits List */}
            <div className="flex flex-wrap gap-2.5" suppressHydrationWarning>
              {securityDeps.map((dep) => {
                const isRent = isRentDepositRule(dep);
                const lower = dep.name.toLowerCase();
                const isWater = lower.includes('water');
                const isPower = lower.includes('elect') || lower.includes('power');
                const isGarbage = lower.includes('garb') || lower.includes('waste');
                const isKey =
                  lower.includes('key') ||
                  lower.includes('remote') ||
                  lower.includes('gate') ||
                  lower.includes('access');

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
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${themeClass}`}
                    >
                      <IconComponent className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {dep.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveSecurityDeposit(dep.id)}
                      className="p-1 rounded-md text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer ml-1"
                      title={`Remove ${dep.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Move-In Schedule Full-Width Table */}
            <div className="pt-2">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3">
                Move-In Schedule & Rates by Unit Type
              </h4>

              <div
                className="w-full overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 shadow-xs"
                suppressHydrationWarning
              >
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-800/30">
                      <th className="py-3.5 px-4 font-semibold">Unit Type</th>
                      <th className="py-3.5 px-4 text-right font-semibold">Monthly Rent</th>
                      {hasRentDeposit && (
                        <th className="py-3.5 px-4 text-right font-semibold">Rent Deposit</th>
                      )}
                      {otherDeposits.map((dep) => (
                        <th
                          key={dep.id}
                          className="py-3.5 px-4 text-right font-semibold whitespace-nowrap"
                        >
                          {dep.name}
                        </th>
                      ))}
                      <th className="py-3.5 px-4 text-right font-semibold text-slate-700 dark:text-slate-300">
                        Total Deposit
                      </th>
                      <th className="py-3.5 px-4 text-right font-semibold text-sky-600 dark:text-sky-400">
                        Total Move-In
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                    {displayTypes.map((ut) => {
                      const sched = calculateMoveInDepositsForUnitType(settings, ut.key);
                      return (
                        <tr
                          key={ut.key}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 shadow-2xs">
                                <Shield className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                              </div>
                              <div className="flex flex-col">
                                <span className="font-semibold text-slate-900 dark:text-white text-sm">
                                  {ut.label}
                                </span>
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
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
                                  onChange={(e) =>
                                    onUpdateUnitTypeRentDepositAmount(
                                      ut.key,
                                      e.target.value,
                                      sched.monthlyRent
                                    )
                                  }
                                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-white dark:hover:bg-slate-900 focus:bg-white dark:focus:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-sky-500 text-right shadow-2xs tabular-nums transition-all"
                                  title={`Set Rent Deposit for ${ut.label}`}
                                />
                              </div>
                            </td>
                          )}
                          {otherDeposits.map((dep) => {
                            const itemAmt =
                              sched.breakdown.find((b) => b.id === dep.id)?.amount ??
                              (Number(dep.value) || 0);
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
                                    onChange={(e) =>
                                      onUpdateUnitTypeCustomDeposit(
                                        ut.key,
                                        dep.id,
                                        e.target.value
                                      )
                                    }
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
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end pt-6 mt-6 border-t border-slate-100 dark:border-slate-800">
            <DynamicButton
              type="button"
              onClick={onSave}
              variant="primary"
              size="md"
              loading={isSaving}
              icon={<Save className="w-3.5 h-3.5" />}
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </DynamicButton>
          </div>
        </SettingsCard>
      </div>
    );
  }
);

BillingTab.displayName = 'BillingTab';
