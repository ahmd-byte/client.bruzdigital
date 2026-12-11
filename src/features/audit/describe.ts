type Change = { from?: unknown; to?: unknown };
type Entry = { action: string; details: Record<string, Change> };

const roles: Record<string, string> = { super_admin: "super admin", staff: "staff" };

/** Turns a log entry into a sentence. `subject` is the person or business it happened to. */
export function describe({ action, details }: Entry, subject: string): string {
  const { status, role, can_approve: approve } = details;
  switch (action) {
    case "invitations.insert":
      return `Invited ${subject} as ${details.kind?.to === "staff" ? "staff" : "a client"}`;
    case "invitations.update":
      if (details.accepted_at) return `${subject} accepted an invitation`;
      if (details.revoked_at) return `Cancelled the invitation for ${subject}`;
      break;
    case "staff_members.insert":
      return `${subject} joined the team as ${roles[String(role?.to)] ?? "staff"}`;
    case "client_memberships.insert":
      return `${subject} joined the portal`;
    case "client_organisations.insert":
      return `Added client ${subject}`;
    case "staff_members.update":
    case "client_memberships.update":
    case "client_organisations.update": {
      const parts = [
        status &&
          `${status.to === "active" ? "Activated" : status.to === "archived" ? "Archived" : "Suspended"} ${subject}`,
        role && `Made ${subject} ${roles[String(role.to)] ?? "staff"}`,
        approve &&
          `${approve.to ? "Let" : "Stopped"} ${subject} ${approve.to ? "approve" : "approving"} work`,
      ].filter(Boolean);
      if (parts.length) return parts.join(". ");
    }
  }
  // Never hide an entry just because this list doesn't know it yet.
  return `${action}: ${subject}`;
}
