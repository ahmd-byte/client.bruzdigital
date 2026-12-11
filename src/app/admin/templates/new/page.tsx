import type { Metadata } from "next";
import Link from "next/link";
import { requireSuperAdmin } from "@/features/auth/session";
import { PlanEditor } from "@/features/projects/plan-editor";
import { saveTemplate } from "@/features/templates/actions";

export const metadata: Metadata = { title: "New template" };

export default async function NewTemplatePage() {
  await requireSuperAdmin();
  return (
    <div className="max-w-2xl">
      <Link href="/admin/templates" className="text-brand underline underline-offset-4">
        Templates
      </Link>
      <h1 className="mt-2 mb-4 text-lead font-semibold">New template</h1>
      <PlanEditor action={saveTemplate.bind(null, null)} initial={[]} templateName="" />
    </div>
  );
}
