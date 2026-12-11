import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireSuperAdmin } from "@/features/auth/session";
import { PlanEditor } from "@/features/projects/plan-editor";
import { saveTemplate } from "@/features/templates/actions";
import { listTemplates } from "@/features/templates/service";

export const metadata: Metadata = { title: "Edit template" };

export default async function TemplatePage({ params }: PageProps<"/admin/templates/[id]">) {
  await requireSuperAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [template] = await listTemplates(id);
  if (!template) notFound();
  return (
    <div className="max-w-2xl">
      <Link href="/admin/templates" className="text-brand underline underline-offset-4">
        Templates
      </Link>
      <h1 className="mt-2 mb-4 text-lead font-semibold">Edit template</h1>
      <PlanEditor
        action={saveTemplate.bind(null, id)}
        templateName={template.name}
        initial={template.project_template_milestones.map(({ name, weight }) => ({
          id: null,
          name,
          description: "",
          weight: String(weight),
          startDate: "",
          targetDate: "",
          clientVisible: true,
        }))}
      />
    </div>
  );
}
