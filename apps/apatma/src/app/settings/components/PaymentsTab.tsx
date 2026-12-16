import React from 'react';
import {
  CreditCard,
  Plus,
  X,
  Check,
  Trash2,
  Zap,
  Landmark,
  Store,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { SettingsCard } from './SettingsCard';
import {
  AppSettings,
  PaymentMethodCategory,
} from '../../../lib/settingsService';

interface PaymentsTabProps {
  settings: AppSettings;
  showAddPayForm: boolean;
  setShowAddPayForm: (val: boolean) => void;
  payCategory: PaymentMethodCategory;
  payName: string;
  setPayName: (val: string) => void;
  payBankName: string;
  setPayBankName: (val: string) => void;
  payAccountNumber: string;
  setPayAccountNumber: (val: string) => void;
  payBusinessNumber: string;
  setPayBusinessNumber: (val: string) => void;
  payAccountName: string;
  setPayAccountName: (val: string) => void;
  payInstructions: string;
  setPayInstructions: (val: string) => void;
  payIsDefault: boolean;
  setPayIsDefault: (val: boolean) => void;
  onCategoryChange: (category: PaymentMethodCategory) => void;
  onAddPaymentMethod: (e: React.FormEvent) => void;
  onRemovePaymentMethod: (id: string) => void;
  onSetDefaultPaymentMethod: (id: string) => void;
  activePropertyName?: string | null;
}

export const PaymentsTab: React.FC<PaymentsTabProps> = React.memo(
  ({
    settings,
    showAddPayForm,
    setShowAddPayForm,
    payCategory,
    payName,
    setPayName,
    payBankName,
    setPayBankName,
    payAccountNumber,
    setPayAccountNumber,
    payBusinessNumber,
    setPayBusinessNumber,
    payAccountName,
    setPayAccountName,
    payInstructions,
    setPayInstructions,
    payIsDefault,
    setPayIsDefault,
    onCategoryChange,
    onAddPaymentMethod,
    onRemovePaymentMethod,
    onSetDefaultPaymentMethod,
    activePropertyName,
  }) => {
    return (
      <div className="space-y-6">
        <SettingsCard
          title="Payment Channels & Gateways"
          description="Manage payment options displayed on tenant invoices (M-Pesa Paybill, Till, Bank Transfer, or Cash)."
          actions={
            <button
              type="button"
              onClick={() => setShowAddPayForm(!showAddPayForm)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-sky-600 dark:hover:bg-sky-500 text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
            >
              {showAddPayForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showAddPayForm ? 'Cancel' : 'Add Channel'}</span>
            </button>
          }
        >
          {showAddPayForm && (
            <form
              onSubmit={onAddPaymentMethod}
              className="mb-6 p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Payment Channel Type
                </label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { key: 'MPESA_PAYBILL', label: 'M-Pesa Paybill', icon: Zap },
                    { key: 'BANK', label: 'Bank Transfer', icon: Landmark },
                    { key: 'MPESA_TILL', label: 'Buy Goods / Till', icon: Store },
                    { key: 'MPESA_PHONE', label: 'Send Money (Phone)', icon: Smartphone },
                    { key: 'CUSTOM', label: 'Cash / Other', icon: Wallet },
                  ].map((item) => {
                    const CatIcon = item.icon;
                    const isSelected = payCategory === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => onCategoryChange(item.key as PaymentMethodCategory)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                        }`}
                      >
                        <CatIcon className="w-3.5 h-3.5" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Channel Name
                  </label>
                  <input
                    type="text"
                    value={payName}
                    onChange={(e) => setPayName(e.target.value)}
                    placeholder="e.g. M-Pesa Paybill"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    required
                  />
                </div>

                {payCategory === 'BANK' && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Bank Name
                      </label>
                      <input
                        type="text"
                        value={payBankName}
                        onChange={(e) => setPayBankName(e.target.value)}
                        placeholder="e.g. Equity Bank"
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Account Number
                      </label>
                      <input
                        type="text"
                        value={payAccountNumber}
                        onChange={(e) => setPayAccountNumber(e.target.value)}
                        placeholder="e.g. 0123456789"
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Bank Paybill (Optional)
                      </label>
                      <input
                        type="text"
                        value={payBusinessNumber}
                        onChange={(e) => setPayBusinessNumber(e.target.value)}
                        placeholder="e.g. 247247"
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                      />
                    </div>
                  </>
                )}

                {payCategory !== 'BANK' && payCategory !== 'CUSTOM' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      {payCategory === 'MPESA_PAYBILL'
                        ? 'Paybill Number'
                        : payCategory === 'MPESA_TILL'
                        ? 'Till Number'
                        : 'Phone Number'}
                    </label>
                    <input
                      type="text"
                      value={payBusinessNumber}
                      onChange={(e) => setPayBusinessNumber(e.target.value)}
                      placeholder={
                        payCategory === 'MPESA_PAYBILL'
                          ? 'e.g. 247247'
                          : payCategory === 'MPESA_TILL'
                          ? 'e.g. 5678901'
                          : 'e.g. 0712345678'
                      }
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                      required
                    />
                  </div>
                )}

                {payCategory === 'MPESA_PAYBILL' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Account Number Pattern
                    </label>
                    <input
                      type="text"
                      value={payAccountNumber}
                      onChange={(e) => setPayAccountNumber(e.target.value)}
                      placeholder="e.g. Unit No (e.g. A1)"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Account / Payee Name
                  </label>
                  <input
                    type="text"
                    value={payAccountName}
                    onChange={(e) => setPayAccountName(e.target.value)}
                    placeholder={activePropertyName || 'e.g. Apex Court'}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Payment Instructions (Optional)
                  </label>
                  <input
                    type="text"
                    value={payInstructions}
                    onChange={(e) => setPayInstructions(e.target.value)}
                    placeholder="e.g. Enter unit number as the account number"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={payIsDefault}
                    onChange={(e) => setPayIsDefault(e.target.checked)}
                    className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 border-slate-300 dark:border-slate-700"
                  />
                  <span>Set as primary payment channel on invoices</span>
                </label>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setShowAddPayForm(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Payment Detail</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="space-y-4">
            {!settings.paymentMethods || settings.paymentMethods.length === 0 ? (
              <div className="p-8 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                <CreditCard className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    No Payment Details Configured
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add a Paybill, Till number, or Bank Account for tenant invoices.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddPayForm(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Payment Detail</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {settings.paymentMethods.map((pm, idx) => {
                  const isBank = pm.category === 'BANK';

                  return (
                    <div
                      key={pm.id || idx}
                      className={`p-4 rounded-xl border transition-all flex flex-col justify-between space-y-3 relative ${
                        pm.isDefault
                          ? 'bg-white dark:bg-slate-800 border-slate-900 dark:border-sky-500 ring-1 ring-slate-900/10 dark:ring-sky-500/20 shadow-xs'
                          : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                            {pm.category === 'MPESA_PAYBILL' ? (
                              <Zap className="w-4 h-4" />
                            ) : isBank ? (
                              <Landmark className="w-4 h-4" />
                            ) : pm.category === 'MPESA_TILL' ? (
                              <Store className="w-4 h-4" />
                            ) : pm.category === 'MPESA_PHONE' ? (
                              <Smartphone className="w-4 h-4" />
                            ) : (
                              <Wallet className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {pm.name}
                            </h4>
                            <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                              {pm.category === 'MPESA_PAYBILL'
                                ? 'M-Pesa Paybill'
                                : pm.category === 'BANK'
                                ? 'Bank Transfer'
                                : pm.category === 'MPESA_TILL'
                                ? 'Buy Goods / Till'
                                : pm.category === 'MPESA_PHONE'
                                ? 'Send Money'
                                : 'Cash / Other'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {pm.isDefault ? (
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white dark:bg-sky-600 text-[10px] font-bold">
                              Primary
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSetDefaultPaymentMethod(pm.id)}
                              className="px-2 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
                            >
                              Set Primary
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemovePaymentMethod(pm.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            title={`Remove ${pm.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80 text-xs space-y-1">
                        {pm.bankName && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-500">Bank:</span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[160px]">
                              {pm.bankName}
                            </span>
                          </div>
                        )}

                        {pm.accountNumber && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-500">
                              {isBank ? 'Account No:' : 'Account Ref:'}
                            </span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white truncate max-w-[160px]">
                              {pm.accountNumber}
                            </span>
                          </div>
                        )}

                        {pm.businessNumber && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-500">
                              {isBank
                                ? 'Bank Paybill:'
                                : pm.category === 'MPESA_PAYBILL'
                                ? 'Paybill No:'
                                : pm.category === 'MPESA_TILL'
                                ? 'Till No:'
                                : 'Phone No:'}
                            </span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {pm.businessNumber}
                            </span>
                          </div>
                        )}

                        {pm.accountName && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-500">Payee:</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[160px]">
                              {pm.accountName}
                            </span>
                          </div>
                        )}

                        {pm.instructions && (
                          <div className="pt-1 border-t border-slate-200/60 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 italic truncate">
                            {pm.instructions}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </SettingsCard>
      </div>
    );
  }
);

PaymentsTab.displayName = 'PaymentsTab';
