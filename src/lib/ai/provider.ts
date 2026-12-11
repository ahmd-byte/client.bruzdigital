import "server-only";
import { env } from "@/lib/env";
import { deepseek } from "./deepseek";
import { pretend } from "./pretend";
import type { Provider } from "./types";

/** The AI in use, or null when there is none and updates are written by hand. */
export function aiProvider(): Provider | null {
  const { AI_PROVIDER, DEEPSEEK_API_KEY: apiKey, ...rest } = env();
  if (AI_PROVIDER === "pretend") return pretend;
  if (AI_PROVIDER !== "deepseek" || !apiKey) return null;
  return deepseek({
    apiKey,
    baseUrl: rest.AI_BASE_URL,
    model: rest.AI_PRIMARY_MODEL,
    timeoutMs: rest.AI_REQUEST_TIMEOUT_MS,
  });
}
