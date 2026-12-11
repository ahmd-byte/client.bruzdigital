import Link from "next/link";
import { MilestoneStrip } from "@/components/shared/milestone-rail";
import { formatDate } from "@/lib/dates";
import { projectStatusNames, toRail } from "./rules";
import type { listProjects } from "./service";

type Projects = Awaited<ReturnType<typeof listProjects>>;

export function ProjectList({ projects }: { projects: Projects }) {
  return (
    <>
      <table className="hidden w-full text-left sm:table">
        <thead>
          <tr className="border-b border-line text-muted">
            {["Project", "Client", "Status", "Milestones", "Done", "Due"].map((heading) => (
              <th key={heading} scope="col" className="py-2 pr-4 font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {projects.map((project) => (
            <tr key={project.id} className="border-b border-line hover:bg-frost">
              <th scope="row" className="pr-4 font-medium break-words">
                <Link
                  href={`/admin/projects/${project.id}`}
                  className="block py-2.5 text-brand hover:underline"
                >
                  {project.name}
                </Link>
              </th>
              <td className="pr-4 break-words">{project.client_organisations.name}</td>
              <td className="pr-4">
                {project.archived_at ? "Archived" : projectStatusNames[project.status]}
              </td>
              <td className="w-40 pr-4">
                {project.milestones.length ? (
                  <MilestoneStrip milestones={toRail(project.milestones, project.status)} />
                ) : (
                  <span className="text-muted">Not set</span>
                )}
              </td>
              <td className="pr-4">{project.progress === null ? "–" : `${project.progress}%`}</td>
              <td className="whitespace-nowrap">
                {project.target_date ? formatDate(project.target_date) : "Not set"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-line border-y border-line sm:hidden">
        {projects.map((project) => (
          <li key={project.id}>
            <Link href={`/admin/projects/${project.id}`} className="block py-3">
              <span className="block font-medium break-words text-brand">{project.name}</span>
              <span className="block break-words text-muted">
                {project.client_organisations.name}
              </span>
              <span className="text-muted">
                {project.archived_at ? "Archived" : projectStatusNames[project.status]}
                {project.progress !== null && `, ${project.progress}% done`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
