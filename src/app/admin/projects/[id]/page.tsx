import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { ProgressLine } from "@/components/shared/milestone-rail";
import { buttonStyles } from "@/components/ui/button";
import { requireStaff } from "@/features/auth/session";
import { makeLead, removeMember } from "@/features/projects/actions";
import { AddMemberForm, ProgressForm } from "@/features/projects/forms";
import { ProjectHeader } from "@/features/projects/project-header";
import { milestoneStatusNames } from "@/features/projects/rules";
import { getProject, getTeam, listAssignable } from "@/features/projects/service";
import { formatDate, today } from "@/lib/dates";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: PageProps<"/admin/projects/[id]">) {
  await requireStaff();
  const { id } = await params;
  const project = await getProject(id);
  const [team, assignable] = await Promise.all([getTeam(id), listAssignable(id)]);
  const { editable, milestones, progress } = project;
  const people = team.map(({ user_id, full_name }) => ({ value: user_id, label: full_name }));
  const date = today();
  const total = milestones.reduce((sum, { weight }) => sum + weight, 0);

  return (
    <div className="max-w-3xl">
      <ProjectHeader project={project} current="overview" />

      <section aria-labelledby="milestones">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="milestones" className="font-semibold">
            Milestones
          </h2>
          {editable && (
            <Link
              href={`/admin/projects/${id}/plan`}
              className={buttonStyles({ variant: "secondary", size: "compact" })}
            >
              Edit milestones
            </Link>
          )}
        </div>
        {progress === null ? (
          <p className="text-muted">No milestones yet. Work can’t start until they’re set.</p>
        ) : (
          <>
            <div className="mb-3 flex items-center gap-3">
              <div className="flex-1">
                <ProgressLine label="Project progress" percent={progress} />
              </div>
              <p className="font-medium">{progress}%</p>
            </div>
            {total !== 100 && (
              <p className="mb-3 text-danger">
                Weights total {total}%. They must total 100% before work starts.
              </p>
            )}
            <ol className="divide-y divide-line border-y border-line">
              {milestones.map((milestone) => {
                const { target_date: target, status } = milestone;
                const overdue = target !== null && target < date && status !== "completed";
                const assigned = milestone.milestone_members.map(({ user_id }) => user_id);
                const names = people.filter(({ value }) => assigned.includes(value));
                return (
                  <li
                    key={milestone.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-medium break-words">{milestone.name}</p>
                      <p className="text-muted">
                        {milestoneStatusNames[status]}
                        {status === "in_progress" && `, ${milestone.completion}% done`}. Weight{" "}
                        {milestone.weight}%.
                        {!milestone.client_visible && " Hidden from the client."}
                      </p>
                      {target && (
                        <p className={overdue ? "text-danger" : "text-muted"}>
                          {overdue ? "Overdue, was due" : "Due"} {formatDate(target)}
                        </p>
                      )}
                      {names.length > 0 && (
                        <p className="text-muted">{names.map(({ label }) => label).join(", ")}</p>
                      )}
                    </div>
                    {editable && (
                      <div className="shrink-0">
                        <FormDialog
                          label="Update"
                          accessibleLabel={`Update ${milestone.name}`}
                          title={milestone.name}
                        >
                          <ProgressForm
                            projectId={id}
                            milestone={milestone}
                            people={people}
                            assigned={assigned}
                          />
                        </FormDialog>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </section>

      <section aria-labelledby="team" className="mt-10">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="team" className="font-semibold">
            Team
          </h2>
          {editable && assignable.length > 0 && (
            <FormDialog label="Add person" title="Add someone to this project">
              <AddMemberForm
                id={id}
                staff={assignable.map(({ user_id, full_name, job_title }) => ({
                  value: user_id,
                  label: job_title ? `${full_name}, ${job_title}` : full_name,
                }))}
              />
            </FormDialog>
          )}
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {team.map(({ user_id, full_name, job_title, role }) => (
            <li
              key={user_id}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-medium">{full_name}</p>
                <p className="text-muted">
                  {role === "lead" ? "Project lead" : "Team member"}
                  {job_title && `, ${job_title}`}
                </p>
              </div>
              {editable && role === "member" && (
                <div className="flex shrink-0 gap-2">
                  {project.my_role === "super_admin" && (
                    <ConfirmAction
                      label="Make lead"
                      accessibleLabel={`Make ${full_name} lead`}
                      title={`Make ${full_name} the lead?`}
                      description="The current lead becomes a team member."
                      action={makeLead.bind(null, id, user_id)}
                    />
                  )}
                  <ConfirmAction
                    label="Remove"
                    accessibleLabel={`Remove ${full_name}`}
                    title={`Remove ${full_name} from this project?`}
                    description="They lose access to it, and their tasks become unassigned."
                    action={removeMember.bind(null, id, user_id)}
                    danger
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="about" className="mt-10">
        <h2 id="about" className="mb-2 font-semibold">
          About
        </h2>
        <p className="text-muted">
          {project.type}
          {project.start_date && `, started ${formatDate(project.start_date)}`}
        </p>
        <p className="mt-2 max-w-prose break-words whitespace-pre-line">
          {project.description ?? "No description yet."}
        </p>
      </section>
    </div>
  );
}
