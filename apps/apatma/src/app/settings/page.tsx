'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Plus } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  AppSettings,
  saveAppSettings,
  DEFAULT_GENERAL_SETTINGS,
  PaymentMethodConfig,
  PaymentMethodCategory,
  SecurityDepositConfig,
  DepositCalculationType,
  getEffectiveSecurityDeposits,
  normalizeUnitTypeKey,
} from '../../lib/settingsService';
import { supabase } from '../../lib/supabase';

// Re-export floor utility helpers for backward compatibility
export {
  saveUnitFloorLocally,
  getUnitFloorLocally,
  inferFloorFromUnitNumber,
  resolveUnitFloor,
  matchToConfiguredFloor,
  getFloorAscendingWeight,
  sortFloorsAscending,
} from '../units/page';

import {
  SettingsTab,
  SETTINGS_NAV_ITEMS,
  CURRENCIES,
} from './constants';
import { SettingsHeader } from './components/SettingsHeader';
import { SettingsSidebar } from './components/SettingsSidebar';
import { GeneralTab } from './components/GeneralTab';
import { ProfileTab } from './components/ProfileTab';
import { OrganizationTab } from './components/OrganizationTab';
import { BillingTab } from './components/BillingTab';
import { PaymentsTab } from './components/PaymentsTab';
import { AppearanceTab } from './components/AppearanceTab';
import { SecurityTab } from './components/SecurityTab';
import { TeamTab } from './components/TeamTab';

