import type { Metadata } from "next";
import { MilestoneStrip } from "@/components/shared/milestone-rail";
import { EmptyState } from "@/components/shared/states";
import { requireClient } from "@/features/auth/session";
import { projectStatusNames, toRail } from "@/features/projects/rules";
import { listOwnProjects } from "@/features/projects/service";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Overview" };

export default async function ClientOverviewPage() {
  const { name } = await requireClient();
  const projects = await listOwnProjects();
  return (
    <>
      <h1 className="text-title font-semibold">Welcome, {name}</h1>
      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Your first project will appear here as soon as we set it up."
        />
      ) : (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {projects.map((project) => (
            <li key={project.id} className="grid gap-3 py-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h2 className="min-w-0 text-lead font-semibold break-words">{project.name}</h2>
                <p className="font-medium">
                  {projectStatusNames[project.status]}
                  {project.progress !== null && ` · ${project.progress}%`}
                </p>
              </div>
              {project.milestones.length > 0 ? (
                <MilestoneStrip milestones={toRail(project.milestones, project.status)} />
              ) : (
                <p className="text-muted">We’re planning the milestones.</p>
              )}
              {project.target_date && (
                <p className="text-muted">Expected by {formatDate(project.target_date)}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
