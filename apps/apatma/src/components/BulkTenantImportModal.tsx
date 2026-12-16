'use client';

import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Trash2,
  Edit3,
  UserPlus,
  Building2,
  Check,
  RefreshCw,
  CopyCheck,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Unit, Tenant, Property } from '../types/database';
import { getCurrentUserOrgId } from '../lib/propertyService';

interface BulkTenantImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void>;
  units: Unit[];
  tenants: Tenant[];
  properties: Property[];
  activePropertyId?: string;
}

export interface ParsedTenantRow {
  id: string;
  unitNumber: string;
  matchedUnitId: string | null;
  name: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  deposit: number;
  moveInDate: string; // Guaranteed YYYY-MM-DD ISO string
  isDuplicate: boolean;
  existingTenantId: string | null;
  existingTenantName?: string;
  isValid: boolean;
  hasWarning: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Standardize move-in date into YYYY-MM-DD ISO string
 * Handles DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, YYYY/MM/DD, YYYY-MM, etc.
 */
export function normalizeMoveInDate(inputStr: string): string {
  if (!inputStr || !inputStr.trim()) {
    return new Date().toISOString().split('T')[0];
  }
  const trimmed = inputStr.trim();

  // Match YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  const ymdMatch = trimmed.match(/^(\d{4})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])$/);
  if (ymdMatch) {
    const [_, y, m, d] = ymdMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Match DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (Standard Kenya / UK format)
  const dmyMatch = trimmed.match(/^(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](\d{4})$/);
  if (dmyMatch) {
    const [_, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Match YYYY-MM
  const ymMatch = trimmed.match(/^(\d{4})[-/.](0?[1-9]|1[0-2])$/);
  if (ymMatch) {
    const [_, y, m] = ymMatch;
    return `${y}-${m.padStart(2, '0')}-01`;
  }

  // Fallback JS Date parsing
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  return new Date().toISOString().split('T')[0];
}

/**
 * Extract phone digits for reliable duplicate matching
 */
export function normalizePhone(p: string): string {
  if (!p) return '';
  const digits = p.replace(/[^0-9]/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export function BulkTenantImportModal({
  isOpen,
  onClose,
  onSuccess,
  units,
  tenants,
  properties,
  activePropertyId,
}: BulkTenantImportModalProps) {
  const [step, setStep] = useState<'upload' | 'preview'>('upload');
  const [parsedRows, setParsedRows] = useState<ParsedTenantRow[]>([]);
  const [pastedText, setPastedText] = useState<string>('');
  const [duplicateHandling, setDuplicateHandling] = useState<'skip' | 'update'>('skip');
  const [filterMode, setFilterMode] = useState<'all' | 'errors' | 'valid' | 'duplicates'>('all');
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  // Available units filtered by active property
  const relevantUnits = activePropertyId && activePropertyId !== 'ALL'
    ? units.filter((u) => u.property_id === activePropertyId)
    : units;

  // Download Sample CSV Template
  const handleDownloadTemplate = () => {
    const csvContent =
      'unit_number,tenant_name,phone,whatsapp_number,email,deposit,move_in_date\n' +
      'A1,John Kamau,0712345678,0712345678,john.kamau@example.com,15000,01/09/2026\n' +
      'A2,Mary Wanjiku,0722334455,0722334455,mary.w@example.com,15000,01/09/2026\n' +
      'B1,David Ochieng,0733445566,0733445566,david.o@example.com,18000,01/09/2026';

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'apatma_tenant_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Helper to parse CSV/TSV lines
  const parseRawText = (rawText: string) => {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) {
      setGlobalError('The provided file or text is empty.');
      return;
    }

    // Determine delimiter (comma or tab)
    const firstLine = lines[0];
    const isTab = firstLine.includes('\t');
    const delimiter = isTab ? '\t' : ',';

    let startIndex = 0;
    const lowerFirst = firstLine.toLowerCase();
    if (
      lowerFirst.includes('tenant') ||
      lowerFirst.includes('unit') ||
      lowerFirst.includes('name') ||
      lowerFirst.includes('phone')
    ) {
      startIndex = 1; // Header row detected
    }

    const rows: ParsedTenantRow[] = [];

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i];
      // Split safely for quoted CSV values
      const cols = line.split(new RegExp(`${delimiter}(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)`)).map((c) =>
        c.replace(/^"(.*)"$/, '$1').trim()
      );

      if (cols.length === 0 || cols.every((c) => !c)) continue;

      const unitNo = cols[0] || '';
      const name = cols[1] || '';
      const phone = cols[2] || '';
      const rawWa = (cols[3] || '').trim();
      const isDateWa = rawWa.includes('/') || /^\d{2}[-/]\d{2}[-/]\d{4}$/.test(rawWa);
      const whatsapp = isDateWa || !rawWa ? phone : rawWa;
      const email = cols[4] || '';
      const depositVal = parseFloat(String(cols[5] || '').replace(/,/g, '')) || 0;
      const rawMoveIn = cols[6] || '';
      const normalizedMoveIn = normalizeMoveInDate(rawMoveIn);

      // Find matching unit by unit_number (case insensitive & flexible prefix matching)
      const cleanUnitNo = unitNo.replace(/^unit\s*/i, '').trim().toLowerCase();
      const matchedUnit = relevantUnits.find(
        (u) =>
          u.unit_number.toLowerCase().trim() === cleanUnitNo ||
          u.unit_number.toLowerCase().trim() === unitNo.toLowerCase().trim()
      );

      // Check if tenant already exists in database (by normalized phone or name+unit)
      const normPhoneVal = normalizePhone(phone);
      const existingMatch = tenants.find((t) => {
        if (normPhoneVal && t.phone && normalizePhone(t.phone) === normPhoneVal) {
          return true;
        }
        if (
          t.name.toLowerCase().trim() === name.toLowerCase().trim() &&
          matchedUnit &&
          t.unit_id === matchedUnit.id
        ) {
          return true;
        }
        return false;
      });

      const errors: string[] = [];
      const warnings: string[] = [];

      if (!name) errors.push('Tenant name is required');
      if (!phone) errors.push('Phone number is required');

      if (!matchedUnit && unitNo) {
        warnings.push(`Unit "${unitNo}" not found in system`);
      } else if (matchedUnit && matchedUnit.status === 'OCCUPIED' && !existingMatch) {
        warnings.push(`Unit "${unitNo}" is already occupied`);
      }

      // Check for duplicates in current spreadsheet batch
      const dupInBatch = rows.find(
        (r) => r.phone && normalizePhone(r.phone) === normPhoneVal
      );
      if (dupInBatch) {
        warnings.push('Duplicate phone number in import file');
      }

      if (existingMatch) {
        warnings.push(`Record already exists (${existingMatch.name})`);
      }

      rows.push({
        id: `row-${i}-${Date.now()}`,
        unitNumber: unitNo,
        matchedUnitId: matchedUnit ? matchedUnit.id : null,
        name,
        phone,
        whatsappNumber: whatsapp,
        email,
        deposit: depositVal,
        moveInDate: normalizedMoveIn,
        isDuplicate: !!existingMatch,
        existingTenantId: existingMatch ? existingMatch.id : null,
        existingTenantName: existingMatch ? existingMatch.name : undefined,
        isValid: errors.length === 0,
        hasWarning: warnings.length > 0 || !!existingMatch,
        errors,
        warnings,
      });
    }

    if (rows.length === 0) {
      setGlobalError('No valid tenant records could be extracted.');
      return;
    }

    setParsedRows(rows);
    setGlobalError(null);
    setStep('preview');
  };

  // Handle File Upload
  const handleFileUpload = (file: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      parseRawText(text);
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  // Inline edit handler in preview table
  const handleCellEdit = (
    rowId: string,
    field: keyof ParsedTenantRow,
    value: any
  ) => {
    setParsedRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;

        let formattedVal = value;
        if (field === 'moveInDate') {
          formattedVal = normalizeMoveInDate(String(value));
        }

        const updated = { ...r, [field]: formattedVal };

        // Re-evaluate matching unit & errors
        if (field === 'unitNumber') {
          const matched = relevantUnits.find(
            (u) => u.unit_number.toLowerCase() === String(formattedVal).toLowerCase()
          );
          updated.matchedUnitId = matched ? matched.id : null;
        }

        const normPhoneVal = normalizePhone(updated.phone);
        const existingMatch = tenants.find((t) => {
          if (normPhoneVal && t.phone && normalizePhone(t.phone) === normPhoneVal) return true;
          if (
            t.name.toLowerCase().trim() === updated.name.toLowerCase().trim() &&
            updated.matchedUnitId &&
            t.unit_id === updated.matchedUnitId
          ) {
            return true;
          }
          return false;
        });

        updated.isDuplicate = !!existingMatch;
        updated.existingTenantId = existingMatch ? existingMatch.id : null;
        updated.existingTenantName = existingMatch ? existingMatch.name : undefined;

        const errors: string[] = [];
        const warnings: string[] = [];

        if (!updated.name) errors.push('Tenant name is required');
        if (!updated.phone) errors.push('Phone number is required');

        if (!updated.matchedUnitId && updated.unitNumber) {
          warnings.push(`Unit "${updated.unitNumber}" not found`);
        }

        if (existingMatch) {
          warnings.push(`Record already exists (${existingMatch.name})`);
        }

        updated.isValid = errors.length === 0;
        updated.hasWarning = warnings.length > 0;
        updated.errors = errors;
        updated.warnings = warnings;

        return updated;
      })
    );
  };

  const handleRemoveRow = (rowId: string) => {
    setParsedRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  // Execute Bulk Import to Supabase with Duplicate Resolution & Accurate Move-In Dates
  const handleConfirmImport = async () => {
    let rowsToProcess = parsedRows.filter((r) => r.isValid);

    // If duplicate handling is 'skip', filter out existing tenants
    if (duplicateHandling === 'skip') {
      rowsToProcess = rowsToProcess.filter((r) => !r.isDuplicate);
    }

    if (rowsToProcess.length === 0) {
      setGlobalError('No new tenant records to process after filtering duplicates.');
      return;
    }

    setIsImporting(true);
    setImportProgress({ current: 0, total: rowsToProcess.length });

    try {
      // Determine Organization ID
      const userOrgId = await getCurrentUserOrgId();
      const orgId =
        properties[0]?.organization_id ||
        tenants[0]?.organization_id ||
        userOrgId ||
        '';

      if (!orgId) {
        throw new Error('Organization ID could not be determined. Please re-login.');
      }

      const occupiedUnitIdsToUpdate: string[] = [];
      let processedCount = 0;

      for (const row of rowsToProcess) {
        const moveInDateClean = normalizeMoveInDate(row.moveInDate);

        if (row.isDuplicate && row.existingTenantId && duplicateHandling === 'update') {
          // UPDATE existing tenant record in Supabase
          const { error: updateErr } = await supabase
            .from('tenants')
            .update({
              name: row.name,
              phone: row.phone,
              whatsapp_number: row.whatsappNumber || row.phone,
              email: row.email || null,
              unit_id: row.matchedUnitId || null,
              deposit: row.deposit || 0,
              move_in_date: moveInDateClean,
            })
            .eq('id', row.existingTenantId);

          if (updateErr) throw updateErr;

          if (row.matchedUnitId) {
            occupiedUnitIdsToUpdate.push(row.matchedUnitId);
          }
        } else if (!row.isDuplicate) {
          // INSERT new tenant record in Supabase
          const { error: insertErr } = await supabase.from('tenants').insert([
            {
              organization_id: orgId,
              name: row.name,
              phone: row.phone,
              whatsapp_number: row.whatsappNumber || row.phone,
              email: row.email || null,
              unit_id: row.matchedUnitId || null,
              deposit: row.deposit || 0,
              status: 'ACTIVE' as const,
              move_in_date: moveInDateClean,
            },
          ]);

          if (insertErr) throw insertErr;

          if (row.matchedUnitId) {
            occupiedUnitIdsToUpdate.push(row.matchedUnitId);
          }
        }

        processedCount++;
        setImportProgress({ current: processedCount, total: rowsToProcess.length });
      }

      // Update matched units to OCCUPIED
      if (occupiedUnitIdsToUpdate.length > 0) {
        const uniqueUnitIds = Array.from(new Set(occupiedUnitIdsToUpdate));
        await supabase
          .from('units')
          .update({ status: 'OCCUPIED' })
          .in('id', uniqueUnitIds);
      }

      await onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Bulk tenant import failed:', err);
      setGlobalError(err.message || 'Failed to complete bulk import.');
    } finally {
      setIsImporting(false);
    }
  };

  const validCount = parsedRows.filter((r) => r.isValid && (!r.isDuplicate || duplicateHandling === 'update')).length;
  const duplicateCount = parsedRows.filter((r) => r.isDuplicate).length;
  const errorCount = parsedRows.filter((r) => !r.isValid).length;
  const warningCount = parsedRows.filter((r) => r.isValid && r.hasWarning && !r.isDuplicate).length;

  const filteredRows = parsedRows.filter((r) => {
    if (filterMode === 'errors') return !r.isValid;
    if (filterMode === 'valid') return r.isValid && !r.isDuplicate;
    if (filterMode === 'duplicates') return r.isDuplicate;
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs font-sans animate-fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-5xl w-full flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center font-bold">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                Bulk Register Tenants
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload a CSV or paste spreadsheet records to register multiple tenants at once.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isImporting}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Global Error Banner */}
        {globalError && (
          <div className="px-6 py-3 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{globalError}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {step === 'upload' ? (
            <div className="space-y-6">
              {/* File Dropzone & Download Template Actions */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-sky-50/60 dark:bg-sky-950/30 p-4 rounded-2xl border border-sky-200/80 dark:border-sky-800/60">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="w-8 h-8 text-sky-600 dark:text-sky-400 shrink-0" />
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      CSV Spreadsheet Template
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Standardized template with automatic date formatting support (DD/MM/YYYY or YYYY-MM-DD).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sky-600 dark:text-sky-400 font-bold text-xs hover:bg-sky-50 dark:hover:bg-slate-700 transition-all flex items-center gap-2 cursor-pointer shrink-0 shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Sample CSV</span>
                </button>
              </div>

              {/* Drag & Drop Box */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-3xl p-8 sm:p-12 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-3 ${
                  dragActive
                    ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/40'
                    : 'border-slate-300 dark:border-slate-700 hover:border-sky-400 dark:hover:border-sky-600 bg-slate-50/40 dark:bg-slate-900/30'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleFileUpload(e.target.files[0]);
                    }
                  }}
                />

                <div className="w-14 h-14 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <Upload className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Click to select file or drag & drop CSV here
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Supports `.csv` files exported from Excel, Google Sheets, or property software.
                  </p>
                </div>
              </div>

              {/* Paste Direct Text Option */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Edit3 className="w-3.5 h-3.5 text-sky-500" />
                  <span>Or Copy & Paste Rows Directly from Excel / Google Sheets</span>
                </label>
                <textarea
                  rows={4}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste columns here (Unit Number, Tenant Name, Phone, Whatsapp, Email, Deposit, Move-in Date)..."
                  className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500 transition-all"
                />
                <button
                  type="button"
                  disabled={!pastedText.trim()}
                  onClick={() => parseRawText(pastedText)}
                  className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-500 disabled:opacity-50 transition-all cursor-pointer shadow-md shadow-sky-600/20"
                >
                  Parse Pasted Rows
                </button>
              </div>
            </div>
          ) : (
            /* PREVIEW STEP */
            <div className="space-y-4">
              {/* DUPLICATE HANDLING CONTROL BAR */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-amber-50/70 dark:bg-amber-950/40 p-3.5 rounded-2xl border border-amber-200 dark:border-amber-800/60">
                <div className="flex items-center gap-2">
                  <CopyCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <span className="text-xs font-extrabold text-amber-950 dark:text-amber-200 block">
                      Duplicate Record Strategy
                    </span>
                    <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      {duplicateCount} existing tenant match(es) detected.
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1 rounded-xl border border-amber-200 dark:border-amber-800/80">
                  <button
                    type="button"
                    onClick={() => setDuplicateHandling('skip')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      duplicateHandling === 'skip'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Skip existing tenants to prevent duplicate records"
                  >
                    Skip Existing
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuplicateHandling('update')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      duplicateHandling === 'update'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Update existing tenant details with new CSV values"
                  >
                    Update Existing
                  </button>
                </div>
              </div>

              {/* Summary Badges & Filter Tabs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-100/60 dark:bg-slate-800/40 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Total: <strong className="text-slate-900 dark:text-white">{parsedRows.length}</strong>
                  </span>
                  <div className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700" />
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {validCount} Importable
                  </span>
                  {duplicateCount > 0 && (
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <CopyCheck className="w-3.5 h-3.5" />
                      {duplicateCount} Duplicates ({duplicateHandling === 'skip' ? 'Skipped' : 'Updating'})
                    </span>
                  )}
                  {errorCount > 0 && (
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {errorCount} Errors
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filterMode === 'all'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    All ({parsedRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('valid')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filterMode === 'valid'
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'text-slate-500 hover:text-emerald-600'
                    }`}
                  >
                    New Records
                  </button>
                  {duplicateCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilterMode('duplicates')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        filterMode === 'duplicates'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'text-slate-500 hover:text-amber-600'
                      }`}
                    >
                      Duplicates ({duplicateCount})
                    </button>
                  )}
                  {errorCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilterMode('errors')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        filterMode === 'errors'
                          ? 'bg-rose-500 text-white shadow-xs'
                          : 'text-slate-500 hover:text-rose-600'
                      }`}
                    >
                      Errors ({errorCount})
                    </button>
                  )}
                </div>
              </div>

              {/* Editable Preview Table */}
              <div className="overflow-auto border border-slate-200 dark:border-slate-800 rounded-2xl max-h-96">
                <table className="w-full text-left text-xs border-separate border-spacing-0">
                  <thead className="sticky top-0 z-20 shadow-xs bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3 w-10">#</th>
                      <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3 w-28">Unit #</th>
                      <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3">Tenant Name *</th>
                      <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3">Phone *</th>
                      <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3">Email</th>
                      <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3 text-right">Deposit</th>
                      <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3">Move-In Date</th>
                      <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3 text-center">Status</th>
                      <th className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3 w-10 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-medium">
                    {filteredRows.map((row, index) => {
                      return (
                        <tr
                          key={row.id}
                          className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors ${
                            !row.isValid
                              ? 'bg-rose-50/30 dark:bg-rose-950/20'
                              : row.isDuplicate
                              ? duplicateHandling === 'skip'
                                ? 'bg-slate-100/60 dark:bg-slate-800/60 opacity-75'
                                : 'bg-sky-50/20 dark:bg-sky-950/20'
                              : row.hasWarning
                              ? 'bg-amber-50/20 dark:bg-amber-950/10'
                              : ''
                          }`}
                        >
                          <td className="p-3 font-mono text-slate-400">{index + 1}</td>

                          {/* Unit Number Input */}
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.unitNumber}
                              onChange={(e) => handleCellEdit(row.id, 'unitNumber', e.target.value)}
                              placeholder="e.g. A1"
                              className={`w-full px-2 py-1.5 rounded-lg border font-bold text-xs uppercase transition-all ${
                                !row.matchedUnitId && row.unitNumber
                                  ? 'border-amber-400 bg-amber-50/50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white'
                              }`}
                            />
                          </td>

                          {/* Name Input */}
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => handleCellEdit(row.id, 'name', e.target.value)}
                              placeholder="Tenant full name"
                              className={`w-full px-2 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                                !row.name
                                  ? 'border-rose-400 bg-rose-50/50 dark:bg-rose-950/40'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white'
                              }`}
                            />
                          </td>

                          {/* Phone Input */}
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.phone}
                              onChange={(e) => handleCellEdit(row.id, 'phone', e.target.value)}
                              placeholder="07XX XXX XXX"
                              className={`w-full px-2 py-1.5 rounded-lg border text-xs font-mono transition-all ${
                                !row.phone
                                  ? 'border-rose-400 bg-rose-50/50 dark:bg-rose-950/40'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white'
                              }`}
                            />
                          </td>

                          {/* Email Input */}
                          <td className="p-2">
                            <input
                              type="email"
                              value={row.email}
                              onChange={(e) => handleCellEdit(row.id, 'email', e.target.value)}
                              placeholder="email@example.com"
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs"
                            />
                          </td>

                          {/* Deposit Input */}
                          <td className="p-2">
                            <input
                              type="number"
                              value={row.deposit === 0 ? '' : row.deposit}
                              placeholder="0"
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleCellEdit(
                                  row.id,
                                  'deposit',
                                  e.target.value === '' ? 0 : parseFloat(e.target.value) || 0
                                )
                              }
                              className="w-full px-2 py-1.5 text-right font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs"
                            />
                          </td>

                          {/* Move-in Date Input (Clean normalized date) */}
                          <td className="p-2">
                            <input
                              type="date"
                              value={row.moveInDate}
                              onChange={(e) => handleCellEdit(row.id, 'moveInDate', e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs"
                            />
                          </td>

                          {/* Status Badge & Errors */}
                          <td className="p-3 text-center">
                            {!row.isValid ? (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                                title={row.errors.join(', ')}
                              >
                                <AlertCircle className="w-3 h-3 shrink-0" />
                                Error
                              </span>
                            ) : row.isDuplicate ? (
                              duplicateHandling === 'skip' ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20"
                                  title={`Matched existing tenant: ${row.existingTenantName || ''}. Will be skipped.`}
                                >
                                  <CopyCheck className="w-3 h-3 shrink-0" />
                                  Duplicate (Skip)
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20"
                                  title={`Matched existing tenant: ${row.existingTenantName || ''}. Will update record.`}
                                >
                                  <RefreshCw className="w-3 h-3 shrink-0" />
                                  Duplicate (Update)
                                </span>
                              )
                            ) : row.hasWarning ? (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                                title={row.warnings.join(', ')}
                              >
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                Warning
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                <Check className="w-3 h-3 shrink-0" />
                                Ready
                              </span>
                            )}
                          </td>

                          {/* Delete Row */}
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="Remove row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 sm:p-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          {step === 'preview' ? (
            <button
              type="button"
              onClick={() => setStep('upload')}
              disabled={isImporting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
            >
              Back to Upload
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
            >
              Cancel
            </button>

            {step === 'preview' && (
              <button
                type="button"
                disabled={validCount === 0 || isImporting}
                onClick={handleConfirmImport}
                className="px-6 py-2.5 rounded-xl bg-sky-600 text-white font-bold text-xs hover:bg-sky-500 disabled:opacity-50 transition-all flex items-center gap-2 cursor-pointer shadow-md shadow-sky-600/20"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Processing ({importProgress.current}/{importProgress.total})...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>Confirm & Import {validCount} Records</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
