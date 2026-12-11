import type { Metadata } from "next";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { EmptyState } from "@/components/shared/states";
import { getClaims, requireStaff } from "@/features/auth/session";
import { ProjectHeader } from "@/features/projects/project-header";
import { getProject, getTeam } from "@/features/projects/service";
import { deleteTask } from "@/features/tasks/actions";
import { priorityNames, taskStatusNames } from "@/features/tasks/schemas";
import { listTasks } from "@/features/tasks/service";
import { TaskForm } from "@/features/tasks/task-form";
import { formatDate, today } from "@/lib/dates";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage({ params }: PageProps<"/admin/projects/[id]/tasks">) {
  await requireStaff();
  const { id } = await params;
  const project = await getProject(id);
  const [tasks, team, claims] = await Promise.all([listTasks(id), getTeam(id), getClaims()]);
  const { editable } = project;
  const ownOnly = !editable && project.my_role === "member" && !project.archived_at;
  const date = today();
  const people = team.map(({ user_id, full_name }) => ({ value: user_id, label: full_name }));
  const milestones = project.milestones.map(({ id: value, name }) => ({ value, label: name }));
  const formProps = {
    projectId: id,
    milestones,
    people: editable ? people : undefined,
  };

  return (
    <div className="max-w-3xl">
      <ProjectHeader project={project} current="tasks" />
      <p className="mb-6 text-muted">The client never sees tasks.</p>
      {project.milestones.length === 0 ? (
        <EmptyState
          title="Set the milestones first"
          description="Every task belongs to a milestone."
        />
      ) : (
        project.milestones.map((milestone) => {
          const rows = tasks.filter(({ milestone_id }) => milestone_id === milestone.id);
          return (
            <section key={milestone.id} aria-labelledby={milestone.id} className="mb-8">
              <div className="mb-2 flex items-center justify-between gap-4">
                <h2 id={milestone.id} className="min-w-0 font-semibold break-words">
                  {milestone.name}
                </h2>
                {(editable || ownOnly) && (
                  <FormDialog
                    label="Add task"
                    accessibleLabel={`Add task to ${milestone.name}`}
                    title={ownOnly ? "Add a task for yourself" : "Add a task"}
                  >
                    <TaskForm {...formProps} milestoneId={milestone.id} />
                  </FormDialog>
                )}
              </div>
              {rows.length === 0 ? (
                <p className="text-muted">No tasks.</p>
              ) : (
                <ul className="divide-y divide-line border-y border-line">
                  {rows.map((task) => {
                    const done = task.status === "completed";
                    const overdue = !done && task.due_date !== null && task.due_date < date;
                    const person = people.find(({ value }) => value === task.assignee_id);
                    const canEdit = editable || (ownOnly && task.assignee_id === claims?.sub);
                    const more = task.description || task.notes;
                    return (
                      <li
                        key={task.id}
                        className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="font-medium break-words">{task.title}</p>
                          <p className={task.status === "blocked" ? "text-danger" : "text-muted"}>
                            {taskStatusNames[task.status]}
                            {!done &&
                              task.priority !== "normal" &&
                              `, ${priorityNames[task.priority].toLowerCase()} priority`}
                          </p>
                          <p className="text-muted">
                            {person?.label ?? "Nobody yet"}
                            {task.due_date && (
                              <span className={overdue ? "text-danger" : undefined}>
                                , {overdue ? "overdue since" : "due"} {formatDate(task.due_date)}
                              </span>
                            )}
                          </p>
                          {task.github_url && (
                            <a
                              href={task.github_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="break-all text-brand underline underline-offset-4"
                            >
                              View on GitHub
                            </a>
                          )}
                          {more && (
                            <details>
                              <summary className="cursor-pointer text-brand">More</summary>
                              {[task.description, task.notes].map(
                                (text, index) =>
                                  text && (
                                    <p
                                      key={index}
                                      className="mt-2 max-w-prose break-words whitespace-pre-line"
                                    >
                                      {index === 1 && <span className="font-medium">Notes: </span>}
                                      {text}
                                    </p>
                                  ),
                              )}
                            </details>
                          )}
                        </div>
                        {canEdit && (
                          <div className="flex shrink-0 gap-2">
                            <FormDialog
                              label="Edit"
                              accessibleLabel={`Edit ${task.title}`}
                              title="Edit task"
                            >
                              <TaskForm {...formProps} task={task} />
                            </FormDialog>
                            {editable && (
                              <ConfirmAction
                                label="Delete"
                                accessibleLabel={`Delete ${task.title}`}
                                title="Delete this task?"
                                description="This can’t be undone."
                                action={deleteTask.bind(null, id, task.id)}
                                danger
                              />
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
