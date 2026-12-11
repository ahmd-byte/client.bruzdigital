import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { EmptyPanel, pageTitle, quietLink } from "@/components/shared/client-look";
import { requireClient } from "@/features/auth/session";
import { getOwnProject } from "@/features/projects/service";
import { listOwnUpdates } from "@/features/updates/service";
import { UpdateList } from "@/features/updates/update-list";

export const metadata: Metadata = { title: "Progress updates" };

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
      <h1 className={pageTitle}>Progress updates</h1>
      {project && (
        <p className="mt-1 break-words text-muted">
          For {project.name}.{" "}
          <Link
            href="/client/updates"
            className="inline-block py-2 text-brand underline underline-offset-4"
          >
            Show all projects
          </Link>
        </p>
      )}
      {updates.length === 0 ? (
        <EmptyPanel
          title={before ? "No older updates" : "No updates yet"}
          description="We’ll post progress here as we work."
        />
      ) : (
        <div className="mt-6">
          <UpdateList updates={updates} hideProject={Boolean(project)} />
        </div>
      )}
      {next && (
        <Link href={`/client/updates?${older}`} className={`mt-3 ${quietLink}`}>
          Older updates
        </Link>
      )}
    </>
  );
}
