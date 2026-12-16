import React from 'react';
import {
  Globe,
  User,
  Building,
  Palette,
  DollarSign,
  CreditCard,
  Shield,
  Users,
} from 'lucide-react';

export type SettingsTab =
  | 'general'
  | 'profile'
  | 'organization'
  | 'team'
  | 'billing'
  | 'payments'
  | 'appearance'
  | 'security';

export interface SettingsNavItem {
  id: SettingsTab;
  label: string;
  breadcrumb: string;
  title: string;
  description: string;
  icon: React.ElementType;
}

export const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  {
    id: 'organization',
    label: 'Organization',
    breadcrumb: 'ORGANIZATION',
    title: 'Agency & Organization Profile',
    description: 'Manage property management brand details, registration, tax PINs, and company contacts.',
    icon: Building,
  },
  {
    id: 'team',
    label: 'Team & Handover',
    breadcrumb: 'TEAM & HANDOVER',
    title: 'Collaborators & Property Transfers',
    description: 'Manage property-level staff access, viewer roles, and property ownership transfers.',
    icon: Users,
  },
  {
    id: 'profile',
    label: 'Profile & Account',
    breadcrumb: 'PROFILE & ACCOUNT',
    title: 'Profile & Personal Details',
    description: 'Manage your personal contact details, role credentials, and access passwords.',
    icon: User,
  },
  {
    id: 'general',
    label: 'General',
    breadcrumb: 'GENERAL',
    title: 'General Preferences',
    description: 'Configure regional preferences, default currency, timezones, and automated invoice schedules.',
    icon: Globe,
  },
  {
    id: 'billing',
    label: 'Billing Rules',
    breadcrumb: 'BILLING RULES',
    title: 'Billing Rules & Tariffs',
    description: 'Configure move-in deposits, automated late fees, rent due dates, and standard unit rates.',
    icon: DollarSign,
  },
  {
    id: 'payments',
    label: 'Payment Channels',
    breadcrumb: 'PAYMENT CHANNELS',
    title: 'Payment Channels & Gateways',
    description: 'Configure M-Pesa paybills, till numbers, bank accounts, and tenant payment instructions.',
    icon: CreditCard,
  },
  {
    id: 'appearance',
    label: 'Appearance',
    breadcrumb: 'APPEARANCE',
    title: 'Appearance & Theme',
    description: 'Choose your preferred visual theme, contrast, and dark mode display settings.',
    icon: Palette,
  },
  {
    id: 'security',
    label: 'Security',
    breadcrumb: 'SECURITY',
    title: 'Security & Safeguards',
    description: 'Enforce critical deletion confirmation safeguards and account security protections.',
    icon: Shield,
  },
];

export const CURRENCIES = [
  { code: 'KES', symbol: 'Ksh', name: 'Kenyan Shilling' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'UGX', symbol: 'USh', name: 'Ugandan Shilling' },
  { code: 'TZS', symbol: 'TSh', name: 'Tanzanian Shilling' },
  { code: 'RWF', symbol: 'FRw', name: 'Rwandan Franc' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand' },
];

export const TIMEZONES = [
  { value: 'Africa/Nairobi', label: 'Nairobi, Kampala, Dar es Salaam (EAT UTC+3)' },
  { value: 'Africa/Kigali', label: 'Kigali, Bujumbura (CAT UTC+2)' },
  { value: 'Africa/Johannesburg', label: 'Johannesburg, Pretoria (SAST UTC+2)' },
  { value: 'UTC', label: 'Coordinated Universal Time (UTC+0)' },
  { value: 'Europe/London', label: 'London, Dublin (GMT/BST UTC+1)' },
  { value: 'America/New_York', label: 'New York, Toronto (EST UTC-5)' },
  { value: 'Asia/Dubai', label: 'Dubai, Abu Dhabi (GST UTC+4)' },
];

export const LANGUAGES = [
  { code: 'en', label: 'English (Default)' },
  { code: 'sw', label: 'Kiswahili' },
  { code: 'fr', label: 'Français' },
];

export const DATE_FORMATS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (e.g. 12/10/2026)' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (e.g. 2026-10-12 - ISO)' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (e.g. 10/12/2026)' },
];
