-- ==============================================================================
-- APATMA PROPERTY COLLABORATION & TRANSFER MIGRATION
-- ==============================================================================

-- 1. Property Members / Collaborators Table
CREATE TABLE IF NOT EXISTS public.property_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'VIEWER')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INVITED')),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (property_id, user_email)
);

CREATE INDEX IF NOT EXISTS idx_property_members_prop_id ON public.property_members(property_id);
CREATE INDEX IF NOT EXISTS idx_property_members_user_email ON public.property_members(user_email);
CREATE INDEX IF NOT EXISTS idx_property_members_user_id ON public.property_members(user_id);

-- 2. Property Transfers Table
CREATE TABLE IF NOT EXISTS public.property_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  from_organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  to_organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  initiated_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED')),
  transfer_notes TEXT,
  revoke_collaborators BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_property_transfers_prop_id ON public.property_transfers(property_id);
CREATE INDEX IF NOT EXISTS idx_property_transfers_recipient ON public.property_transfers(recipient_email);
CREATE INDEX IF NOT EXISTS idx_property_transfers_status ON public.property_transfers(status);

-- 3. Property Audit Logs Table
CREATE TABLE IF NOT EXISTS public.property_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_property_audit_logs_prop_id ON public.property_audit_logs(property_id);

-- 4. Enable RLS
ALTER TABLE public.property_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_audit_logs ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies
-- Property Members policies
DROP POLICY IF EXISTS "Allow authenticated users to read property members" ON public.property_members;
CREATE POLICY "Allow authenticated users to read property members"
  ON public.property_members FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow authenticated users to manage property members" ON public.property_members;
CREATE POLICY "Allow authenticated users to manage property members"
  ON public.property_members FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Property Transfers policies
DROP POLICY IF EXISTS "Allow authenticated users to read property transfers" ON public.property_transfers;
CREATE POLICY "Allow authenticated users to read property transfers"
  ON public.property_transfers FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow authenticated users to manage property transfers" ON public.property_transfers;
CREATE POLICY "Allow authenticated users to manage property transfers"
  ON public.property_transfers FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Property Audit Logs policies
DROP POLICY IF EXISTS "Allow authenticated users to read and insert audit logs" ON public.property_audit_logs;
CREATE POLICY "Allow authenticated users to read and insert audit logs"
  ON public.property_audit_logs FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
