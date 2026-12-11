import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { readEvent } from "@/lib/github/events";
import { createAdminClient } from "@/lib/supabase/admin";

const outcomeSchema = z.enum(["queued", "duplicate", "ignored", "unknown", "paused"]);

/** Stores a delivery whose signature has been checked. Throws a ZodError if it is malformed. */
export async function ingest(event: string, delivery: string, body: Uint8Array, payload: unknown) {
  const found = readEvent(event, payload);
  if (!found || found.items.length === 0) return "ignored";
  const { data, error } = await createAdminClient().rpc("ingest_github_event", {
    p_delivery: delivery,
    p_hash: createHash("sha256").update(body).digest("hex"),
    p_event: event,
    p_github_id: found.repository.id,
    p_repository: found.repository.full_name,
    p_default_branch: found.repository.default_branch,
    p_branch: found.branch,
    p_items: found.items,
  });
  if (error) throw new Error(`Could not store a GitHub event: ${error.code}`);
  return outcomeSchema.parse(data);
}
