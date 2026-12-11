import Link from "next/link";
import { FormDialog } from "@/components/shared/form-dialog";
import { buttonStyles } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { RequestForm, SettingsForm } from "./forms";
import type { getDrafting } from "./service";

type Props = {
  projectId: string;
  drafting: Awaited<ReturnType<typeof getDrafting>>;
  open: boolean;
  editable: boolean;
  superAdmin: boolean;
};

/** What has happened with AI drafts, in a sentence. */
function standing({ ready, enabled, lastRun }: Props["drafting"]) {
  if (!enabled) return "Off for this project.";
  if (!ready) return "AI isn’t set up, so no drafts can be written.";
  if (lastRun?.status === "queued") {
    return lastRun.error
      ? `The last try failed because ${lastRun.error}. It will try again shortly.`
      : "A draft is being written. Reload in a minute.";
  }
  if (lastRun?.status === "failed") {
    return `No draft was written, because ${lastRun.error ?? "it stopped"}.`;
  }
  return "Nothing is waiting for review.";
}

export function Drafting({ projectId, drafting, open, editable, superAdmin }: Props) {
  const { enabled, ready, frequency, lastRun, pending } = drafting;
  // Whoever can do nothing about it need not hear of it.
  if (!enabled && !superAdmin) return null;
  const writing = lastRun?.status === "queued";
  return (
    <section aria-labelledby="drafts" className="mb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="drafts" className="font-semibold">
            AI drafts
          </h2>
          <p className="break-words text-muted">
            {pending && !writing
              ? `A draft from ${formatDateTime(pending.created_at)} is waiting for review.`
              : standing(drafting)}
          </p>
        </div>
        {open && (
          <div className="flex shrink-0 flex-wrap gap-2">
            {pending && (
              <Link
                href={`/admin/projects/${projectId}/updates/draft`}
                className={buttonStyles({ variant: "primary", size: "compact" })}
              >
                {editable ? "Review draft" : "Read draft"}
              </Link>
            )}
            {enabled && ready && (!writing || lastRun.error) && (
              <FormDialog label="Ask for a draft" title="Ask for a draft">
                <RequestForm projectId={projectId} />
              </FormDialog>
            )}
            {superAdmin && (
              <FormDialog label="AI settings" title="AI settings">
                <SettingsForm projectId={projectId} current={enabled ? frequency : "off"} />
              </FormDialog>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
