import type { Metadata } from "next";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { EmptyState } from "@/components/shared/states";
import { requireStaff } from "@/features/auth/session";
import { Drafting } from "@/features/drafts/drafting";
import { getDrafting } from "@/features/drafts/service";
import { ProjectHeader } from "@/features/projects/project-header";
import { getProject } from "@/features/projects/service";
import { withdrawUpdate } from "@/features/updates/actions";
import { listUpdates } from "@/features/updates/service";
import { UpdateBody } from "@/features/updates/update-body";
import { UpdateForm } from "@/features/updates/update-form";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Updates" };

export default async function UpdatesPage({ params }: PageProps<"/admin/projects/[id]/updates">) {
  await requireStaff();
  const { id } = await params;
  const project = await getProject(id);
  const [updates, drafting] = await Promise.all([listUpdates(id), getDrafting(id)]);
  const { editable } = project;
  // Hidden milestones are left out: the client could not see which one was meant.
  const milestones = (current?: string | null) =>
    project.milestones
      .filter((m) => m.client_visible || m.id === current)
      .map(({ id: value, name }) => ({ value, label: name }));

  return (
    <div className="max-w-3xl">
      <ProjectHeader project={project} current="updates" />
      <Drafting
        projectId={id}
        drafting={drafting}
        open={project.archived_at === null}
        editable={editable}
        superAdmin={project.my_role === "super_admin"}
      />
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-muted">The client reads these.</p>
        {editable && (
          <FormDialog label="Write update" title="Write an update" primary={!drafting.pending}>
            <UpdateForm projectId={id} milestones={milestones()} />
          </FormDialog>
        )}
      </div>
      {updates.length === 0 ? (
        <EmptyState
          title="No updates yet"
          description={
            editable
              ? "Write one to tell the client how the project is going."
              : "The project lead writes these for the client."
          }
        />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {updates.map((update) => {
            const withdrawn = update.withdrawn_at !== null;
            return (
              <li
                key={update.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <article className="min-w-0">
                  <h2 className="font-semibold break-words">{update.title}</h2>
                  <p className="break-words text-muted">
                    {withdrawn && (
                      <span className="text-danger">Taken back, hidden from the client. </span>
                    )}
                    Published {formatDate(update.published_at)}
                    {update.milestones && `, ${update.milestones.name}`}
                  </p>
                  <UpdateBody update={update} />
                </article>
                {editable && (
                  <div className="flex shrink-0 gap-2">
                    <FormDialog
                      label="Edit"
                      accessibleLabel={`Edit ${update.title}`}
                      title="Correct this update"
                    >
                      <UpdateForm
                        projectId={id}
                        milestones={milestones(update.milestone_id)}
                        update={update}
                      />
                    </FormDialog>
                    <ConfirmAction
                      label={withdrawn ? "Restore" : "Take back"}
                      accessibleLabel={`${withdrawn ? "Restore" : "Take back"} ${update.title}`}
                      title={
                        withdrawn ? "Show this to the client again?" : "Take this update back?"
                      }
                      description={
                        withdrawn
                          ? "It appears with its original date."
                          : "The client no longer sees it, though they may have read it already. You can restore it."
                      }
                      action={withdrawUpdate.bind(null, id, update.id, !withdrawn)}
                      danger={!withdrawn}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
