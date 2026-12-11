import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Bypasses row security. Only for the callers listed in SECURITY.md section 5.
 */
export function createAdminClient() {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = env();
  if (!url || !key) throw new Error("Supabase is not configured. Run: npm run db:env");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
