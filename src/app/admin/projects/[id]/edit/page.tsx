import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/features/auth/session";
import { EditProjectForm } from "@/features/projects/forms";
import { listTypes, requireEditable } from "@/features/projects/service";

export const metadata: Metadata = { title: "Edit project" };

export default async function EditProjectPage({ params }: PageProps<"/admin/projects/[id]/edit">) {
  await requireStaff();
  const { id } = await params;
  const project = await requireEditable(id);
  return (
    <div className="max-w-xl">
      <Link href={`/admin/projects/${id}`} className="text-brand underline underline-offset-4">
        {project.name}
      </Link>
      <h1 className="mt-2 mb-4 text-lead font-semibold">Edit details</h1>
      <EditProjectForm id={id} project={project} types={await listTypes()} />
    </div>
  );
}
