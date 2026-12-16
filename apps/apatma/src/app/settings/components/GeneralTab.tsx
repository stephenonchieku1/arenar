import React from 'react';
import { ChevronDown, Save } from 'lucide-react';
import { DynamicButton } from '../../../components/DynamicButton';
import { SettingsCard } from './SettingsCard';
import { CURRENCIES, TIMEZONES, LANGUAGES, DATE_FORMATS } from '../constants';
import { AppSettings } from '../../../lib/settingsService';

interface GeneralTabProps {
  settings: AppSettings;
  updateSetting: (key: keyof AppSettings, value: any) => void;
  handleCurrencyChange: (code: string) => void;
  onSave: () => void;
  isSaving: boolean;
}

export const GeneralTab: React.FC<GeneralTabProps> = React.memo(
  ({
    settings,
    updateSetting,
    handleCurrencyChange,
    onSave,
    isSaving,
  }) => {
    return (
      <div className="space-y-6">
        <SettingsCard
          title="Regional & System Preferences"
          description="Configure currency, local timezone, language, and date format standards across the application."
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Currency */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Currency
              </label>
              <div className="relative inline-flex w-full items-center">
                <select
                  value={settings.currency || 'KES'}
                  onChange={(e) => handleCurrencyChange(e.target.value)}
                  className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-3.5 pr-9 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all cursor-pointer"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol}) - {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Timezone */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Timezone
              </label>
              <div className="relative inline-flex w-full items-center">
                <select
                  value={settings.timezone || 'Africa/Nairobi'}
                  onChange={(e) => updateSetting('timezone', e.target.value)}
                  className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-3.5 pr-9 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all cursor-pointer"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Language */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Language
              </label>
              <div className="relative inline-flex w-full items-center">
                <select
                  value={settings.language || 'en'}
                  onChange={(e) => updateSetting('language', e.target.value)}
                  className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-3.5 pr-9 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all cursor-pointer"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Date Format */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Date Format
              </label>
              <div className="relative inline-flex w-full items-center">
                <select
                  value={settings.dateFormat || 'DD/MM/YYYY'}
                  onChange={(e) => updateSetting('dateFormat', e.target.value)}
                  className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-3.5 pr-9 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all cursor-pointer"
                >
                  {DATE_FORMATS.map((df) => (
                    <option key={df.value} value={df.value}>
                      {df.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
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

GeneralTab.displayName = 'GeneralTab';
