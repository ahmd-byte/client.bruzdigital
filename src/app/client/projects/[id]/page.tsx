import type { Metadata } from "next";
import Link from "next/link";
import { MilestoneTimeline } from "@/components/shared/milestone-rail";
import { OwnDeliverableList } from "@/features/approvals/own-list";
import { canApprove, listOwnDeliverables } from "@/features/approvals/service";
import { requireClient } from "@/features/auth/session";
import { Standing, StatusLine } from "@/features/projects/project-summary";
import { toRail } from "@/features/projects/rules";
import { getOwnProject, getOwnTeam } from "@/features/projects/service";
import { TeamList } from "@/features/projects/team-list";
import { listOwnUpdates } from "@/features/updates/service";
import { UpdateList } from "@/features/updates/update-list";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Project" };

const linkStyles = "inline-block py-2 text-brand underline underline-offset-4";

export default async function ClientProjectPage({ params }: PageProps<"/client/projects/[id]">) {
  await requireClient();
  const { id } = await params;
  const project = await getOwnProject(id);
  const [team, { updates, next }, deliverables, approver] = await Promise.all([
    getOwnTeam(id),
    listOwnUpdates({ limit: 3, projectId: id }),
    listOwnDeliverables(id),
    canApprove(),
  ]);
  const timeline = toRail(project.milestones, project.status).map((milestone) => {
    const details = project.milestones.find((m) => m.id === milestone.id);
    const due = milestone.status === "done" ? null : details?.target_date;
    return {
      ...milestone,
      description: details?.description,
      note: due ? `Expected by ${formatDate(due)}` : undefined,
    };
  });
  return (
    <>
      <Link href="/client/projects" className={linkStyles}>
        Projects
      </Link>
      <div className="grid gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h1 className="min-w-0 text-title font-semibold break-words">{project.name}</h1>
          <StatusLine status={project.status} progress={project.progress} />
        </div>
        {project.description && (
          <p className="max-w-prose break-words whitespace-pre-line">{project.description}</p>
        )}
        <Standing {...project} />
        {project.target_date && (
          <p className="text-muted">Expected by {formatDate(project.target_date)}</p>
        )}
      </div>

      {timeline.length > 0 && (
        <section aria-labelledby="milestones" className="mt-10">
          <h2 id="milestones" className="mb-4 text-lead font-semibold">
            Milestones
          </h2>
          <MilestoneTimeline milestones={timeline} />
        </section>
      )}

      {deliverables.length > 0 && (
        <section aria-labelledby="approvals" className="mt-10">
          <h2 id="approvals" className="mb-2 text-lead font-semibold">
            Approvals
          </h2>
          <OwnDeliverableList items={deliverables} approver={approver} hideProject />
        </section>
      )}

      <section aria-labelledby="updates" className="mt-10">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="updates" className="text-lead font-semibold">
            Latest updates
          </h2>
          {next && (
            <Link href={`/client/updates?project=${id}`} className={linkStyles}>
              All updates for this project
            </Link>
          )}
        </div>
        {updates.length === 0 ? (
          <p className="text-muted">We’ll post progress here as we work.</p>
        ) : (
          <UpdateList updates={updates} as="h3" hideProject />
        )}
      </section>

      <section aria-labelledby="team" className="mt-10">
        <h2 id="team" className="mb-3 text-lead font-semibold">
          Your Bruz team
        </h2>
        <TeamList people={team} />
      </section>
    </>
  );
}
