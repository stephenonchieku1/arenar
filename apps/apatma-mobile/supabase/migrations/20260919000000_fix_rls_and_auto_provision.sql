-- Migration: Fix RLS policies to scope by org membership, auto-provision org on signup
-- Target: PostgreSQL 15+ / Supabase
-- Date: 2026-09-19

-- =============================================================================
-- SECTION 1: DROP all permissive "allow everything" policies
-- =============================================================================

DROP POLICY IF EXISTS "Allow access to organizations" ON public.organizations;
DROP POLICY IF EXISTS "Allow access to properties"    ON public.properties;
DROP POLICY IF EXISTS "Allow access to units"         ON public.units;
DROP POLICY IF EXISTS "Allow access to tenants"       ON public.tenants;
DROP POLICY IF EXISTS "Allow access to bills"         ON public.bills;
DROP POLICY IF EXISTS "Allow access to payments"      ON public.payments;
DROP POLICY IF EXISTS "Allow access to notifications" ON public.notifications;

-- Also drop any leftover demo policies
DROP POLICY IF EXISTS "Anon demo access properties"    ON public.properties;
DROP POLICY IF EXISTS "Anon demo access units"         ON public.units;
DROP POLICY IF EXISTS "Anon demo access tenants"       ON public.tenants;
DROP POLICY IF EXISTS "Anon demo access bills"         ON public.bills;
DROP POLICY IF EXISTS "Anon demo access payments"      ON public.payments;
DROP POLICY IF EXISTS "Anon demo access notifications" ON public.notifications;

-- =============================================================================
-- SECTION 2: Recreate the org-membership helper function (idempotent)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_org_member(org_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.organization_members om
    JOIN public.users u ON u.id = om.user_id
    WHERE om.organization_id = org_id
      AND u.auth_user_id = auth.uid()
      AND om.status = 'ACTIVE'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================================
-- SECTION 3: Restore proper scoped RLS policies
-- =============================================================================

-- organizations: only see orgs you are a member of
DROP POLICY IF EXISTS "Org members can view organization" ON public.organizations;
CREATE POLICY "Org members can view organization" ON public.organizations
  FOR ALL USING (public.is_org_member(id));

-- organization_members: only see memberships in your orgs
DROP POLICY IF EXISTS "Org members can view membership list" ON public.organization_members;
CREATE POLICY "Org members can view membership list" ON public.organization_members
  FOR SELECT USING (public.is_org_member(organization_id));

-- properties: only see properties belonging to your orgs
DROP POLICY IF EXISTS "Org members access properties" ON public.properties;
CREATE POLICY "Org members access properties" ON public.properties
  FOR ALL USING (public.is_org_member(organization_id));

-- units: only see units in properties belonging to your orgs
DROP POLICY IF EXISTS "Org members access units" ON public.units;
CREATE POLICY "Org members access units" ON public.units
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.id = units.property_id
        AND public.is_org_member(p.organization_id)
    )
  );

-- tenants: only see tenants belonging to your orgs
DROP POLICY IF EXISTS "Org members access tenants" ON public.tenants;
CREATE POLICY "Org members access tenants" ON public.tenants
  FOR ALL USING (public.is_org_member(organization_id));

-- bills: only see bills belonging to your orgs
DROP POLICY IF EXISTS "Org members access bills" ON public.bills;
CREATE POLICY "Org members access bills" ON public.bills
  FOR ALL USING (public.is_org_member(organization_id));

-- payments: only see payments belonging to your orgs
DROP POLICY IF EXISTS "Org members access payments" ON public.payments;
CREATE POLICY "Org members access payments" ON public.payments
  FOR ALL USING (public.is_org_member(organization_id));

-- notifications: only see notifications belonging to your orgs
DROP POLICY IF EXISTS "Org members access notifications" ON public.notifications;
CREATE POLICY "Org members access notifications" ON public.notifications
  FOR ALL USING (public.is_org_member(organization_id));

-- =============================================================================
-- SECTION 4: Auto-provision a public.users row, org, and org_member on signup
-- =============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
DECLARE
  new_user_id    UUID;
  new_org_id     UUID;
  user_name      TEXT;
  user_email     TEXT;
BEGIN
  user_email := NEW.email;
  user_name  := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(user_email, '@', 1)
  );

  -- 1. Create row in public.users linked to auth.users
  INSERT INTO public.users (auth_user_id, name, email)
  VALUES (NEW.id, user_name, user_email)
  ON CONFLICT (auth_user_id) DO NOTHING
  RETURNING id INTO new_user_id;

  -- If already existed (ON CONFLICT), fetch the existing id
  IF new_user_id IS NULL THEN
    SELECT id INTO new_user_id FROM public.users WHERE auth_user_id = NEW.id;
  END IF;

  -- 2. Create a personal organization for this user
  INSERT INTO public.organizations (name, type, owner_id)
  VALUES (user_name || '''s Portfolio', 'PROPERTY_MANAGEMENT', new_user_id)
  RETURNING id INTO new_org_id;

  -- 3. Add user as OWNER of their org
  INSERT INTO public.organization_members (organization_id, user_id, role, status)
  VALUES (new_org_id, new_user_id, 'OWNER', 'ACTIVE');

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Attach trigger to auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- =============================================================================
-- SECTION 5: Back-fill existing auth users who have no public.users row
-- =============================================================================
-- This inserts public.users + org + org_member for any existing auth users
-- that were created before this trigger existed.

DO $$
DECLARE
  r RECORD;
  existing_user_id UUID;
  new_user_id      UUID;
  new_org_id       UUID;
  user_name        TEXT;
BEGIN
  FOR r IN
    SELECT au.id AS auth_id, au.email, au.raw_user_meta_data
    FROM auth.users au
    WHERE NOT EXISTS (
      SELECT 1 FROM public.users pu WHERE pu.auth_user_id = au.id
    )
  LOOP
    user_name := COALESCE(
      r.raw_user_meta_data->>'full_name',
      r.raw_user_meta_data->>'name',
      split_part(r.email, '@', 1)
    );

    INSERT INTO public.users (auth_user_id, name, email)
    VALUES (r.auth_id, user_name, r.email)
    RETURNING id INTO new_user_id;

    -- Only provision an org if the user has no org membership at all
    IF NOT EXISTS (
      SELECT 1 FROM public.organization_members om
      JOIN public.users u ON u.id = om.user_id
      WHERE u.auth_user_id = r.auth_id
    ) THEN
      INSERT INTO public.organizations (name, type, owner_id)
      VALUES (user_name || '''s Portfolio', 'PROPERTY_MANAGEMENT', new_user_id)
      RETURNING id INTO new_org_id;

      INSERT INTO public.organization_members (organization_id, user_id, role, status)
      VALUES (new_org_id, new_user_id, 'OWNER', 'ACTIVE');
    END IF;
  END LOOP;
END;
$$;
