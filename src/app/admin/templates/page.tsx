import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { EmptyState } from "@/components/shared/states";
import { buttonStyles } from "@/components/ui/button";
import { requireSuperAdmin } from "@/features/auth/session";
import { listTypes } from "@/features/projects/service";
import { deleteTemplate, removeType } from "@/features/templates/actions";
import { listTemplates } from "@/features/templates/service";
import { AddTypeForm } from "@/features/templates/type-form";

export const metadata: Metadata = { title: "Templates" };

export default async function TemplatesPage() {
  await requireSuperAdmin();
  const [templates, types] = await Promise.all([listTemplates(), listTypes()]);
  return (
    <div className="max-w-3xl">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-lead font-semibold">Templates</h1>
        <Link href="/admin/templates/new" className={buttonStyles({ size: "compact" })}>
          New template
        </Link>
      </div>
      <p className="mb-4 text-muted">
        Starting milestones for new projects. Changes here never affect existing projects.
      </p>
      {templates.length === 0 ? (
        <EmptyState
          title="No templates yet"
          description="Add one to reuse the same milestones on new projects."
        />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {templates.map(({ id, name, project_template_milestones: milestones }) => (
            <li
              key={id}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
            >
              <div className="min-w-0">
                <p className="font-medium break-words">{name}</p>
                <p className="break-words text-muted">
                  {milestones.map((milestone) => milestone.name).join(", ")}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link
                  href={`/admin/templates/${id}`}
                  aria-label={`Edit ${name}`}
                  className={buttonStyles({ variant: "secondary", size: "compact" })}
                >
                  Edit
                </Link>
                <ConfirmAction
                  label="Delete"
                  accessibleLabel={`Delete ${name}`}
                  title={`Delete ${name}?`}
                  description="Existing projects keep their milestones. This can’t be undone."
                  action={deleteTemplate.bind(null, id)}
                  danger
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-10 mb-3 flex items-center justify-between gap-4">
        <h2 className="font-semibold">Project types</h2>
        <FormDialog label="Add type" title="Add a project type">
          <AddTypeForm />
        </FormDialog>
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {types.map((name) => (
          <li key={name} className="flex items-center justify-between gap-4 py-2">
            <span className="min-w-0 break-words">{name}</span>
            <ConfirmAction
              label="Remove"
              accessibleLabel={`Remove ${name}`}
              title={`Remove ${name}?`}
              description="It can only be removed if no project uses it."
              action={removeType.bind(null, name)}
              danger
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
