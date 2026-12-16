import React from 'react';
import { Shield, KeyRound, Check, AlertCircle } from 'lucide-react';
import { SettingsCard } from './SettingsCard';

interface ProfileTabProps {
  userName: string;
  setUserName: (val: string) => void;
  userPhone: string;
  setUserPhone: (val: string) => void;
  userEmail?: string | null;
  profileSaving: boolean;
  onSaveProfile: (e: React.FormEvent) => void;
  onSendPasswordReset: () => void;
  passwordResetSent: boolean;
  passwordResetError: string | null;
}

export const ProfileTab: React.FC<ProfileTabProps> = React.memo(
  ({
    userName,
    setUserName,
    userPhone,
    setUserPhone,
    userEmail,
    profileSaving,
    onSaveProfile,
    onSendPasswordReset,
    passwordResetSent,
    passwordResetError,
  }) => {
    return (
      <div className="space-y-6">
        <SettingsCard
          title="Personal Profile & Account"
          description="Manage your profile information, contact number, and administrative role."
        >
          <form onSubmit={onSaveProfile} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="e.g. Stephen Mwangi"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  value={userEmail || ''}
                  disabled
                  className="w-full bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={userPhone}
                  onChange={(e) => setUserPhone(e.target.value)}
                  placeholder="e.g. +254 712 345 678"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 hover:border-slate-400 dark:hover:border-slate-600 shadow-2xs transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Account Role
                </label>
                <div className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="truncate">Property Administrator</span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-5 flex items-center justify-end">
              <button
                type="submit"
                disabled={profileSaving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-bold text-xs shadow-xs transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                {profileSaving ? 'Saving Profile...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </SettingsCard>

        {/* Password & Security Card */}
        <SettingsCard
          title="Password & Access Security"
          description="Send a secure password reset link to your registered email address."
        >
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onSendPasswordReset}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              <span>Send Password Reset Link</span>
            </button>

            {passwordResetSent && (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                <Check className="w-4 h-4 text-emerald-500" />
                Password reset email sent successfully
              </span>
            )}
            {passwordResetError && (
              <span className="inline-flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 font-semibold">
                <AlertCircle className="w-4 h-4" />
                {passwordResetError}
              </span>
            )}
          </div>
        </SettingsCard>
      </div>
    );
  }
);

ProfileTab.displayName = 'ProfileTab';
