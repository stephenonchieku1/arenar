'use client';

import React, { useRef } from 'react';
import {
  X,
  Printer,
  Download,
  FileSignature,
  Building2,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { Tenant, Unit, Property } from '../types/database';
import { formatCurrency, formatUnitTypeFull, formatDateDDMMYYYY } from '../lib/formatters';
import { getLeaseMeta } from '../lib/leaseDocumentService';

interface LeaseAgreementPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  unit?: Unit | null;
  property: Property | null;
  companyName?: string;
}

export const LeaseAgreementPrintModal: React.FC<LeaseAgreementPrintModalProps> = ({
  isOpen,
  onClose,
  tenant,
  unit,
  property,
  companyName = 'Apatma Property Management',
}) => {
  const printRef = useRef<HTMLDivElement>(null);

  if (!isOpen || !tenant) return null;

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = `Tenancy_Agreement_${tenant.name.replace(/\s+/g, '_')}`;
    window.print();
    document.title = prevTitle;
  };

  const meta = getLeaseMeta(tenant.id);
  const graceDays = meta?.gracePeriodDays ?? 5;
  const specialClauses = meta?.specialClauses;

  const rent = unit ? unit.rent_amount : 0;
  const deposit = tenant.deposit || rent;
  const moveInDateFormatted = tenant.move_in_date ? formatDateDDMMYYYY(tenant.move_in_date) : 'Commencement Date';
  const moveOutDateFormatted = tenant.move_out_date ? formatDateDDMMYYYY(tenant.move_out_date) : 'Month-to-Month (Continuous Tenancy)';

  const landlordName = property?.name || companyName || 'The Landlord';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl my-8 overflow-hidden flex flex-col max-h-[92vh]">
        {/* MODAL CONTROLS HEADER (NOT PRINTED) */}
        <div className="py-4 px-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-xs">
              <FileSignature className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Tenancy Agreement Preview
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Official Residential Lease Contract ready for printing or saving as PDF
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* PRINTABLE DOCUMENT BODY */}
        <div className="p-6 sm:p-10 overflow-y-auto flex-1 bg-slate-100/60 dark:bg-slate-950/60">
          <div
            id="printable-lease-agreement"
            ref={printRef}
            className="max-w-2xl mx-auto bg-white text-slate-900 p-8 sm:p-12 rounded-2xl shadow-md border border-slate-200 print:shadow-none print:border-none print:p-0 print:m-0 print:max-w-none text-[12px] leading-relaxed font-serif"
          >
            {/* DOCUMENT HEADER */}
            <div className="text-center pb-6 border-b-2 border-slate-900 space-y-1">
              <h1 className="text-xl sm:text-2xl font-black uppercase tracking-wider font-sans">
                Residential Tenancy Agreement
              </h1>
              <p className="text-xs uppercase tracking-wide text-slate-600 font-sans">
                {property?.name || 'Property Management'} • Kenya
              </p>
            </div>

            {/* PARTIES CLAUSE */}
            <div className="py-5 space-y-3">
              <p>
                <strong>THIS AGREEMENT</strong> is made on this{' '}
                <span className="underline font-sans font-bold">
                  {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
                .
              </p>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 font-sans text-xs">
                <div>
                  <span className="font-bold text-slate-500 uppercase text-[10px] block">Between:</span>
                  <span className="font-bold text-slate-900 text-sm">{landlordName}</span>
                  <span className="text-slate-600"> (hereinafter referred to as the <em>"Landlord"</em>)</span>
                </div>
                <div className="pt-1 border-t border-slate-200">
                  <span className="font-bold text-slate-500 uppercase text-[10px] block">And:</span>
                  <span className="font-bold text-slate-900 text-sm">{tenant.name}</span>
                  <span className="text-slate-600"> (Phone: {tenant.phone}{tenant.email ? `, Email: ${tenant.email}` : ''}) (hereinafter referred to as the <em>"Tenant"</em>)</span>
                </div>
              </div>
            </div>

            {/* CLAUSES */}
            <div className="space-y-4 pt-2">
              <div>
                <h3 className="font-bold uppercase tracking-wider text-xs font-sans text-slate-900 border-b border-slate-200 pb-1 mb-2">
                  1. The Premises
                </h3>
                <p>
                  The Landlord agrees to let and the Tenant agrees to take the residential premises designated as{' '}
                  <strong className="font-sans">Unit {unit ? unit.unit_number : '___'}</strong>
                  {unit?.unit_type && ` (${formatUnitTypeFull(unit.unit_type)})`} situated within{' '}
                  <strong className="font-sans">{property?.name || 'the property'}</strong> (hereinafter called the <em>"Premises"</em>).
                </p>
              </div>

              <div>
                <h3 className="font-bold uppercase tracking-wider text-xs font-sans text-slate-900 border-b border-slate-200 pb-1 mb-2">
                  2. Term of Tenancy
                </h3>
                <p>
                  The tenancy shall commence on <strong className="font-sans">{moveInDateFormatted}</strong> and shall continue until{' '}
                  <strong className="font-sans">{moveOutDateFormatted}</strong>, subject to thirty (30) days written notice of termination by either party.
                </p>
              </div>

              <div>
                <h3 className="font-bold uppercase tracking-wider text-xs font-sans text-slate-900 border-b border-slate-200 pb-1 mb-2">
                  3. Rent & Payments
                </h3>
                <p>
                  The monthly rent shall be <strong className="font-sans">{formatCurrency(rent)}</strong> payable in advance on or before the{' '}
                  <strong className="font-sans">5th day</strong> of each calendar month (Grace period of {graceDays} days applies).
                </p>
              </div>

              <div>
                <h3 className="font-bold uppercase tracking-wider text-xs font-sans text-slate-900 border-b border-slate-200 pb-1 mb-2">
                  4. Security Deposit
                </h3>
                <p>
                  The Tenant has deposited the sum of <strong className="font-sans">{formatCurrency(deposit)}</strong> as security for the due performance of covenants under this agreement. This deposit shall be refundable within 30 days following lawful vacation of the Premises, less deductions for any unpaid rent, utility bills, or repairs resulting from tenant damage.
                </p>
              </div>

              <div>
                <h3 className="font-bold uppercase tracking-wider text-xs font-sans text-slate-900 border-b border-slate-200 pb-1 mb-2">
                  5. Tenant Covenants
                </h3>
                <ul className="list-disc pl-5 space-y-1">
                  <li>To use the Premises solely for private residential purposes.</li>
                  <li>Not to assign, sublet, or part with possession of the Premises without prior written consent.</li>
                  <li>To keep the interior of the Premises in good and tenantable condition.</li>
                  <li>To pay all metered utilities (water, electricity, garbage) consumed on the Premises promptly.</li>
                  <li>To observe reasonable quiet and not cause nuisance to other occupiers of the building.</li>
                </ul>
              </div>

              {specialClauses && (
                <div>
                  <h3 className="font-bold uppercase tracking-wider text-xs font-sans text-slate-900 border-b border-slate-200 pb-1 mb-2">
                    6. Special Conditions & Addendums
                  </h3>
                  <p className="font-sans italic bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs">
                    {specialClauses}
                  </p>
                </div>
              )}
            </div>

            {/* SIGNATURE BLOCKS */}
            <div className="pt-10 mt-6 border-t-2 border-slate-900 grid grid-cols-2 gap-8 font-sans">
              <div className="space-y-4">
                <p className="font-bold text-xs uppercase tracking-wider text-slate-700">Signed by Landlord / Agent:</p>
                <div className="h-14 border-b border-dashed border-slate-400" />
                <div className="space-y-0.5 text-[11px] text-slate-600">
                  <p><strong>Name:</strong> {landlordName}</p>
                  <p><strong>Date:</strong> ________________________</p>
                </div>
              </div>

              <div className="space-y-4">
                <p className="font-bold text-xs uppercase tracking-wider text-slate-700">Signed by Tenant (Lessee):</p>
                <div className="h-14 border-b border-dashed border-slate-400" />
                <div className="space-y-0.5 text-[11px] text-slate-600">
                  <p><strong>Name:</strong> {tenant.name}</p>
                  <p><strong>Date:</strong> ________________________</p>
                </div>
              </div>
            </div>

            {/* FOOTER */}
            <div className="pt-8 text-center text-[10px] text-slate-400 font-sans">
              Generated by Apatma Property Management System • Official Record Copy
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
