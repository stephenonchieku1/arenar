-- Migration: Allow Anon / Demo access policies for development and demo org
-- Target: PostgreSQL 15+ / Supabase

-- Create demo organization if it doesn't exist
INSERT INTO public.organizations (id, name, type)
VALUES ('00000000-0000-0000-0000-000000000001', 'Arenar Demo Organization', 'PROPERTY_MANAGEMENT')
ON CONFLICT (id) DO NOTHING;

-- Grant public / anon access for demo organization tables if unauthenticated
CREATE POLICY "Anon demo access properties" ON public.properties
    FOR ALL USING (organization_id = '00000000-0000-0000-0000-000000000001' OR auth.role() = 'anon' OR auth.role() = 'authenticated');

CREATE POLICY "Anon demo access units" ON public.units
    FOR ALL USING (auth.role() = 'anon' OR auth.role() = 'authenticated');

CREATE POLICY "Anon demo access tenants" ON public.tenants
    FOR ALL USING (organization_id = '00000000-0000-0000-0000-000000000001' OR auth.role() = 'anon' OR auth.role() = 'authenticated');

CREATE POLICY "Anon demo access bills" ON public.bills
    FOR ALL USING (organization_id = '00000000-0000-0000-0000-000000000001' OR auth.role() = 'anon' OR auth.role() = 'authenticated');

CREATE POLICY "Anon demo access payments" ON public.payments
    FOR ALL USING (organization_id = '00000000-0000-0000-0000-000000000001' OR auth.role() = 'anon' OR auth.role() = 'authenticated');

CREATE POLICY "Anon demo access notifications" ON public.notifications
    FOR ALL USING (organization_id = '00000000-0000-0000-0000-000000000001' OR auth.role() = 'anon' OR auth.role() = 'authenticated');
