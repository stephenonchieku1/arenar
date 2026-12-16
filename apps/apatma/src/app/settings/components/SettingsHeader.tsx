import React from 'react';
import { Check, CheckCircle2, AlertCircle } from 'lucide-react';
import { DynamicButton } from '../../../components/DynamicButton';
import { SettingsNavItem } from '../constants';

interface SettingsHeaderProps {
  currentTab: SettingsNavItem;
  isSaving: boolean;
  saveSuccess: boolean;
  saveError: string | null;
  onSave: () => void;
  userEmail?: string | null;
  userName?: string | null;
}

export const SettingsHeader: React.FC<SettingsHeaderProps> = React.memo(
  ({
    currentTab,
    isSaving,
    saveSuccess,
    saveError,
    onSave,
    userEmail,
    userName,
  }) => {
    return (
      <div className="sticky top-0 z-20 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md pt-2 pb-4 -mt-2 border-b border-slate-200/80 dark:border-slate-800/80 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold tracking-widest text-slate-400 dark:text-slate-500 uppercase flex items-center gap-1.5">
            <span>SETTINGS</span>
            <span className="text-slate-300 dark:text-slate-600">/</span>
            <span className="text-slate-700 dark:text-slate-300 font-extrabold">
              {currentTab.breadcrumb}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1">
            Settings
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {saveSuccess && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition-all animate-in fade-in">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Changes saved
            </span>
          )}

          {saveError && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
              <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              {saveError}
            </span>
          )}

          <DynamicButton
            id="save-settings-btn"
            variant="dark"
            size="sm"
            onClick={onSave}
            loading={isSaving}
            icon={<Check className="w-3.5 h-3.5 text-white" />}
          >
            {isSaving ? 'Saving...' : 'Save changes'}
          </DynamicButton>

          {/* User profile avatar chip */}
          <div
            title={userEmail || 'Active User'}
            className="relative flex items-center justify-center w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold border border-slate-300/80 dark:border-slate-700 shadow-2xs select-none shrink-0"
          >
            {(userName || userEmail || 'A').slice(0, 2).toUpperCase()}
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-950" />
          </div>
        </div>
      </div>
    );
  }
);

SettingsHeader.displayName = 'SettingsHeader';
