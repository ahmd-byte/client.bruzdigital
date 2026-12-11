import { z } from "zod";

const HOUR = 60 * 60 * 1000;
/** Only staff ever sign in with a second step, so `aal2` means staff. */
const limits = { staff: 8 * HOUR, client: 7 * 24 * HOUR };

export const SEEN_COOKIE = "seen";

const claimsSchema = z.object({
  aal: z.string().optional(),
  amr: z.array(z.object({ timestamp: z.number() })).catch([]),
});

/**
 * Whether someone has been away too long and must sign in again. `seen` is when they last opened
 * a page. Without it, we go by when they signed in.
 *
 * For a computer left unattended. It is not proof against someone who has copied the cookies.
 */
export function idleTooLong(claims: unknown, seen: string | undefined, now = Date.now()) {
  const { aal, amr } = claimsSchema.parse(claims);
  const visited = seen && /^\d{1,15}$/.test(seen) ? Number(seen) : 0;
  const signedIn = Math.max(0, ...amr.map(({ timestamp }) => timestamp * 1000));
  const last = visited > 0 && visited <= now ? visited : signedIn;
  return now - last > (aal === "aal2" ? limits.staff : limits.client);
}
