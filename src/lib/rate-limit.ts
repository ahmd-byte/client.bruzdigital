import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken } from "@/lib/tokens";

/** Counts an attempt. Throws if the counter is unreachable, so an outage never removes the limit. */
export async function allowAttempt(what: string, who: string, max: number, windowSeconds: number) {
  const { data, error } = await createAdminClient().rpc("take_rate_limit", {
    p_key: hashToken(`${what}:${who}`),
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new Error(`Rate limit failed: ${error.code}`);
  return data === true;
}

/** Only trustworthy behind a host that sets this header, so never the sole limit. */
export async function clientIp() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
