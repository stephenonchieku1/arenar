import React from 'react';
import { Sun, Moon, Check } from 'lucide-react';
import { SettingsCard } from './SettingsCard';

interface AppearanceTabProps {
  theme: string;
  setTheme: (theme: 'light' | 'dark') => void;
  isDark: boolean;
}

export const AppearanceTab: React.FC<AppearanceTabProps> = React.memo(
  ({ setTheme, isDark }) => {
    return (
      <div className="space-y-6">
        <SettingsCard
          title="Theme & Interface Appearance"
          description="Select light or dark display mode tailored for optimal contrast and readability."
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1 max-w-3xl">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`p-4 rounded-xl border text-left transition-all flex items-center justify-between gap-4 cursor-pointer ${
                !isDark
                  ? 'border-slate-900 dark:border-sky-500 ring-2 ring-slate-900/10 dark:ring-sky-500/20 bg-slate-50 dark:bg-slate-800 shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-850'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200 flex items-center justify-center">
                  <Sun className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">Light Mode</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Default crisp interface</p>
                </div>
              </div>
              {!isDark && (
                <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-sky-600 text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-4 rounded-xl border text-left transition-all flex items-center justify-between gap-4 cursor-pointer ${
                isDark
                  ? 'border-slate-900 dark:border-sky-500 ring-2 ring-slate-900/10 dark:ring-sky-500/20 bg-slate-800 shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-850'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-800 text-slate-200 flex items-center justify-center">
                  <Moon className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">Dark Mode</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Low-glare dark interface</p>
                </div>
              </div>
              {isDark && (
                <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-sky-600 text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </span>
              )}
            </button>
          </div>
        </SettingsCard>
      </div>
    );
  }
);

AppearanceTab.displayName = 'AppearanceTab';
