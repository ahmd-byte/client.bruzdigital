import { clientStatusNames, type ProjectStatus } from "@/features/projects/rules";
import { formatDate } from "@/lib/dates";
import { jobNames } from "@/lib/jobs/names";

export const kinds = [
  "update_published",
  "approval_requested",
  "new_version",
  "approval_due",
  "milestone_completed",
  "milestone_moved",
  "project_status",
  "client_approved",
  "client_changes",
  "draft_ready",
  "task_assigned",
  "project_assigned",
  "milestone_overdue",
  "system_failure",
] as const;
export type Kind = (typeof kinds)[number];

type About = { kind: Kind; title: string; detail: string | null };

const day = (detail: string | null) => (detail ? formatDate(detail) : "a new date");

/** What happened, in a sentence. */
export function sentence({ kind, title, detail }: About): string {
  switch (kind) {
    case "update_published":
      return `New update: ${title}`;
    case "approval_requested":
      return `${title} is ready for you to look at`;
    case "new_version":
      return `There’s a new version of ${title}`;
    case "approval_due":
      return `${title} needs an answer by ${day(detail)}`;
    case "milestone_completed":
      return `${title} is finished`;
    case "milestone_moved":
      return `${title} is now planned for ${day(detail)}`;
    case "project_status": {
      const name = clientStatusNames[detail as ProjectStatus];
      return name ? `${title} changed to: ${name}` : `${title} has changed`;
    }
    case "client_approved":
      return `The client approved ${title}`;
    case "client_changes":
      return `The client asked for changes to ${title}`;
    case "draft_ready":
      return `AI draft to review: ${title}`;
    case "task_assigned":
      return `New task for you: ${title}`;
    case "project_assigned":
      return detail === "lead" ? `You now lead ${title}` : `You’ve joined ${title}`;
    case "milestone_overdue":
      return `${title} was planned for ${day(detail)} and isn’t finished`;
    case "system_failure":
      return `${jobNames[title] ?? "Something"} isn’t working`;
  }
}

type Target = { project: string | null; subject: string | null };

/** Where to go about it. */
export function destination(kind: Kind, { project, subject }: Target): string {
  switch (kind) {
    case "update_published":
      return `/client/updates?project=${project}`;
    case "approval_requested":
    case "new_version":
    case "approval_due":
      return `/client/approvals/${subject}`;
    case "milestone_completed":
    case "milestone_moved":
    case "project_status":
      return `/client/projects/${project}`;
    case "client_approved":
    case "client_changes":
      return `/admin/projects/${project}/approvals/${subject}`;
    case "draft_ready":
      return `/admin/projects/${project}/updates/draft`;
    case "task_assigned":
      return `/admin/projects/${project}/tasks`;
    case "project_assigned":
    case "milestone_overdue":
      return `/admin/projects/${project}`;
    case "system_failure":
      return "/admin/integrations";
  }
}

/** What staff may ask to be emailed about. The database checks the same names. */
export const emailGroups = {
  approvals: "Answers from clients",
  drafts: "AI drafts to review",
  work: "New tasks and projects",
  overdue: "Overdue milestones",
  failures: "Problems with the portal",
} as const;
export type EmailGroup = keyof typeof emailGroups;

/** Problems are for super admins only, so nobody else is asked about them. */
export const groupsFor = (superAdmin: boolean) =>
  (Object.keys(emailGroups) as EmailGroup[]).filter((group) => superAdmin || group !== "failures");