export default function SettingsPage() {
  const { theme, setTheme, isDark } = useTheme();
  const { user } = useAuth();
  const {
    appSettings: initialAppSettings,
    refreshData,
    activePropertyId,
    activePropertyName,
    updateAppSettings,
    properties,
    units,
    tenants,
  } = useData();

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...initialAppSettings,
    ...DEFAULT_GENERAL_SETTINGS,
  }));

  // User Profile form state
  const [userName, setUserName] = useState<string>('');
  const [userPhone, setUserPhone] = useState<string>('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [passwordResetSent, setPasswordResetSent] = useState(false);
  const [passwordResetError, setPasswordResetError] = useState<string | null>(null);

  // General Settings saving status
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [, setIsDirty] = useState(false);

  // Move-in security deposit form state
  const [newDepositName, setNewDepositName] = useState('');
  const [newDepositType] = useState<DepositCalculationType>('months_rent');
  const [newDepositValue, setNewDepositValue] = useState<number | string>(1);

  // Payment Details Form State
  const [showAddPayForm, setShowAddPayForm] = useState<boolean>(false);
  const [payCategory, setPayCategory] = useState<PaymentMethodCategory>('MPESA_PAYBILL');
  const [payName, setPayName] = useState<string>('M-Pesa Paybill');
  const [payBusinessNumber, setPayBusinessNumber] = useState<string>('');
  const [payAccountNumber, setPayAccountNumber] = useState<string>('Unit No (e.g. A1)');
  const [payAccountName, setPayAccountName] = useState<string>('');
  const [payBankName, setPayBankName] = useState<string>('');
  const [payInstructions, setPayInstructions] = useState<string>('');
  const [payIsDefault, setPayIsDefault] = useState<boolean>(false);

  // Sync profile details from auth
  useEffect(() => {
    if (user?.user_metadata) {
      setUserName(user.user_metadata.full_name || user.user_metadata.name || '');
      setUserPhone(user.user_metadata.phone || '');
    }
  }, [user]);

  // Sync app settings from DataContext
  useEffect(() => {
    if (initialAppSettings) {
      setSettings((prev) => ({
        ...DEFAULT_GENERAL_SETTINGS,
        ...prev,
        ...initialAppSettings,
      }));
    }
  }, [initialAppSettings]);

  // Listen to ?tab= query parameter on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'payments' || tabParam === 'payment-details') {
        setActiveTab('payments');
      } else if (
        tabParam &&
        ['general', 'profile', 'organization', 'team', 'billing', 'payments', 'appearance', 'security'].includes(tabParam)
      ) {
        setActiveTab(tabParam as SettingsTab);
      }
    }
  }, []);

  const updateSetting = useCallback((key: keyof AppSettings, value: any) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSaveSuccess(false);
    setIsDirty(true);
  }, []);

  const handleCurrencyChange = useCallback((currencyCode: string) => {
    const selected = CURRENCIES.find((c) => c.code === currencyCode);
    setSettings((prev) => ({
      ...prev,
      currency: currencyCode,
      currencySymbol: selected?.symbol || currencyCode,
    }));
    setSaveSuccess(false);
    setIsDirty(true);
  }, []);

  const handleAddSecurityDeposit = useCallback(() => {
    const cleanName = newDepositName.trim();
    if (!cleanName) return;
    const current = getEffectiveSecurityDeposits(settings);
    const valueNum = Math.max(0, Number(newDepositValue) || 0);
    const newDep: SecurityDepositConfig = {
      id: `dep_${Date.now()}`,
      name: cleanName,
      type: newDepositType,
      value: valueNum,
      isBuiltIn: false,
      description:
        newDepositType === 'months_rent'
          ? `${valueNum} Month(s) Rent upfront`
          : `KES ${valueNum.toLocaleString()} fixed deposit`,
    };
    updateSetting('securityDeposits', [...current, newDep]);
    setNewDepositName('');
    setNewDepositValue(1);
  }, [newDepositName, newDepositType, newDepositValue, settings, updateSetting]);

  const handleRemoveSecurityDeposit = useCallback((id: string) => {
    const current = getEffectiveSecurityDeposits(settings);
    updateSetting(
      'securityDeposits',
      current.filter((d) => d.id !== id)
    );
  }, [settings, updateSetting]);

  const handleUpdateUnitTypeRentDepositAmount = useCallback(
    (unitTypeKey: string, rawVal: string, monthlyRent: number) => {
      const amtNum = Math.max(0, Number(rawVal.replace(/[^0-9.]/g, '')) || 0);
      const normKey = normalizeUnitTypeKey(unitTypeKey);
      const months = monthlyRent > 0 ? Math.round((amtNum / monthlyRent) * 100) / 100 : 1;

      const nextDepositAmounts = {
        ...(settings.depositAmountByUnitType || {}),
        [unitTypeKey]: amtNum,
        [normKey]: amtNum,
      };
      const nextDepositMonths = {
        ...(settings.depositMonthsByUnitType || {}),
        [unitTypeKey]: months,
        [normKey]: months,
      };

      setSettings((prev) => ({
        ...prev,
        depositMonthsByUnitType: nextDepositMonths,
        depositAmountByUnitType: nextDepositAmounts,
      }));
      setSaveSuccess(false);
      setIsDirty(true);
    },
    [settings.depositAmountByUnitType, settings.depositMonthsByUnitType]
  );

  const handleUpdateUnitTypeCustomDeposit = useCallback(
    (unitTypeKey: string, depositId: string, rawVal: string) => {
      const amtNum = Math.max(0, Number(rawVal.replace(/[^0-9.]/g, '')) || 0);
      const normKey = normalizeUnitTypeKey(unitTypeKey);

      const prevMap = settings.customDepositsByUnitType || {};
      const unitMap = { ...(prevMap[unitTypeKey] || prevMap[normKey] || {}) };
      unitMap[depositId] = amtNum;

      const nextCustomDeposits = {
        ...prevMap,
        [unitTypeKey]: unitMap,
        [normKey]: unitMap,
      };

      setSettings((prev) => ({
        ...prev,
        customDepositsByUnitType: nextCustomDeposits,
      }));
      setSaveSuccess(false);
      setIsDirty(true);
    },
    [settings.customDepositsByUnitType]
  );

  const handleCategoryChange = useCallback((category: PaymentMethodCategory) => {
    setPayCategory(category);
    switch (category) {
      case 'MPESA_PAYBILL':
        setPayName('M-Pesa Paybill');
        setPayAccountNumber('Unit No (e.g. A1)');
        break;
      case 'MPESA_TILL':
        setPayName('Buy Goods / Till');
        setPayAccountNumber('');
        break;
      case 'MPESA_PHONE':
        setPayName('M-Pesa Send Money');
        setPayAccountNumber('');
        break;
      case 'BANK':
        setPayName('Bank Transfer');
        setPayAccountNumber('');
        break;
      case 'CUSTOM':
        setPayName('Cash Payment');
        setPayAccountNumber('');
        break;
    }
  }, []);

  const handleAddPaymentMethod = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!payName.trim()) return;

      const currentMethods = settings.paymentMethods || [];
      const isFirst = currentMethods.length === 0;

      const newMethod: PaymentMethodConfig = {
        id: `pm_${Date.now()}`,
        category: payCategory,
        name: payName.trim(),
        businessNumber: payBusinessNumber.trim() || undefined,
        accountNumber: payAccountNumber.trim() || undefined,
        accountName: payAccountName.trim() || undefined,
        bankName: payCategory === 'BANK' ? payBankName.trim() : undefined,
        instructions: payInstructions.trim() || undefined,
        isDefault: isFirst || payIsDefault,
      };

      let updatedMethods = isFirst || payIsDefault
        ? currentMethods.map((m) => ({ ...m, isDefault: false }))
        : [...currentMethods];
      updatedMethods = [...updatedMethods, newMethod];

      const newSettings: AppSettings = {
        ...settings,
        paymentMethods: updatedMethods,
      };

      setSettings(newSettings);
      setPayBusinessNumber('');
      setPayAccountNumber('Unit No (e.g. A1)');
      setPayAccountName('');
      setPayBankName('');
      setPayInstructions('');
      setPayIsDefault(false);
      setShowAddPayForm(false);

      try {
        updateAppSettings(newSettings);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
        await saveAppSettings(newSettings, activePropertyId);
        refreshData(true).catch(() => {});
      } catch (err: any) {
        console.error('Failed to save payment channel:', err);
        setSaveError('Failed to save payment channel. Please try again.');
      }
    },
    [
      payName,
      payCategory,
      payBusinessNumber,
      payAccountNumber,
      payAccountName,
      payBankName,
      payInstructions,
      payIsDefault,
      settings,
      activePropertyId,
      updateAppSettings,
      refreshData,
    ]
  );

  const handleRemovePaymentMethod = useCallback(
    async (id: string) => {
      const currentMethods = settings.paymentMethods || [];
      const updatedMethods = currentMethods.filter((m) => m.id !== id);
      if (updatedMethods.length > 0 && !updatedMethods.some((m) => m.isDefault)) {
        updatedMethods[0].isDefault = true;
      }
      const newSettings: AppSettings = {
        ...settings,
        paymentMethods: updatedMethods,
      };
      setSettings(newSettings);
      try {
        updateAppSettings(newSettings);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
        await saveAppSettings(newSettings, activePropertyId);
        refreshData(true).catch(() => {});
      } catch (err: any) {
        console.error('Failed to remove payment channel:', err);
        setSaveError('Failed to remove payment channel.');
      }
    },
    [settings, activePropertyId, updateAppSettings, refreshData]
  );

  const handleSetDefaultPaymentMethod = useCallback(
    async (id: string) => {
      const currentMethods = settings.paymentMethods || [];
      const updatedMethods = currentMethods.map((m) => ({
        ...m,
        isDefault: m.id === id,
      }));
      const newSettings: AppSettings = {
        ...settings,
        paymentMethods: updatedMethods,
      };
      setSettings(newSettings);
      try {
        updateAppSettings(newSettings);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
        await saveAppSettings(newSettings, activePropertyId);
        refreshData(true).catch(() => {});
      } catch (err: any) {
        console.error('Failed to set default payment channel:', err);
        setSaveError('Failed to update primary payment channel.');
      }
    },
    [settings, activePropertyId, updateAppSettings, refreshData]
  );

  const handleSaveSettings = useCallback(async () => {
    try {
      setIsSaving(true);
      setSaveError(null);

      // 1. Instantly update DataContext state in memory and localStorage
      updateAppSettings(settings);

      // 2. Prepare profile updates (if edited, combined atomically in saveAppSettings)
      const profileUpdates =
        userName || userPhone ? { fullName: userName, phone: userPhone } : undefined;

      // 3. Fast concurrent cloud persistence
      await saveAppSettings(settings, activePropertyId, profileUpdates);

      // 4. Immediate success notification
      setSaveSuccess(true);
      setIsDirty(false);
      setTimeout(() => setSaveSuccess(false), 3500);

      // 5. Silent background refresh
      refreshData(true).catch(() => {});
    } catch (err: any) {
      console.error('Error saving settings:', err);
      setSaveError(err?.message || 'Failed to save settings. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }, [settings, activePropertyId, userName, userPhone, updateAppSettings, refreshData]);

  const handleSaveProfile = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        setProfileSaving(true);
        setSaveError(null);

        const { error } = await supabase.auth.updateUser({
          data: {
            full_name: userName,
            name: userName,
            phone: userPhone,
          },
        });
        if (error) throw error;

        await saveAppSettings(settings, activePropertyId, {
          fullName: userName,
          phone: userPhone,
        });

        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3500);
        refreshData(true).catch(() => {});
      } catch (err: any) {
        console.error('Error saving profile:', err);
        setSaveError(err.message || 'Failed to update profile.');
      } finally {
        setProfileSaving(false);
      }
    },
    [userName, userPhone, settings, activePropertyId, refreshData]
  );

  const handleSendPasswordReset = useCallback(async () => {
    if (!user?.email) return;
    try {
      setPasswordResetError(null);
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo:
          typeof window !== 'undefined' ? `${window.location.origin}/dashboard` : undefined,
      });
      if (error) throw error;
      setPasswordResetSent(true);
      setTimeout(() => setPasswordResetSent(false), 6000);
    } catch (err: any) {
      setPasswordResetError(err.message || 'Failed to send password reset email.');
    }
  }, [user?.email]);

  const currentTabConfig =
    SETTINGS_NAV_ITEMS.find((item) => item.id === activeTab) || SETTINGS_NAV_ITEMS[0];

  return (
    <div className="min-h-screen w-full bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 xl:p-10">
      {/* Full-width container */}
      <div className="w-full space-y-6">
        {/* Top Header & Save Actions */}
        <SettingsHeader
          currentTab={currentTabConfig}
          isSaving={isSaving}
          saveSuccess={saveSuccess}
          saveError={saveError}
          onSave={handleSaveSettings}
          userEmail={user?.email}
          userName={userName}
        />

        {/* Two-Column Full-Width Layout: Settings Navigation Sidebar + Content */}
        <div className="flex flex-col lg:flex-row gap-6 items-start w-full">
          {/* Settings Sidebar */}
          <SettingsSidebar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            activePropertyName={activePropertyName}
          />

          {/* Right Column: Active Tab Content (Full available width) */}
          <main className="flex-1 min-w-0 w-full space-y-6">
            {/* Section Header Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {currentTabConfig.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {currentTabConfig.description}
                </p>
              </div>

              {activeTab === 'payments' && (
                <button
                  type="button"
                  onClick={() => setShowAddPayForm(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-xs transition-all cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Channel</span>
                </button>
              )}
            </div>

            {/* TAB CONTENTS (Cleanly decoupled, reusable, and memoized) */}
            {activeTab === 'general' && (
              <GeneralTab
                settings={settings}
                updateSetting={updateSetting}
                handleCurrencyChange={handleCurrencyChange}
                onSave={handleSaveSettings}
                isSaving={isSaving}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileTab
                userName={userName}
                setUserName={setUserName}
                userPhone={userPhone}
                setUserPhone={setUserPhone}
                userEmail={user?.email}
                profileSaving={profileSaving}
                onSaveProfile={handleSaveProfile}
                onSendPasswordReset={handleSendPasswordReset}
                passwordResetSent={passwordResetSent}
                passwordResetError={passwordResetError}
              />
            )}

            {activeTab === 'organization' && (
              <OrganizationTab
                settings={settings}
                updateSetting={updateSetting}
                onSave={handleSaveSettings}
                isSaving={isSaving}
              />
            )}

            {activeTab === 'team' && (
              <TeamTab
                properties={properties}
                units={units}
                tenants={tenants}
                user={user}
                onRefresh={refreshData}
              />
            )}

            {activeTab === 'billing' && (
              <BillingTab
                settings={settings}
                updateSetting={updateSetting}
                newDepositName={newDepositName}
                setNewDepositName={setNewDepositName}
                onAddSecurityDeposit={handleAddSecurityDeposit}
                onRemoveSecurityDeposit={handleRemoveSecurityDeposit}
                onUpdateUnitTypeRentDepositAmount={handleUpdateUnitTypeRentDepositAmount}
                onUpdateUnitTypeCustomDeposit={handleUpdateUnitTypeCustomDeposit}
                onSave={handleSaveSettings}
                isSaving={isSaving}
              />
            )}

            {activeTab === 'payments' && (
              <PaymentsTab
                settings={settings}
                showAddPayForm={showAddPayForm}
                setShowAddPayForm={setShowAddPayForm}
                payCategory={payCategory}
                payName={payName}
                setPayName={setPayName}
                payBankName={payBankName}
                setPayBankName={setPayBankName}
                payAccountNumber={payAccountNumber}
                setPayAccountNumber={setPayAccountNumber}
                payBusinessNumber={payBusinessNumber}
                setPayBusinessNumber={setPayBusinessNumber}
                payAccountName={payAccountName}
                setPayAccountName={setPayAccountName}
                payInstructions={payInstructions}
                setPayInstructions={setPayInstructions}
                payIsDefault={payIsDefault}
                setPayIsDefault={setPayIsDefault}
                onCategoryChange={handleCategoryChange}
                onAddPaymentMethod={handleAddPaymentMethod}
                onRemovePaymentMethod={handleRemovePaymentMethod}
                onSetDefaultPaymentMethod={handleSetDefaultPaymentMethod}
                activePropertyName={activePropertyName}
              />
            )}

            {activeTab === 'appearance' && (
              <AppearanceTab
                theme={theme}
                setTheme={setTheme}
                isDark={isDark}
              />
            )}

            {activeTab === 'security' && (
              <SecurityTab
                settings={settings}
                updateSetting={updateSetting}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
