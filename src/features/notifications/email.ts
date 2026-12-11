import { email } from "@/lib/email-template";
import { destination, type Kind } from "./kinds";

/**
 * Says only that something happened and where. The rest, such as a client's feedback or an AI's
 * words, is read after signing in.
 */
const wording: Partial<Record<Kind, { subject: string; line: string }>> = {
  client_approved: { subject: "A client approved your work", line: "A client approved your work" },
  client_changes: { subject: "A client asked for changes", line: "A client asked for changes" },
  draft_ready: {
    subject: "An AI draft is ready to review",
    line: "An AI draft is ready for you to review",
  },
  task_assigned: { subject: "You have a new task", line: "You’ve been given a task" },
  project_assigned: { subject: "You’re on a project", line: "You’ve been put on a project" },
  milestone_overdue: { subject: "A milestone is overdue", line: "A milestone is overdue" },
  system_failure: {
    subject: "Something in the portal needs attention",
    line: "Something in the portal isn’t working",
  },
};

/** Null for anything that is never emailed, which is everything a client is told. */
export function notificationEmail(input: {
  to: string;
  fullName: string;
  kind: Kind;
  project: { id: string; name: string } | null;
  subjectId: string | null;
  portal: string;
}) {
  const words = wording[input.kind];
  if (!words) return null;
  const path = destination(input.kind, {
    project: input.project?.id ?? null,
    subject: input.subjectId,
  });
  return email({
    to: input.to,
    fullName: input.fullName,
    subject: words.subject,
    line: `${words.line}${input.project ? ` (${input.project.name})` : ""}.`,
    action: "Open the portal",
    link: new URL(path, input.portal).href,
    note: "You can choose which emails you get under Notifications in the portal.",
  });
}
