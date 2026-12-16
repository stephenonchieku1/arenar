import React from 'react';
import { Building } from 'lucide-react';
import { SETTINGS_NAV_ITEMS, SettingsTab } from '../constants';

interface SettingsSidebarProps {
  activeTab: SettingsTab;
  onSelectTab: (tab: SettingsTab) => void;
  activePropertyName?: string | null;
}

export const SettingsSidebar: React.FC<SettingsSidebarProps> = React.memo(
  ({ activeTab, onSelectTab, activePropertyName }) => {
    return (
      <aside className="w-full lg:w-64 xl:w-72 shrink-0">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-2.5 sm:p-3 shadow-xs lg:sticky lg:top-24">
          <div className="px-3 pt-1.5 pb-2 text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider hidden lg:block">
            Navigation
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            {SETTINGS_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer text-left ${
                    isActive
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`flex items-center justify-center w-7 h-7 rounded-lg shrink-0 transition-colors ${
                        isActive
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                          : 'bg-transparent text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="truncate">{item.label}</span>
                  </div>
                  {isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-900 dark:bg-white hidden lg:inline-block shrink-0 ml-2" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Property Context footer in sidebar */}
          <div className="hidden lg:block mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 px-1">
            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/60">
              <div className="p-2 rounded-lg bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-300 shadow-2xs shrink-0">
                <Building className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  Active Property
                </p>
                <p
                  className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate"
                  title={activePropertyName || 'Default Property'}
                >
                  {activePropertyName || 'Default Property'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>
    );
  }
);

SettingsSidebar.displayName = 'SettingsSidebar';
