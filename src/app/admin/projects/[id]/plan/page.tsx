import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/features/auth/session";
import { savePlan } from "@/features/projects/actions";
import { PlanEditor } from "@/features/projects/plan-editor";
import { getPlanVersion, requireEditable } from "@/features/projects/service";

export const metadata: Metadata = { title: "Edit milestones" };

export default async function PlanPage({ params }: PageProps<"/admin/projects/[id]/plan">) {
  await requireStaff();
  const { id } = await params;
  // Read first, so a change made in between shows up as out of date instead of being lost.
  const version = await getPlanVersion(id);
  const project = await requireEditable(id);
  return (
    <div className="max-w-2xl">
      <Link href={`/admin/projects/${id}`} className="text-brand underline underline-offset-4">
        {project.name}
      </Link>
      <h1 className="mt-2 text-lead font-semibold">Edit milestones</h1>
      <p className="mb-4 text-muted">
        Weight is how much of the project each milestone counts for.
      </p>
      <PlanEditor
        action={savePlan.bind(null, id, version)}
        initial={project.milestones.map((milestone) => ({
          id: milestone.id,
          name: milestone.name,
          description: milestone.description ?? "",
          weight: String(milestone.weight),
          startDate: milestone.start_date ?? "",
          targetDate: milestone.target_date ?? "",
          clientVisible: milestone.client_visible,
        }))}
      />
    </div>
  );
}
