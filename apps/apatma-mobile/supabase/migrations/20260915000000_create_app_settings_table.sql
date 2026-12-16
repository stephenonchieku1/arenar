-- Migration: Create app_settings table for default pricing & rates
-- Target: PostgreSQL 15+ / Supabase

CREATE TABLE IF NOT EXISTS public.app_settings (
    id TEXT PRIMARY KEY DEFAULT 'default_settings',
    organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    default_garbage_fee NUMERIC(12, 2) DEFAULT 200.00,
    default_water_rate NUMERIC(12, 2) DEFAULT 150.00,
    rent_bedsitter NUMERIC(12, 2) DEFAULT 8000.00,
    rent_1bd NUMERIC(12, 2) DEFAULT 12000.00,
    rent_2bd NUMERIC(12, 2) DEFAULT 18000.00,
    rent_3bd NUMERIC(12, 2) DEFAULT 25000.00,
    rent_studio NUMERIC(12, 2) DEFAULT 10000.00,
    rent_commercial NUMERIC(12, 2) DEFAULT 30000.00,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anon access app_settings" ON public.app_settings
    FOR ALL USING (auth.role() = 'anon' OR auth.role() = 'authenticated');
