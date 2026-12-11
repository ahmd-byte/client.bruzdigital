type Change = { from?: unknown; to?: unknown };
type Entry = { action: string; details: Record<string, Change> };

const roles: Record<string, string> = { super_admin: "super admin", staff: "staff" };

const versionChanges: Record<string, string> = {
  submitted: "Sent for approval:",
  approved: "Approved",
  changes_requested: "Asked for changes to",
  superseded: "Replaced with a newer version:",
};

const words = (value: unknown) => String(value ?? "").replaceAll("_", " ");

/** Turns a log entry into a sentence. `subject` is the person or business it happened to. */
export function describe(
  { action, details }: Entry,
  subject: string,
  project = "a project",
): string {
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
    case "projects.insert":
      return `Created project ${subject}`;
    case "projects.update":
      if (details.archived_at) {
        return `${details.archived_at.to ? "Archived" : "Restored"} project ${subject}`;
      }
      if (status) return `Changed ${subject} to ${words(status.to)}`;
      break;
    case "project_members.insert":
      return `Added ${subject} to ${project} as ${role?.to === "lead" ? "lead" : "a member"}`;
    case "project_members.update":
      return `Made ${subject} ${role?.to === "lead" ? "lead" : "a member"} of ${project}`;
    case "project_members.delete":
      return `Removed ${subject} from ${project}`;
    case "milestones.insert":
      return `Added milestone ${String(details.name?.to)} to ${project}`;
    case "milestones.delete":
      return `Removed milestone ${String(details.name?.from)} from ${project}`;
    case "milestones.update": {
      const { name, weight, completion, client_visible: visible } = details;
      const parts = [
        name && `renamed from ${String(name.from)}`,
        weight && `weight ${words(weight.from)}% to ${words(weight.to)}%`,
        completion && `progress ${words(completion.from)}% to ${words(completion.to)}%`,
        !completion && status && `now ${words(status.to)}`,
        visible && (visible.to ? "shown to the client" : "hidden from the client"),
      ].filter(Boolean);
      return `Changed ${subject} in ${project}: ${parts.join(", ")}`;
    }
    case "project_repositories.insert":
      return `Connected ${String(details.full_name?.to)} to ${project}`;
    case "project_repositories.delete":
      return `Disconnected ${String(details.full_name?.from)} from ${project}`;
    case "project_repositories.update":
      return `Changed the watched branches of a repository on ${project}`;
    case "project_ai_settings.insert":
    case "project_ai_settings.update":
      if (details.enabled) {
        return `Switched AI drafts ${details.enabled.to ? "on" : "off"} for ${project}`;
      }
      return `Changed how often AI drafts are written for ${project}`;
    case "ai_update_drafts.update":
      return `AI draft for ${project}: ${words(status?.to)}`;
    case "deliverable_versions.insert":
      return `Prepared “${subject}” for ${project}`;
    case "deliverable_versions.delete":
      return `Discarded unsent work for ${project}`;
    case "deliverable_versions.update":
      if (status) {
        return `${versionChanges[String(status.to)] ?? words(status.to)} “${subject}” for ${project}`;
      }
      break;
    case "progress_updates.insert":
      return `Published the update “${subject}” for ${project}`;
    case "progress_updates.update":
      if (details.withdrawn_at) {
        return `${details.withdrawn_at.to ? "Took back" : "Restored"} the update “${subject}” for ${project}`;
      }
      return `Corrected the update “${subject}” for ${project}`;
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
