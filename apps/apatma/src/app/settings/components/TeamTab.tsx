'use client';

import React, { useState } from 'react';
import { Users, ArrowRightLeft, Building2, UserCheck, Shield } from 'lucide-react';
import { Property } from '../../../types/database';
import { PropertyCollaboratorsModal } from '../../../components/PropertyCollaboratorsModal';
import { PropertyTransferModal } from '../../../components/PropertyTransferModal';

interface TeamTabProps {
  properties: Property[];
  units: any[];
  tenants: any[];
  user: any;
  onRefresh?: () => void;
}

export const TeamTab: React.FC<TeamTabProps> = React.memo(
  ({ properties, units, tenants, user, onRefresh }) => {
    const [collabTargetProperty, setCollabTargetProperty] = useState<Property | null>(null);
    const [transferTargetProperty, setTransferTargetProperty] = useState<Property | null>(null);

    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7 space-y-6 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Team Access & Property Handover
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Invite staff or caretakers to collaborate on specific properties, or transfer management of a building to another registered user.
          </p>
        </div>

        <div className="space-y-4 pt-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
            <span>Managed Properties ({properties.length})</span>
            <span className="text-[11px] text-slate-400 font-normal">Property-Level Permissions</span>
          </div>

          {properties.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              <Building2 className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs text-slate-500 font-medium">No properties found in your portfolio.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {properties.map((p) => {
              const propUnitsCount = units.filter((u) => u.property_id === p.id).length;
              const propTenantsCount = tenants.filter((t) =>
                units.some((u) => u.property_id === p.id && u.id === t.unit_id)
              ).length;

              return (
                <div
                  key={p.id}
                  className="bg-slate-50/70 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all hover:border-slate-300 dark:hover:border-slate-700"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-slate-900 dark:text-white block truncate">
                        {p.name}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 block truncate mt-0.5">
                        {p.address || 'Standard Property'} · {propUnitsCount} Units · {propTenantsCount} Tenants
                      </span>
                    </div>
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                      Owner
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setCollabTargetProperty(p)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
                    >
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      <span>Collaborators</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTransferTargetProperty(p)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 hover:bg-black dark:hover:bg-sky-500 text-white text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 text-white" />
                      <span>Transfer</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Collaborators Modal */}
      {collabTargetProperty && (
        <PropertyCollaboratorsModal
          isOpen={!!collabTargetProperty}
          onClose={() => setCollabTargetProperty(null)}
          property={collabTargetProperty}
          currentUserId={user?.id}
          currentUserEmail={user?.email}
          onUpdated={onRefresh}
        />
      )}

      {/* Transfer Handshake Modal */}
      {transferTargetProperty && (
        <PropertyTransferModal
          isOpen={!!transferTargetProperty}
          onClose={() => setTransferTargetProperty(null)}
          property={transferTargetProperty}
          currentUserId={user?.id}
          currentUserEmail={user?.email}
          currentOrgId={transferTargetProperty.organization_id}
          unitsCount={units.filter((u) => u.property_id === transferTargetProperty.id).length}
          tenantsCount={
            tenants.filter((t) =>
              units.some((u) => u.property_id === transferTargetProperty.id && u.id === t.unit_id)
            ).length
          }
          onUpdated={onRefresh}
        />
      )}
    </div>
  );
});

TeamTab.displayName = 'TeamTab';
