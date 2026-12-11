import type { Metadata } from "next";
import Link from "next/link";
import { ActionNotice } from "@/components/shared/action-notice";
import { EmptyState } from "@/components/shared/states";
import { canApprove, listOwnDeliverables } from "@/features/approvals/service";
import { requireClient } from "@/features/auth/session";
import { buttonStyles } from "@/components/ui/button";
import { ProjectSummary, Standing } from "@/features/projects/project-summary";
import { isActive } from "@/features/projects/rules";
import { getOwnTeam, listOwnProjects } from "@/features/projects/service";
import { listOwnUpdates } from "@/features/updates/service";
import { UpdateList } from "@/features/updates/update-list";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Overview" };

const linkStyles = "inline-block py-2 text-brand underline underline-offset-4";

export default async function ClientOverviewPage() {
  const { name } = await requireClient();
  const [all, { updates }, deliverables, approver] = await Promise.all([
    listOwnProjects(),
    listOwnUpdates({ limit: 2 }),
    listOwnDeliverables(),
    canApprove(),
  ]);
  const waiting = approver
    ? deliverables.filter((item) => item.deliverable_versions[0]!.status === "submitted")
    : [];
  const active = await Promise.all(
    all.filter(isActive).map(async (project) => ({
      project,
      lead: (await getOwnTeam(project.id)).find(({ role }) => role === "lead")?.full_name,
    })),
  );
  return (
    <>
      <h1 className="text-title font-semibold break-words">Welcome, {name}</h1>
      {waiting.length > 0 && (
        <div className="mt-6">
          <ActionNotice
            title={
              waiting.length === 1
                ? `${waiting[0]!.title} needs your approval`
                : `${waiting.length} things need your approval`
            }
            action={
              <Link
                href={
                  waiting.length === 1 ? `/client/approvals/${waiting[0]!.id}` : "/client/approvals"
                }
                className={buttonStyles()}
              >
                Review
              </Link>
            }
          />
        </div>
      )}
      {all.length === 0 && (
        <EmptyState
          title="No projects yet"
          description="Your first project will appear here as soon as we set it up."
        />
      )}
      {all.length > 0 && active.length === 0 && (
        <EmptyState
          title="No work in progress"
          description="All your projects are finished."
          action={
            <Link href="/client/projects" className={linkStyles}>
              See your projects
            </Link>
          }
        />
      )}
      {active.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {active.map(({ project, lead }) => (
            <ProjectSummary key={project.id} project={project}>
              <Standing {...project} />
              <p className="break-words text-muted">
                {[
                  project.target_date && `Expected by ${formatDate(project.target_date)}.`,
                  lead && `Led by ${lead}.`,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            </ProjectSummary>
          ))}
        </ul>
      )}
      {updates.length > 0 && (
        <section aria-labelledby="updates" className="mt-8">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="updates" className="text-lead font-semibold">
              Latest updates
            </h2>
            <Link href="/client/updates" className={linkStyles}>
              All updates
            </Link>
          </div>
          <UpdateList updates={updates} as="h3" />
        </section>
      )}
    </>
  );
}
