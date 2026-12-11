import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { discardVersion, removeFile, submitVersion } from "@/features/approvals/actions";
import { DeliverableForm, FileForm, VersionForm } from "@/features/approvals/forms";
import { versionStatusNames } from "@/features/approvals/rules";
import { getDeliverable } from "@/features/approvals/service";
import { VersionDetails, VersionHistory } from "@/features/approvals/version-details";
import { requireStaff } from "@/features/auth/session";
import { visibleMilestones } from "@/features/projects/rules";
import { getProject } from "@/features/projects/service";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Approval" };

export default async function DeliverablePage({
  params,
}: PageProps<"/admin/projects/[id]/approvals/[deliverableId]">) {
  await requireStaff();
  const { id, deliverableId } = await params;
  const project = await getProject(id);
  const deliverable = await getDeliverable(id, deliverableId);
  const [latest, ...earlier] = deliverable.deliverable_versions;
  const version = latest!;
  const first = version.number === 1;
  const open = project.archived_at === null;
  const draft = version.status === "draft";

  return (
    <div className="max-w-3xl">
      <Link
        href={`/admin/projects/${id}/approvals`}
        className="text-brand underline underline-offset-4"
      >
        Approvals
      </Link>
      <div className="mt-2 mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lead font-semibold break-words">{deliverable.title}</h1>
          <p className="break-words text-muted">
            {deliverable.projects.client_organisations.name}, {project.name}
            {deliverable.milestones && `, ${deliverable.milestones.name}`}
          </p>
          <p>
            <span className="font-medium">{versionStatusNames[version.status]}</span>
            <span className="text-muted">
              , version {version.number}
              {version.submitted_at && `, sent ${formatDate(version.submitted_at)}`}
            </span>
          </p>
        </div>
        {open && (
          <div className="flex shrink-0 flex-wrap gap-2">
            {draft ? (
              <>
                {project.editable && (
                  <ConfirmAction
                    label="Send to client"
                    title="Send this to the client?"
                    description="They’ll be asked to approve it. After that, this version can’t be changed."
                    action={submitVersion.bind(null, id, version.id)}
                    primary
                  />
                )}
                <FormDialog label="Edit" title="Edit before sending">
                  {first ? (
                    <DeliverableForm
                      projectId={id}
                      milestones={visibleMilestones(project.milestones, deliverable.milestone_id)}
                      editing={{ deliverable, version }}
                    />
                  ) : (
                    <VersionForm projectId={id} deliverableId={deliverableId} version={version} />
                  )}
                </FormDialog>
                <ConfirmAction
                  label="Discard"
                  title={first ? "Discard this work?" : `Discard version ${version.number}?`}
                  description={
                    first
                      ? "It and its files are deleted. The client never saw it."
                      : "It and its files are deleted. Earlier versions stay."
                  }
                  action={discardVersion.bind(null, id, version.id, first)}
                  danger
                />
              </>
            ) : (
              <FormDialog
                label="New version"
                title={`Prepare version ${version.number + 1}`}
                primary={version.status === "changes_requested"}
              >
                <VersionForm projectId={id} deliverableId={deliverableId} version={version} isNew />
              </FormDialog>
            )}
          </div>
        )}
      </div>

      <VersionDetails
        version={version}
        fileAction={
          open && draft
            ? (file) => (
                <ConfirmAction
                  label="Remove"
                  accessibleLabel={`Remove ${file.name}`}
                  title="Remove this file?"
                  description="It’s deleted straight away."
                  action={removeFile.bind(null, id, file.id)}
                  danger
                />
              )
            : undefined
        }
      />
      {open && draft && (
        <div className="mt-4 flex flex-wrap items-center gap-4">
          {version.attachments.length < 5 && (
            <FormDialog label="Add file" title="Add a file">
              <FileForm projectId={id} versionId={version.id} />
            </FormDialog>
          )}
          <p className="text-muted">
            {project.editable
              ? "The client can’t see this until you send it."
              : "The client can’t see this until a project lead sends it."}
          </p>
        </div>
      )}

      <VersionHistory versions={earlier} statusNames={versionStatusNames} />
    </div>
  );
}
