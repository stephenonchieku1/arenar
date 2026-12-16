import React from 'react';

interface SettingsCardProps {
  title?: string;
  description?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}

export const SettingsCard: React.FC<SettingsCardProps> = React.memo(
  ({
    title,
    description,
    badge,
    actions,
    children,
    className = '',
    noPadding = false,
  }) => {
    return (
      <div
        className={`bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs transition-all ${
          noPadding ? '' : 'p-6 sm:p-7'
        } ${className}`}
      >
        {(title || description || actions || badge) && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <div className="flex items-center gap-2.5">
                {title && (
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {title}
                  </h3>
                )}
                {badge}
              </div>
              {description && (
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {description}
                </p>
              )}
            </div>
            {actions && <div className="flex items-center gap-2">{actions}</div>}
          </div>
        )}
        {children}
      </div>
    );
  }
);

SettingsCard.displayName = 'SettingsCard';
