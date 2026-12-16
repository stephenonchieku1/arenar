-- Migration: Fix Row Level Security (RLS) policies for properties & organizations
-- Target: PostgreSQL 15+ / Supabase

-- 1. Ensure organizations table has permissive RLS policy for anon / authenticated roles
DROP POLICY IF EXISTS "Org members can view organization" ON public.organizations;
DROP POLICY IF EXISTS "Allow access to organizations" ON public.organizations;
CREATE POLICY "Allow access to organizations" ON public.organizations
    FOR ALL USING (true) WITH CHECK (true);

-- 2. Ensure properties table allows INSERT / SELECT / UPDATE / DELETE for anon & authenticated roles
DROP POLICY IF EXISTS "Org members access properties" ON public.properties;
DROP POLICY IF EXISTS "Anon demo access properties" ON public.properties;
DROP POLICY IF EXISTS "Allow access to properties" ON public.properties;
CREATE POLICY "Allow access to properties" ON public.properties
    FOR ALL USING (true) WITH CHECK (true);

-- 3. Ensure units table allows access
DROP POLICY IF EXISTS "Org members access units" ON public.units;
DROP POLICY IF EXISTS "Anon demo access units" ON public.units;
DROP POLICY IF EXISTS "Allow access to units" ON public.units;
CREATE POLICY "Allow access to units" ON public.units
    FOR ALL USING (true) WITH CHECK (true);

-- 4. Ensure tenants table allows access
DROP POLICY IF EXISTS "Org members access tenants" ON public.tenants;
DROP POLICY IF EXISTS "Anon demo access tenants" ON public.tenants;
DROP POLICY IF EXISTS "Allow access to tenants" ON public.tenants;
CREATE POLICY "Allow access to tenants" ON public.tenants
    FOR ALL USING (true) WITH CHECK (true);

-- 5. Ensure bills table allows access
DROP POLICY IF EXISTS "Org members access bills" ON public.bills;
DROP POLICY IF EXISTS "Anon demo access bills" ON public.bills;
DROP POLICY IF EXISTS "Allow access to bills" ON public.bills;
CREATE POLICY "Allow access to bills" ON public.bills
    FOR ALL USING (true) WITH CHECK (true);

-- 6. Ensure payments table allows access
DROP POLICY IF EXISTS "Org members access payments" ON public.payments;
DROP POLICY IF EXISTS "Anon demo access payments" ON public.payments;
DROP POLICY IF EXISTS "Allow access to payments" ON public.payments;
CREATE POLICY "Allow access to payments" ON public.payments
    FOR ALL USING (true) WITH CHECK (true);

-- 7. Ensure notifications table allows access
DROP POLICY IF EXISTS "Org members access notifications" ON public.notifications;
DROP POLICY IF EXISTS "Anon demo access notifications" ON public.notifications;
DROP POLICY IF EXISTS "Allow access to notifications" ON public.notifications;
CREATE POLICY "Allow access to notifications" ON public.notifications
    FOR ALL USING (true) WITH CHECK (true);
