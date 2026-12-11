import type { Metadata } from "next";
import { MilestoneStrip } from "@/components/shared/milestone-rail";
import { EmptyState } from "@/components/shared/states";
import { requireClient } from "@/features/auth/session";
import { ProjectSummary } from "@/features/projects/project-summary";
import { toRail } from "@/features/projects/rules";
import { listOwnProjects } from "@/features/projects/service";

export const metadata: Metadata = { title: "Projects" };

export default async function ClientProjectsPage() {
  await requireClient();
  const projects = await listOwnProjects();
  return (
    <>
      <h1 className="text-title font-semibold">Projects</h1>
      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Your first project will appear here as soon as we set it up."
        />
      ) : (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {projects.map((project) => (
            <ProjectSummary key={project.id} project={project}>
              {project.milestones.length > 0 && (
                <MilestoneStrip milestones={toRail(project.milestones, project.status)} />
              )}
            </ProjectSummary>
          ))}
        </ul>
      )}
    </>
  );
}
