/**
 * Lease Document Storage Service
 * Cloud-backed storage pipeline using Supabase Storage + lease_documents table,
 * with graceful fallback and backward compatibility.
 */

import { supabase } from './supabase';
import type { LeaseDocument, LeaseDocumentStatus } from '../types/database';

export type { LeaseDocument, LeaseDocumentStatus };

const BUCKET = 'lease-documents';
const SIGNED_URL_EXPIRY = 3600; // 1 hour in seconds

// ─── Legacy Types for Backward Compatibility ─────────────────────────────────

export interface LegacyLeaseDocument {
  id: string;
  tenantId: string;
  propertyId?: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  dataUrl: string;
  uploadedAt: string;
  notes?: string;
  status?: LeaseDocumentStatus;
}

/** @deprecated Use LeaseDocument from types/database instead. */
export interface LeaseMeta {
  tenantId: string;
  propertyId?: string;
  leaseDurationMonths?: number;
  gracePeriodDays?: number;
  lateFeePercent?: number;
  specialClauses?: string;
  signedDate?: string;
  renewalNoticeDays?: number;
  lastRenewedAt?: string;
}

// ─── Core Supabase Storage Pipeline ──────────────────────────────────────────

/**
 * Upload a file to Supabase Storage and create a corresponding DB record.
 */
export async function uploadLeaseDocument(params: {
  tenantId: string;
  organizationId: string;
  propertyId?: string;
  file: File;
  status?: LeaseDocumentStatus;
  notes?: string;
}): Promise<LeaseDocument> {
  const { tenantId, organizationId, propertyId, file, status = 'SIGNED', notes } = params;

  // Build a safe storage path: orgId/tenantId/timestamp_filename
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${organizationId || 'default'}/${tenantId}/${Date.now()}_${sanitizedName}`;

  // 1. Upload file to Supabase Storage
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Failed to upload document to storage: ${uploadError.message}`);
  }

  // 2. Get current auth user
  const { data: { user } } = await supabase.auth.getUser();

  // 3. Insert metadata row into lease_documents table
  const { data, error: insertError } = await supabase
    .from('lease_documents')
    .insert({
      organization_id: organizationId || 'default',
      tenant_id: tenantId,
      property_id: propertyId || null,
      file_name: file.name,
      file_size: file.size,
      file_type: file.type || 'application/octet-stream',
      storage_path: storagePath,
      status,
      notes: notes || null,
      uploaded_by: user?.id || null,
    })
    .select()
    .single();

  if (insertError || !data) {
    // Attempt rollback from storage if DB record failed
    await supabase.storage.from(BUCKET).remove([storagePath]);
    throw new Error(`Failed to save document record: ${insertError?.message || 'No data returned'}`);
  }

  const createdDoc = data as LeaseDocument;

  // Attach signed URL for immediate preview
  try {
    const publicUrl = await getDocumentPreviewUrl(createdDoc.storage_path);
    return { ...createdDoc, publicUrl };
  } catch {
    return createdDoc;
  }
}

/**
 * Get all documents for a tenant (returns metadata + signed URLs).
 */
export async function getLeaseDocuments(tenantId: string): Promise<LeaseDocument[]> {
  try {
    const { data, error } = await supabase
      .from('lease_documents')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn(`Could not load lease documents from database: ${error.message}`);
      return [];
    }

    if (!data || data.length === 0) {
      return [];
    }

    // Attach signed URLs for previewing
    const docs = await Promise.all(
      (data as LeaseDocument[]).map(async (doc) => {
        try {
          const url = await getDocumentPreviewUrl(doc.storage_path);
          return { ...doc, publicUrl: url };
        } catch {
          return doc;
        }
      })
    );

    return docs;
  } catch (err) {
    console.warn('Error reading lease documents:', err);
    return [];
  }
}

/**
 * Get a single document by ID.
 */
