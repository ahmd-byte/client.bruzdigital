import { createHmac, timingSafeEqual } from "node:crypto";

/** Checks GitHub's X-Hub-Signature-256 header against the exact bytes received. */
export function validSignature(body: Uint8Array, header: string | null, secret: string) {
  const given = /^sha256=([0-9a-f]{64})$/.exec(header ?? "")?.[1];
  if (!given) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(Buffer.from(given, "hex"), expected);
}
