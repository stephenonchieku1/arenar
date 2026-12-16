import React from 'react';
import { SettingsCard } from './SettingsCard';
import { AppSettings } from '../../../lib/settingsService';

interface SecurityTabProps {
  settings: AppSettings;
  updateSetting: (key: keyof AppSettings, value: any) => void;
}

export const SecurityTab: React.FC<SecurityTabProps> = React.memo(
  ({ settings, updateSetting }) => {
    return (
      <div className="space-y-6">
        <SettingsCard
          title="Data Protection & Safeguards"
          description="Enforce verification dialogs and protection checks before deleting critical property records."
        >
          <div className="pt-1 max-w-2xl">
            <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer">
              <input
                type="checkbox"
                checked={settings.requireDeleteConfirmation !== false}
                onChange={(e) => updateSetting('requireDeleteConfirmation', e.target.checked)}
                className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 mt-0.5 border-slate-300 dark:border-slate-700"
              />
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Require confirmation before deleting records
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Prompt for explicit confirmation before permanently removing tenants, payments, bills, or units.
                </p>
              </div>
            </label>
          </div>
        </SettingsCard>
      </div>
    );
  }
);

SecurityTab.displayName = 'SecurityTab';
