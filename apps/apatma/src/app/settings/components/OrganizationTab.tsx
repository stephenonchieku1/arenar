import React from 'react';
import { Save } from 'lucide-react';
import { DynamicButton } from '../../../components/DynamicButton';
import { SettingsCard } from './SettingsCard';
import { AppSettings } from '../../../lib/settingsService';

interface OrganizationTabProps {
  settings: AppSettings;
  updateSetting: (key: keyof AppSettings, value: any) => void;
  onSave: () => void;
  isSaving: boolean;
}

export const OrganizationTab: React.FC<OrganizationTabProps> = React.memo(
  ({ settings, updateSetting, onSave, isSaving }) => {
    return (
      <div className="space-y-6">
        <SettingsCard
          title="Agency Profile & Legal Identity"
          description="Official organization details for rental invoices, tenant statements, and legal receipts."
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Company / Agency Name
              </label>
              <input
                type="text"
                value={settings.organizationName || ''}
                onChange={(e) => updateSetting('organizationName', e.target.value)}
                placeholder="e.g. Apex Property Management Ltd"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                KRA PIN / Tax Number
              </label>
              <input
                type="text"
                value={settings.kraPin || ''}
                onChange={(e) => updateSetting('kraPin', e.target.value.toUpperCase())}
                placeholder="e.g. P051234567X"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all uppercase"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Support Email
              </label>
              <input
                type="email"
                value={settings.companyEmail || ''}
                onChange={(e) => updateSetting('companyEmail', e.target.value)}
                placeholder="e.g. billing@apexproperties.co.ke"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Office Phone
              </label>
              <input
                type="text"
                value={settings.companyPhone || ''}
                onChange={(e) => updateSetting('companyPhone', e.target.value)}
                placeholder="e.g. +254 700 000 000"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Physical Office Address
              </label>
              <input
                type="text"
                value={settings.companyAddress || ''}
                onChange={(e) => updateSetting('companyAddress', e.target.value)}
                placeholder="e.g. Suite 402, Kilimani Business Plaza, Argwings Kodhek Rd, Nairobi"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
              />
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

OrganizationTab.displayName = 'OrganizationTab';
