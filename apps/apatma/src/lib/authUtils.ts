import { supabase } from './supabase';

/**
 * claimExistingDataForUser — DEPRECATED & DISABLED
 *
 * This function was removed because:
 * 1. It ran on every login and overwrote organization_id with auth UUIDs (not org UUIDs)
 * 2. It could corrupt data across multiple user accounts
 * 3. Data scoping is now handled correctly by Supabase RLS policies + the
 *    on_auth_user_created trigger that provisions each user their own org.
 *
 * Kept as a no-op to avoid import errors until all call sites are cleaned up.
 */
export async function claimExistingDataForUser(_userId: string): Promise<void> {
  // Intentionally disabled — do nothing.
  return;
}
