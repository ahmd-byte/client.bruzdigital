import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/shared/states";
import { buttonStyles } from "@/components/ui/button";
import { isOverdue } from "@/features/approvals/rules";
import { listDeliverables } from "@/features/approvals/service";
import { requireStaff } from "@/features/auth/session";
import { listPendingDrafts } from "@/features/drafts/service";
import { OpenInvitations } from "@/features/invitations/open-invitations";
import { listOpenInvitations } from "@/features/invitations/service";
import { taskStatusNames } from "@/features/tasks/schemas";
import { listMyTasks } from "@/features/tasks/service";
import { roleNames } from "@/features/team/schemas";
import { currentTime, formatDate, today } from "@/lib/dates";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const { name, role } = await requireStaff();
  return (
    <div className="max-w-3xl">
      <h1 className="text-lead font-semibold">Overview</h1>
      <p className="mb-6 text-muted">
        Signed in as {name}, {roleNames[role].toLowerCase()}
      </p>
      <NeedsAttention />
      <MyTasks />
      {role === "super_admin" ? (
        <Waiting />
      ) : (
        <p className="text-muted">
          See all your work under{" "}
          <Link href="/admin/projects" className="text-brand underline underline-offset-4">
            Projects
          </Link>
          .
        </p>
      )}
    </div>
  );
}

/** Answers from clients and drafts that someone should act on. Nothing is shown if there are none. */
async function NeedsAttention() {
  const [deliverables, drafts] = await Promise.all([listDeliverables(), listPendingDrafts()]);
  const items = [
    ...deliverables
      .filter((item) => item.deliverable_versions[0]!.status === "changes_requested")
      .map(({ id, title, projects }) => ({
        id,
        title,
        project: projects.name,
        what: "The client asked for changes",
        href: `/admin/projects/${projects.id}/approvals/${id}`,
      })),
    ...drafts.map(({ id, title, projects }) => ({
      id,
      title,
      project: projects.name,
      what: "AI draft to review",
      href: `/admin/projects/${projects.id}/updates/draft`,
    })),
  ];
  const overdue = deliverables.filter((item) => isOverdue(item.deliverable_versions[0]!, today()));
  for (const { id, title, projects } of overdue) {
    items.push({
      id,
      title,
      project: projects.name,
      what: "The client’s answer is overdue",
      href: `/admin/projects/${projects.id}/approvals/${id}`,
    });
  }
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="attention" className="mb-8">
      <h2 id="attention" className="mb-2 font-semibold">
        Needs attention
      </h2>
      <ul className="divide-y divide-line border-y border-line">
        {items.map(({ id, title, project, what, href }) => (
          <li key={id}>
            <Link href={href} className="block py-3">
              <span className="block font-medium break-words text-brand">{title}</span>
              <span className="break-words text-muted">
                {project}. {what}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function MyTasks() {
  const tasks = await listMyTasks();
  const date = today();
  return (
    <section aria-labelledby="tasks" className="mb-8">
      <h2 id="tasks" className="mb-2 font-semibold">
        Your tasks
      </h2>
      {tasks.length === 0 ? (
        <p className="text-muted">You have no unfinished tasks.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {tasks.map(({ id, title, status, due_date: due, projects }) => (
            <li key={id}>
              <Link href={`/admin/projects/${projects.id}/tasks`} className="block py-3">
                <span className="block font-medium break-words text-brand">{title}</span>
                <span className="text-muted">
                  {projects.name}. {taskStatusNames[status]}
                  {due && (
                    <span className={due < date ? "text-danger" : undefined}>
                      , {due < date ? "overdue since" : "due"} {formatDate(due)}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function Waiting() {
  const invitations = await listOpenInvitations();
  if (invitations.length === 0) {
    return (
      <EmptyState
        title="Nobody is waiting to join"
        description="Invitations that haven’t been accepted will appear here."
        action={
          <Link href="/admin/clients/new" className={buttonStyles({ size: "compact" })}>
            Add client
          </Link>
        }
      />
    );
  }
  return (
    <>
      <h2 className="mb-2 font-semibold">Waiting to join</h2>
      <OpenInvitations items={invitations} now={currentTime()} showClient />
    </>
  );
}
