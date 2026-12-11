import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { EmptyState } from "@/components/shared/states";
import { requireClient } from "@/features/auth/session";
import { getOwnProject } from "@/features/projects/service";
import { listOwnUpdates } from "@/features/updates/service";
import { UpdateList } from "@/features/updates/update-list";

export const metadata: Metadata = { title: "Progress updates" };

const linkStyles = "inline-block py-2 text-brand underline underline-offset-4";

const filterSchema = z.object({
  project: z.uuid().optional().catch(undefined),
  before: z.iso.datetime({ offset: true }).optional().catch(undefined),
});

export default async function ClientUpdatesPage({ searchParams }: PageProps<"/client/updates">) {
  await requireClient();
  const { project: projectId, before } = filterSchema.parse(await searchParams);
  const [project, { updates, next }] = await Promise.all([
    projectId ? getOwnProject(projectId) : undefined,
    listOwnUpdates({ limit: 20, projectId, before }),
  ]);
  const older = new URLSearchParams();
  if (projectId) older.set("project", projectId);
  if (next) older.set("before", next);
  return (
    <>
      <h1 className="text-title font-semibold">Progress updates</h1>
      {project && (
        <p className="mt-1 break-words text-muted">
          For {project.name}.{" "}
          <Link href="/client/updates" className={linkStyles}>
            Show all projects
          </Link>
        </p>
      )}
      {updates.length === 0 ? (
        <EmptyState
          title={before ? "No older updates" : "No updates yet"}
          description="We’ll post progress here as we work."
        />
      ) : (
        <div className="mt-6">
          <UpdateList updates={updates} hideProject={Boolean(project)} />
        </div>
      )}
      {next && (
        <Link href={`/client/updates?${older}`} className={linkStyles}>
          Older updates
        </Link>
      )}
    </>
  );
}
