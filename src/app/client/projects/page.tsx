import type { Metadata } from "next";
import { EmptyPanel, pageTitle } from "@/components/shared/client-look";
import { requireClient } from "@/features/auth/session";
import { ProjectPanel } from "@/features/projects/project-panel";
import { listOwnProjects } from "@/features/projects/service";

export const metadata: Metadata = { title: "Projects" };

export default async function ClientProjectsPage() {
  await requireClient();
  const projects = await listOwnProjects();
  return (
    <>
      <h1 className={pageTitle}>Projects</h1>
      {projects.length === 0 ? (
        <EmptyPanel
          title="No projects yet"
          description="Your first project will appear here as soon as we set it up."
        />
      ) : (
        <ul className="mt-6 grid gap-5">
          {projects.map((project) => (
            <ProjectPanel key={project.id} project={project} />
          ))}
        </ul>
      )}
    </>
  );
}
