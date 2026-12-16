export type TenantStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type UnitStatus = 'VACANT' | 'OCCUPIED' | 'MAINTENANCE';
export type PropertyStatus = 'ACTIVE' | 'ARCHIVED';
export type PropertyRole = 'OWNER' | 'ADMIN' | 'VIEWER';
export type TransferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';

export interface Property {
  id: string;
  organization_id: string;
  name: string;
  address: string;
  property_type?: string;
  image_url?: string;
  status: PropertyStatus;
  created_at?: string;
  // Computed / client-side properties
  userRole?: PropertyRole;
  collaboratorCount?: number;
}

export interface PropertyMember {
  id: string;
  property_id: string;
  user_id: string | null;
  user_email: string;
  role: 'ADMIN' | 'VIEWER';
  status: 'ACTIVE' | 'INVITED';
  invited_by?: string;
  created_at: string;
  user_name?: string;
}

export interface PropertyTransfer {
  id: string;
  property_id: string;
  from_organization_id: string;
  to_organization_id?: string | null;
  initiated_by: string;
  initiated_by_email?: string;
  recipient_email: string;
  status: TransferStatus;
  transfer_notes?: string | null;
  revoke_collaborators: boolean;
  created_at: string;
  expires_at: string;
  completed_at?: string | null;
  // Joins
  property?: Property;
}

export interface PropertyAuditLog {
  id: string;
  property_id: string;
  actor_id: string;
  actor_email?: string;
  action: string;
  details: Record<string, any>;
  created_at: string;
}

export interface Unit {
  id: string;
  property_id: string;
  unit_number: string;
  unit_type?: string;
  floor_number?: string;
  rent_amount: number;
  garbage_amount?: number;
  status: UnitStatus;
  created_at?: string;
  properties?: Property;
}

export interface Tenant {
  id: string;
  organization_id: string;
  unit_id: string | null;
  name: string;
  phone: string;
  whatsapp_number: string | null;
  email: string | null;
  move_in_date: string | null;
  move_out_date: string | null;
  deposit: number;
  status: TenantStatus;
  created_at: string;
  units?: Unit | null;
}

export interface TenantFormData {
  name: string;
  phone: string;
  whatsapp_number: string;
  email: string;
  deposit: number;
  status: TenantStatus;
  unit_id: string | null;
  move_in_date: string;
}

export type MaintenanceCategory =
  | 'PLUMBING'
  | 'ELECTRICAL'
  | 'CARPENTRY'
  | 'APPLIANCE'
  | 'PAINTING'
  | 'SECURITY'
  | 'HVAC'
  | 'GENERAL';

export type MaintenancePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'EMERGENCY';

export type MaintenanceStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'WAITING_PARTS'
  | 'RESOLVED'
  | 'CANCELLED';

export type LeaseDocumentStatus = 'SIGNED' | 'DRAFT' | 'REVIEW';

export interface LeaseDocument {
  id: string;
  organization_id: string;
  tenant_id: string;
  property_id?: string;
  file_name: string;
  file_size: number;
  file_type: string;
  storage_path: string;
  status: LeaseDocumentStatus;
  notes?: string;
  uploaded_by?: string;
  created_at: string;
  updated_at: string;
  // Client-side computed
  publicUrl?: string;
}

export interface MaintenanceRequest {
  id: string;
  organization_id?: string;
  property_id: string;
  unit_id: string | null;
  tenant_id: string | null;
  tenant_name: string;
  tenant_phone: string;
  unit_number: string;
  title: string;
  description: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  estimated_cost?: number;
  actual_cost?: number;
  assigned_to?: string; // Technician or contractor name/phone
  assigned_phone?: string;
  scheduled_date?: string | null;
  reported_at: string;
  resolved_at?: string | null;
  notes?: string;
  images?: string[];
  created_at?: string;
}