export async function getLeaseDocumentById(docId: string): Promise<LeaseDocument | null> {
  const { data, error } = await supabase
    .from('lease_documents')
    .select('*')
    .eq('id', docId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null; // Not found
    throw new Error(`Failed to fetch document: ${error.message}`);
  }

  if (!data) return null;

  const doc = data as LeaseDocument;
  try {
    const url = await getDocumentPreviewUrl(doc.storage_path);
    return { ...doc, publicUrl: url };
  } catch {
    return doc;
  }
}

/**
 * Delete a document (removes from storage + DB).
 */
export async function deleteLeaseDocument(docId: string): Promise<void> {
  // 1. Fetch the record to get the storage path
  const { data, error: fetchError } = await supabase
    .from('lease_documents')
    .select('storage_path')
    .eq('id', docId)
    .single();

  if (fetchError || !data) {
    throw new Error(`Document not found: ${fetchError?.message || 'No data'}`);
  }

  // 2. Remove file from storage
  const { error: storageError } = await supabase.storage
    .from(BUCKET)
    .remove([data.storage_path]);

  if (storageError) {
    console.warn(`Failed to remove file from storage: ${storageError.message}`);
  }

  // 3. Delete the DB row
  const { error: deleteError } = await supabase
    .from('lease_documents')
    .delete()
    .eq('id', docId);

  if (deleteError) {
    throw new Error(`Failed to delete document record: ${deleteError.message}`);
  }
}

/**
 * Update document metadata (status, notes).
 */
