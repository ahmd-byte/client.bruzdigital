import { z } from "zod";

export const accessSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("staff"),
    name: z.string(),
    role: z.enum(["super_admin", "staff"]),
    active: z.boolean(),
    mfa: z.boolean(),
  }),
  z.object({
    kind: z.literal("client"),
    name: z.string(),
    organisation: z.string(),
    active: z.boolean(),
  }),
  z.object({ kind: z.literal("none") }),
]);

export type Access = z.infer<typeof accessSchema> | { kind: "anonymous" };

/** The one place that decides where a person belongs. */
export function landingPath(access: Access) {
  if (access.kind === "anonymous") return "/sign-in";
  if (access.kind === "none" || !access.active) return "/no-access";
  if (access.kind === "client") return "/client";
  return access.mfa ? "/admin" : "/mfa";
}

const RECOVERY_MINUTES = 15;

/** True if this session began with an emailed link a few minutes ago. */
export function recoveredRecently(amr: unknown, now = Date.now()) {
  const entries = z.array(z.object({ method: z.string(), timestamp: z.number() })).safeParse(amr);
  return (
    entries.success &&
    entries.data.some(
      ({ method, timestamp }) =>
        ["otp", "recovery"].includes(method) && now / 1000 - timestamp < RECOVERY_MINUTES * 60,
    )
  );
}
