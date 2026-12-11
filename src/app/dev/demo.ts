import "server-only";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { z } from "zod";
import { env } from "@/lib/env";

const demoSchema = z.object({
  DEMO_CLIENT_EMAIL: z.string(),
  DEMO_CLIENT_PASSWORD: z.string(),
  DEMO_ADMIN_EMAIL: z.string(),
  DEMO_ADMIN_PASSWORD: z.string(),
  DEMO_ADMIN_SECRET: z.string().regex(/^[A-Z2-7]+=*$/),
});

/** The made-up people from `npm run demo`, or null if it has not been run. */
export function readDemo() {
  // The layout refuses these pages elsewhere too.
  const { APP_ENV } = env();
  if (APP_ENV !== "development" && APP_ENV !== "test") return null;
  let text;
  try {
    text = readFileSync(".env.demo", "utf8");
  } catch {
    return null;
  }
  return demoSchema.safeParse(parseEnv(text)).data ?? null;
}

/** What an authenticator app would show for the demo admin (RFC 6238). */
export function currentCode(secret: string, now = Date.now()) {
  const bits = [...secret.replace(/=+$/, "")]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const mac = createHmac("sha1", key).update(counter).digest();
  const value = mac.readUInt32BE(mac.readUInt8(19) & 15) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, "0");
}
