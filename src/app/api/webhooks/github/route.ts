import { z } from "zod";
import { ingest } from "@/features/github/ingest";
import { readBody } from "@/lib/body";
import { env } from "@/lib/env";
import { validSignature } from "@/lib/github/signature";

const MAX_BYTES = 2_000_000;

const reply = (status: number, result: string) => Response.json({ result }, { status });

/** Called by GitHub. Nothing in the request is believed until its signature has been checked. */
export async function POST(request: Request) {
  const { GITHUB_WEBHOOK_SECRET: secret } = env();
  if (!secret) return reply(503, "not configured");

  const body = await readBody(request, MAX_BYTES);
  if (!body) return reply(413, "too large");
  if (!validSignature(body, request.headers.get("x-hub-signature-256"), secret)) {
    return reply(401, "bad signature");
  }

  const event = request.headers.get("x-github-event") ?? "";
  if (event === "ping") return reply(200, "pong");
  const delivery = z.string().min(1).max(100).safeParse(request.headers.get("x-github-delivery"));
  if (!delivery.success) return reply(400, "no delivery ID");
  try {
    const payload: unknown = JSON.parse(new TextDecoder().decode(body));
    const result = await ingest(event, delivery.data, body, payload);
    return reply(result === "queued" ? 202 : 200, result);
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError) {
      return reply(400, "malformed");
    }
    // Only our own message, which holds no data. GitHub shows the delivery as failed.
    console.error(error instanceof Error ? error.message : "GitHub webhook failed");
    return reply(500, "failed");
  }
}
