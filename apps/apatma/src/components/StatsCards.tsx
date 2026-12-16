'use client';

import React from 'react';
import { Users, Building2, CheckCircle2, DoorOpen } from 'lucide-react';
import { Tenant, Unit } from '../types/database';

interface StatsCardsProps {
  tenants: Tenant[];
  units?: Unit[];
}

export const StatsCards: React.FC<StatsCardsProps> = ({ tenants, units = [] }) => {
  const totalTenants = tenants.length;
  const activeTenants = tenants.filter((t) => t.status === 'ACTIVE').length;
  const unitsOccupied = tenants.filter((t) => t.unit_id != null).length;
  const totalUnits = units.length > 0 ? units.length : Math.max(unitsOccupied, totalTenants);
  const vacantUnits = Math.max(0, totalUnits - unitsOccupied);
  const occupancyRate = totalUnits > 0 ? Math.round((unitsOccupied / totalUnits) * 100) : 0;

  const cards = [
    {
      title: 'Total Tenants',
      value: totalTenants.toString(),
      subtext: `${activeTenants} Active`,
      icon: Users,
      iconColor: 'text-sky-600 dark:text-sky-400',
      iconBg: 'bg-sky-50 dark:bg-sky-950/50',
    },
    {
      title: 'Total Units',
      value: totalUnits.toString(),
      subtext: `${totalUnits} Units`,
      icon: Building2,
      iconColor: 'text-indigo-600 dark:text-indigo-400',
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/50',
    },
    {
      title: 'Occupied Units',
      value: unitsOccupied.toString(),
      subtext: `${occupancyRate}% Occupancy`,
      icon: CheckCircle2,
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      title: 'Vacant Units',
      value: vacantUnits.toString(),
      subtext: vacantUnits === 0 ? 'Fully Occupied' : `${vacantUnits} Vacant`,
      icon: DoorOpen,
      iconColor: 'text-amber-600 dark:text-amber-400',
      iconBg: 'bg-amber-50 dark:bg-amber-950/50',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <div
            key={idx}
            className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                {card.title}
              </span>
              <div className={`w-6 h-6 rounded-lg ${card.iconBg} flex items-center justify-center shrink-0`}>
                <Icon className={`w-3.5 h-3.5 ${card.iconColor}`} />
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-1">
              <span
                suppressHydrationWarning
                className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                {card.value}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {card.subtext}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
