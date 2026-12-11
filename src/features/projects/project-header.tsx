import Link from "next/link";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { buttonStyles } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { archive } from "./actions";
import { StatusForm } from "./forms";
import { allowedStatuses, projectStatusNames } from "./rules";
import type { getProject } from "./service";

type Project = Awaited<ReturnType<typeof getProject>>;

export function ProjectHeader({
  project,
  current,
}: {
  project: Project;
  current: "overview" | "tasks" | "updates" | "approvals" | "github";
}) {
  const { id, name, status, editable, archived_at, my_role } = project;
  const base = `/admin/projects/${id}`;
  const tabs = [
    { key: "overview", label: "Overview", href: base },
    { key: "tasks", label: "Tasks", href: `${base}/tasks` },
    { key: "updates", label: "Updates", href: `${base}/updates` },
    { key: "approvals", label: "Approvals", href: `${base}/approvals` },
    { key: "github", label: "GitHub", href: `${base}/github` },
  ];
  return (
    <header className="mb-6">
      <Link href="/admin/projects" className="text-brand underline underline-offset-4">
        Projects
      </Link>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lead font-semibold break-words">{name}</h1>
          <p className="break-words text-muted">{project.client_organisations.name}</p>
          <p>
            <span className="font-medium">
              {archived_at ? "Archived" : projectStatusNames[status]}
            </span>
            {project.target_date && (
              <span className="text-muted">, due {formatDate(project.target_date)}</span>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {editable && (
            <>
              <FormDialog label="Change status" title="Change status">
                <StatusForm id={id} options={allowedStatuses(status, my_role === "super_admin")} />
              </FormDialog>
              <Link
                href={`${base}/edit`}
                className={buttonStyles({ variant: "secondary", size: "compact" })}
              >
                Edit details
              </Link>
            </>
          )}
          {my_role === "super_admin" && (
            <ConfirmAction
              label={archived_at ? "Restore" : "Archive"}
              title={archived_at ? `Restore ${name}?` : `Archive ${name}?`}
              description={
                archived_at
                  ? "The client will see it again, and it can be edited."
                  : "The client no longer sees it, and nobody can edit it. Nothing is deleted."
              }
              action={archive.bind(null, id, !archived_at)}
              danger={!archived_at}
            />
          )}
        </div>
      </div>
      <nav aria-label="Project" className="mt-4 overflow-x-auto border-b border-line">
        <ul className="flex gap-4 sm:gap-6">
          {tabs.map(({ key, label, href }) => (
            <li key={key}>
              <Link
                href={href}
                aria-current={key === current ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center border-b-2 whitespace-nowrap",
                  key === current
                    ? "border-brand font-semibold text-brand"
                    : "border-transparent text-muted hover:text-ink",
                )}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
