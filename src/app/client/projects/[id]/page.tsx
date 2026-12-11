import type { Metadata } from "next";
import Link from "next/link";
import {
  BackLink,
  pageTitle,
  panel,
  quietLink,
  sectionTitle,
} from "@/components/shared/client-look";
import { MilestoneTimeline } from "@/components/shared/milestone-rail";
import { OwnDeliverableList } from "@/features/approvals/own-list";
import { canApprove, listOwnDeliverables } from "@/features/approvals/service";
import { requireClient } from "@/features/auth/session";
import { ProjectFacts, Standing, StatusLine } from "@/features/projects/project-panel";
import { toRail } from "@/features/projects/rules";
import { getOwnProject, getOwnTeam } from "@/features/projects/service";
import { TeamList } from "@/features/projects/team-list";
import { listOwnUpdates } from "@/features/updates/service";
import { UpdateList } from "@/features/updates/update-list";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Project" };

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
      <BackLink href="/client/projects">Projects</BackLink>
      <h1 className={pageTitle}>{project.name}</h1>
      <div className="mt-1">
        <StatusLine status={project.status} progress={project.progress} />
      </div>
      {project.description && (
        <p className="mt-4 max-w-prose break-words whitespace-pre-line">{project.description}</p>
      )}
      <div className={`mt-6 grid gap-6 p-5 sm:p-8 ${panel}`}>
        <Standing {...project} />
        <ProjectFacts due={project.target_date} />
      </div>

      {timeline.length > 0 && (
        <section aria-labelledby="milestones" className="mt-12">
          <h2 id="milestones" className={`mb-3 ${sectionTitle}`}>
            Milestones
          </h2>
          <div className={`p-5 sm:p-8 ${panel}`}>
            <MilestoneTimeline milestones={timeline} />
          </div>
        </section>
      )}

      {deliverables.length > 0 && (
        <section aria-labelledby="approvals" className="mt-12">
          <h2 id="approvals" className={`mb-3 ${sectionTitle}`}>
            Approvals
          </h2>
          <OwnDeliverableList items={deliverables} approver={approver} hideProject />
        </section>
      )}

      <section aria-labelledby="updates" className="mt-12">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="updates" className={sectionTitle}>
            Latest updates
          </h2>
          {next && (
            <Link href={`/client/updates?project=${id}`} className={quietLink}>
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

      <section aria-labelledby="team" className="mt-12">
        <h2 id="team" className={`mb-3 ${sectionTitle}`}>
          Your Bruz team
        </h2>
        <TeamList people={team} />
      </section>
    </>
  );
}
