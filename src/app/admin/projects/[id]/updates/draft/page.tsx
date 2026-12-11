import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { requireStaff } from "@/features/auth/session";
import { RequestForm } from "@/features/drafts/forms";
import { rejectDraft } from "@/features/drafts/actions";
import { getPendingDraft } from "@/features/drafts/service";
import { kindNames } from "@/features/github/schemas";
import { visibleMilestones } from "@/features/projects/rules";
import { getProject } from "@/features/projects/service";
import { UpdateBody } from "@/features/updates/update-body";
import { UpdateForm } from "@/features/updates/update-form";
import { formatDate, formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Review draft" };

const joined = (lines: string[]) => lines.join("\n") || null;
const kindName = (kind: string) =>
  Object.hasOwn(kindNames, kind) ? kindNames[kind as keyof typeof kindNames] : kind;

export default async function DraftPage({
  params,
}: PageProps<"/admin/projects/[id]/updates/draft">) {
  await requireStaff();
  const { id } = await params;
  const project = await getProject(id);
  const draft = await getPendingDraft(id);
  const updates = `/admin/projects/${id}/updates`;
  if (!draft) redirect(updates);

  const { output, concerns, evidence, model, edits } = draft;
  const original = {
    title: output.title,
    summary: output.summary,
    done: joined(output.completedWork),
    doing: joined(output.workInProgress),
    planned: joined(output.nextSteps),
    milestone_id: null,
  };
  // Carry on from the last edit, if there is one.
  const words = edits[0] ?? original;
  const toCheck = [
    ...concerns,
    ...output.uncertainties,
    ...output.blockers.map((blocker) => `Possible problem: ${blocker}`),
  ];

  return (
    <div className="max-w-3xl">
      <Link href={updates} className="text-brand underline underline-offset-4">
        Updates
      </Link>
      <h1 className="mt-2 text-lead font-semibold break-words">Draft update for {project.name}</h1>
      <p className="mb-6 text-muted">
        Written by {model} on {formatDateTime(draft.created_at)}. The client can’t see it.
      </p>

      <section aria-labelledby="check" className="mb-8">
        <h2 id="check" className="font-semibold">
          Check before publishing
        </h2>
        <p className="text-muted">AI can be wrong. Make sure every statement is true.</p>
        {toCheck.length > 0 && (
          <ul className="mt-2 list-disc space-y-1 pl-5 break-words">
            {toCheck.map((text, index) => (
              <li key={index}>{text}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="words" className="mb-8">
        <h2 id="words" className="mb-3 font-semibold">
          {project.editable ? "Edit and publish" : "The draft"}
        </h2>
        {project.editable ? (
          <>
            <UpdateForm
              // A newer draft must not inherit the edits made to this one.
              key={draft.id}
              projectId={id}
              draft={{ ...words, id: draft.id }}
              milestones={visibleMilestones(project.milestones, words.milestone_id)}
            />
            <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
              <FormDialog label="Ask for another" title="Ask for another draft">
                <RequestForm projectId={id} />
              </FormDialog>
              <ConfirmAction
                label="Reject draft"
                title="Reject this draft?"
                description="It can’t be published afterwards. You can ask for another."
                action={rejectDraft.bind(null, id, draft.id)}
                danger
              />
            </div>
          </>
        ) : (
          <>
            <h3 className="font-medium break-words">{words.title}</h3>
            <UpdateBody
              update={{
                summary: words.summary,
                done: words.done,
                doing: words.doing,
                planned: words.planned,
              }}
            />
            <p className="mt-4 text-muted">A project lead can edit and publish it.</p>
          </>
        )}
      </section>

      {edits.length > 0 && (
        <section aria-labelledby="history" className="mb-8">
          <h2 id="history" className="font-semibold">
            History
          </h2>
          <ul className="mt-2 mb-2 list-disc space-y-1 pl-5 break-words">
            {edits.map((edit) => (
              <li key={edit.id}>
                Edited by {edit.editor_name} on {formatDateTime(edit.created_at)}
              </li>
            ))}
            <li>
              Written by {model} on {formatDateTime(draft.created_at)}
            </li>
          </ul>
          <details>
            <summary className="cursor-pointer py-2 text-brand">What the AI wrote</summary>
            <h3 className="mt-2 font-medium break-words">{original.title}</h3>
            <UpdateBody
              update={{
                summary: original.summary,
                done: original.done,
                doing: original.doing,
                planned: original.planned,
              }}
            />
          </details>
        </section>
      )}

      <section aria-labelledby="evidence">
        <h2 id="evidence" className="font-semibold">
          What it was based on
        </h2>
        <p className="mb-3 text-muted">Private details were removed before the AI saw this.</p>
        <ul className="divide-y divide-line border-y border-line">
          {evidence.map((item) => (
            <li key={item.id} className="py-3">
              <p className="font-medium break-words">{item.text}</p>
              <p className="text-muted">
                {kindName(item.kind)}
                {item.date && `, ${formatDate(item.date)}`}
                {!output.evidenceIds.includes(item.id) && ", not used"}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
