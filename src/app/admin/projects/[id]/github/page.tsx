import type { Metadata } from "next";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { requireStaff } from "@/features/auth/session";
import { disconnect } from "@/features/github/actions";
import { RepositoryForm } from "@/features/github/repository-form";
import { kindNames } from "@/features/github/schemas";
import { listActivity, listRepositories } from "@/features/github/service";
import { ProjectHeader } from "@/features/projects/project-header";
import { getProject } from "@/features/projects/service";
import { formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "GitHub" };

export default async function GithubPage({ params }: PageProps<"/admin/projects/[id]/github">) {
  await requireStaff();
  const { id } = await params;
  const project = await getProject(id);
  const [repositories, activity] = await Promise.all([listRepositories(id), listActivity(id)]);
  const superAdmin = project.my_role === "super_admin";

  return (
    <div className="max-w-3xl">
      <ProjectHeader project={project} current="github" />

      <section aria-labelledby="repositories">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="repositories" className="font-semibold">
            Repositories
          </h2>
          {superAdmin && project.editable && (
            <FormDialog label="Connect repository" title="Connect a repository">
              <RepositoryForm projectId={id} />
            </FormDialog>
          )}
        </div>
        {repositories.length === 0 ? (
          <p className="text-muted">
            None connected. That’s fine: updates can be written without GitHub.
          </p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {repositories.map(({ id: repositoryId, full_name, branches, last_event_at }) => (
              <li
                key={repositoryId}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <h3 className="font-medium break-words">{full_name}</h3>
                  <p className="break-words text-muted">
                    Watching {branches.length > 0 ? branches.join(", ") : "the main branch"}
                  </p>
                  <p className="text-muted">
                    {last_event_at
                      ? `Last activity received ${formatDateTime(last_event_at)}`
                      : "Nothing received yet"}
                  </p>
                </div>
                {superAdmin && (
                  <div className="flex shrink-0 gap-2">
                    <FormDialog
                      label="Edit"
                      accessibleLabel={`Edit ${full_name}`}
                      title={full_name}
                    >
                      <RepositoryForm projectId={id} repository={{ id: repositoryId, branches }} />
                    </FormDialog>
                    <ConfirmAction
                      label="Disconnect"
                      accessibleLabel={`Disconnect ${full_name}`}
                      title={`Disconnect ${full_name}?`}
                      description="New activity is ignored. What was already received stays."
                      action={disconnect.bind(null, id, repositoryId)}
                      danger
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="activity" className="mt-10">
        <h2 id="activity" className="font-semibold">
          Recent activity
        </h2>
        <p className="mb-3 text-muted">
          Only staff see this. It shows that work happened, not that it’s finished.
        </p>
        {activity.length === 0 ? (
          <p>No activity yet.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {activity.map(({ id: activityId, kind, title, number, branch, happened_at }) => (
              <li key={activityId} className="py-3">
                <p className="font-medium break-words">{title}</p>
                <p className="break-words text-muted">
                  {kindNames[kind]}
                  {number !== null && ` #${number}`}
                  {branch && `, ${branch}`},{" "}
                  <time dateTime={happened_at}>{formatDateTime(happened_at)}</time>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
