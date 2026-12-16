import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://icjnbrqoplyygjqzuibd.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_4kjH6i9wpXvNjPyUJ5KGXQ_PRQn2d-7';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

/**
 * Executes a Supabase query with automatic retries for transient clock-skew errors (PGRST303: JWT issued at future)
 */
export async function withRetry<T>(queryFn: () => PromiseLike<T> | Promise<T>, maxRetries = 2, delayMs = 600): Promise<T> {
  let attempt = 0;
  while (true) {
    const res = await queryFn();
    const err = (res as { error?: { code?: string; message?: string } })?.error;
    if (err && (err.code === 'PGRST303' || err.message?.includes('JWT issued at future')) && attempt < maxRetries) {
      attempt++;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      continue;
    }
    return res;
  }
}
