import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ActionNotice } from "@/components/shared/action-notice";
import { EmptyPanel, pageTitle, quietLink, sectionTitle } from "@/components/shared/client-look";
import { canApprove, listOwnDeliverables } from "@/features/approvals/service";
import { requireClient } from "@/features/auth/session";
import { buttonStyles } from "@/components/ui/button";
import { ProjectPanel } from "@/features/projects/project-panel";
import { isActive } from "@/features/projects/rules";
import { getOwnTeam, listOwnProjects } from "@/features/projects/service";
import { listOwnUpdates } from "@/features/updates/service";
import { UpdateList } from "@/features/updates/update-list";

export const metadata: Metadata = { title: "Overview" };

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
      <h1 className={pageTitle}>Welcome, {name}</h1>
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
                className={buttonStyles({
                  className: "h-12 px-7 transition duration-150 motion-safe:active:scale-[0.97]",
                })}
              >
                Review
              </Link>
            }
          />
        </div>
      )}
      {all.length === 0 && (
        <EmptyPanel
          title="No projects yet"
          description="Your first project will appear here as soon as we set it up."
        />
      )}
      {all.length > 0 && active.length === 0 && (
        <EmptyPanel
          title="No work in progress"
          description="All your projects are finished."
          action={
            <Link href="/client/projects" className={quietLink}>
              See your projects
            </Link>
          }
        />
      )}
      {active.length > 0 && (
        <ul className="mt-6 grid gap-5">
          {active.map(({ project, lead }) => (
            <ProjectPanel key={project.id} project={project} lead={lead} />
          ))}
        </ul>
      )}
      {updates.length > 0 && (
        <section aria-labelledby="updates" className="mt-12">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="updates" className={sectionTitle}>
              Latest updates
            </h2>
            <Link href="/client/updates" className={quietLink}>
              All updates
              <ChevronRight size={16} aria-hidden />
            </Link>
          </div>
          <UpdateList updates={updates} as="h3" />
        </section>
      )}
    </>
  );
}
