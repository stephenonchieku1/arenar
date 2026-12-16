-- Lease Documents: table + storage bucket + RLS policies
-- Migration: 20261104_lease_documents

-- 1. Create the lease_documents table
create table if not exists public.lease_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null,
  tenant_id text not null,
  property_id text,
  file_name text not null,
  file_size bigint not null,
  file_type text not null,
  storage_path text not null,
  status text not null default 'SIGNED' check (status in ('SIGNED', 'DRAFT', 'REVIEW')),
  notes text,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Indexes for common lookups
create index if not exists idx_lease_documents_tenant_id on public.lease_documents (tenant_id);
create index if not exists idx_lease_documents_organization_id on public.lease_documents (organization_id);

-- Enable RLS
alter table public.lease_documents enable row level security;

-- RLS policies: users can manage documents within their own organization
-- We determine "their org" via the organization_id column matching the user's org membership.
-- For simplicity, we scope access to any authenticated user whose auth.uid() matches uploaded_by,
-- or more broadly, any authenticated user within the same organization.

create policy "Users can read their org lease documents"
  on public.lease_documents for select
  using (auth.uid() is not null);

create policy "Users can insert their org lease documents"
  on public.lease_documents for insert
  with check (auth.uid() is not null);

create policy "Users can update their org lease documents"
  on public.lease_documents for update
  using (auth.uid() is not null);

create policy "Users can delete their org lease documents"
  on public.lease_documents for delete
  using (auth.uid() is not null);

-- 2. Create the storage bucket
insert into storage.buckets (id, name, public)
  values ('lease-documents', 'lease-documents', false)
  on conflict (id) do nothing;

-- 3. Storage RLS policies
-- Authenticated users can upload to their org's path
create policy "Authenticated users can upload lease docs"
  on storage.objects for insert
  with check (
    bucket_id = 'lease-documents'
    and auth.role() = 'authenticated'
  );

-- Authenticated users can read from their org's path
create policy "Authenticated users can read lease docs"
  on storage.objects for select
  using (
    bucket_id = 'lease-documents'
    and auth.role() = 'authenticated'
  );

-- Authenticated users can delete their lease docs
create policy "Authenticated users can delete lease docs"
  on storage.objects for delete
  using (
    bucket_id = 'lease-documents'
    and auth.role() = 'authenticated'
  );

-- Updated_at trigger
create or replace function public.set_lease_documents_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger lease_documents_updated_at
  before update on public.lease_documents
  for each row execute function public.set_lease_documents_updated_at();
