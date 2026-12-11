import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/shared/states";
import { Pager } from "@/components/shared/pager";
import { Button, buttonStyles } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/field";
import { requireStaff } from "@/features/auth/session";
import { ProjectList } from "@/features/projects/project-list";
import { projectStatuses, projectStatusNames } from "@/features/projects/rules";
import { listProjects } from "@/features/projects/service";
import { pageNumber, PAGE_SIZE } from "@/lib/paging";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: PageProps<"/admin/projects">) {
  const { role } = await requireStaff();
  const params = await searchParams;
  const search = typeof params.search === "string" ? params.search.trim().slice(0, 160) : "";
  const status = projectStatuses.find((value) => value === params.status);
  const archived = params.status === "archived";
  const page = pageNumber(params.page);
  const found = await listProjects({ search, status, archived, page });
  const projects = found.slice(0, PAGE_SIZE);
  const superAdmin = role === "super_admin";

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-lead font-semibold">Projects</h1>
        {superAdmin && (
          <Link href="/admin/projects/new" className={buttonStyles({ size: "compact" })}>
            New project
          </Link>
        )}
      </div>
      <form className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <InputField label="Project name" name="search" type="search" defaultValue={search} />
        <SelectField
          label="Status"
          name="status"
          defaultValue={archived ? "archived" : (status ?? "")}
        >
          <option value="">All except archived</option>
          {projectStatuses.map((value) => (
            <option key={value} value={value}>
              {projectStatusNames[value]}
            </option>
          ))}
          <option value="archived">Archived</option>
        </SelectField>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>
      {projects.length > 0 ? (
        <ProjectList projects={projects} />
      ) : search || status || archived ? (
        <EmptyState
          title="No projects match"
          description="Try a different name or status."
          action={
            <Link href="/admin/projects" className={buttonStyles({ variant: "secondary" })}>
              Show all
            </Link>
          }
        />
      ) : (
        <EmptyState
          title="No projects yet"
          description={
            superAdmin
              ? "Create a project to plan its milestones and share progress with a client."
              : "Projects you’re assigned to will appear here."
          }
        />
      )}
      <Pager
        path="/admin/projects"
        params={{ search, status: archived ? "archived" : status }}
        page={page}
        more={found.length > PAGE_SIZE}
      />
    </>
  );
}