export async function updateLeaseDocument(
  docId: string,
  updates: { status?: LeaseDocumentStatus; notes?: string }
): Promise<LeaseDocument> {
  const { data, error } = await supabase
    .from('lease_documents')
    .update(updates)
    .eq('id', docId)
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to update document: ${error?.message || 'No data returned'}`);
  }

  return data as LeaseDocument;
}

/**
 * Get a temporary signed download URL for a document.
 */
export async function getDocumentDownloadUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY, {
      download: true,
    });

  if (error || !data?.signedUrl) {
    throw new Error(`Failed to create download URL: ${error?.message || 'No URL returned'}`);
  }

  return data.signedUrl;
}

/**
 * Get a temporary signed URL for inline preview.
 */
export async function getDocumentPreviewUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY);

  if (error || !data?.signedUrl) {
    throw new Error(`Failed to create preview URL: ${error?.message || 'No URL returned'}`);
  }

  return data.signedUrl;
}

/**
 * Get document count/status index for a set of tenant IDs (for fast badge rendering).
 * Returns a map of tenantId -> basic document info + count.
 */
export async function getDocumentIndex(
  tenantIds: string[]
): Promise<Record<string, { fileName: string; fileSize: number; fileType: string; status: string; docCount: number }>> {
  if (!tenantIds.length) return {};

  try {
    const { data, error } = await supabase
      .from('lease_documents')
      .select('tenant_id, file_name, file_size, file_type, status, created_at')
      .in('tenant_id', tenantIds)
      .order('created_at', { ascending: false });

    if (error || !data) {
      return {};
    }

    const index: Record<string, { fileName: string; fileSize: number; fileType: string; status: string; docCount: number }> = {};

    for (const row of data) {
      if (!index[row.tenant_id]) {
        index[row.tenant_id] = {
          fileName: row.file_name,
          fileSize: row.file_size,
          fileType: row.file_type,
          status: row.status,
          docCount: 1,
        };
      } else {
        index[row.tenant_id].docCount++;
      }
    }

    return index;
  } catch {
    return {};
  }
}

// ─── Formatting Helper ───────────────────────────────────────────────────────

/**
 * Format bytes to readable string (e.g. 1.2 MB).
 */
export function formatFileSize(bytes: number): string {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// ─── Backward-Compatible Shim Functions ──────────────────────────────────────

/**
 * Shim for saving a document using data URL or fallback to IndexedDB/localStorage.
 */
export async function saveLeaseDocument(
  tenantId: string,
  docData: {
    fileName: string;
    fileSize: number;
    fileType: string;
    dataUrl: string;
    notes?: string;
    propertyId?: string;
    status?: LeaseDocumentStatus;
  }
): Promise<LegacyLeaseDocument> {
  // Save to localStorage index for immediate local availability
  try {
    if (typeof window !== 'undefined') {
      const map = getStoredDocumentIndex();
      map[tenantId] = {
        fileName: docData.fileName,
        fileSize: docData.fileSize,
        fileType: docData.fileType,
        uploadedAt: new Date().toISOString(),
        status: docData.status || 'SIGNED',
      };
      localStorage.setItem('apatma_lease_docs_index', JSON.stringify(map));
      window.dispatchEvent(new Event('apatma_lease_docs_changed'));
    }
  } catch {}

  // Attempt to convert dataUrl to File and upload to Supabase
  try {
    const res = await fetch(docData.dataUrl);
    const blob = await res.blob();
    const file = new File([blob], docData.fileName, { type: docData.fileType });

    const saved = await uploadLeaseDocument({
      tenantId,
      organizationId: docData.propertyId || 'default',
      file,
      status: docData.status,
      notes: docData.notes,
    });

    return {
      id: saved.id,
      tenantId: saved.tenant_id,
      propertyId: saved.property_id,
      fileName: saved.file_name,
      fileSize: saved.file_size,
      fileType: saved.file_type,
      dataUrl: saved.publicUrl || docData.dataUrl,
      uploadedAt: saved.created_at,
      notes: saved.notes,
      status: saved.status,
    };
  } catch (err) {
    console.warn('Cloud upload failed, falling back to local storage representation:', err);
    return {
      id: `local_${Date.now()}`,
      tenantId,
      propertyId: docData.propertyId,
      fileName: docData.fileName,
      fileSize: docData.fileSize,
      fileType: docData.fileType,
      dataUrl: docData.dataUrl,
      uploadedAt: new Date().toISOString(),
      notes: docData.notes,
      status: docData.status || 'SIGNED',
    };
  }
}

/**
 * Returns the most recent document for a tenant in legacy shape.
 */
export async function getLeaseDocument(tenantId: string): Promise<LegacyLeaseDocument | null> {
  const docs = await getLeaseDocuments(tenantId);
  if (!docs.length) return null;

  const doc = docs[0];
  return {
    id: doc.id,
    tenantId: doc.tenant_id,
    propertyId: doc.property_id,
    fileName: doc.file_name,
    fileSize: doc.file_size,
    fileType: doc.file_type,
    dataUrl: doc.publicUrl || '',
    uploadedAt: doc.created_at,
    notes: doc.notes,
    status: doc.status,
  };
}

/**
 * Removes the most recent document for a tenant.
 */
export async function removeLeaseDocument(tenantId: string): Promise<void> {
  const docs = await getLeaseDocuments(tenantId);
  if (docs.length > 0) {
    await deleteLeaseDocument(docs[0].id);
  }

  try {
    if (typeof window !== 'undefined') {
      const map = getStoredDocumentIndex();
      delete map[tenantId];
      localStorage.setItem('apatma_lease_docs_index', JSON.stringify(map));
      window.dispatchEvent(new Event('apatma_lease_docs_changed'));
    }
  } catch {}
}

/**
 * Returns localStorage document index for instant badges without waiting for network.
 */
export function getStoredDocumentIndex(): Record<
  string,
  { fileName: string; fileSize: number; fileType: string; uploadedAt: string; status?: string }
> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem('apatma_lease_docs_index');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Save additional lease metadata.
 */
export function saveLeaseMeta(tenantId: string, meta: Partial<LeaseMeta>): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem('apatma_lease_meta_v1');
    const map: Record<string, LeaseMeta> = raw ? JSON.parse(raw) : {};
    map[tenantId] = {
      ...(map[tenantId] || { tenantId }),
      ...meta,
    };
    localStorage.setItem('apatma_lease_meta_v1', JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save lease metadata:', e);
  }
}

/**
 * Read additional lease metadata for a tenant.
 */
export function getLeaseMeta(tenantId: string): LeaseMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('apatma_lease_meta_v1');
    if (!raw) return null;
    const map: Record<string, LeaseMeta> = JSON.parse(raw);
    return map[tenantId] || null;
  } catch {
    return null;
  }
}
