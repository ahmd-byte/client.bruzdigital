import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/shared/states";
import { buttonStyles } from "@/components/ui/button";
import { requireSuperAdmin } from "@/features/auth/session";
import { listClients } from "@/features/clients/service";
import { NewProjectForm } from "@/features/projects/forms";
import { listTypes } from "@/features/projects/service";
import { listStaff } from "@/features/team/service";
import { listTemplates } from "@/features/templates/service";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage({ searchParams }: PageProps<"/admin/projects/new">) {
  await requireSuperAdmin();
  const [clients, staff, templates, types, { client }] = await Promise.all([
    listClients({}),
    listStaff(),
    listTemplates(),
    listTypes(),
    searchParams,
  ]);
  return (
    <div className="max-w-xl">
      <Link href="/admin/projects" className="text-brand underline underline-offset-4">
        Projects
      </Link>
      <h1 className="mt-2 mb-4 text-lead font-semibold">New project</h1>
      {clients.length === 0 ? (
        <EmptyState
          title="Add a client first"
          description="Every project belongs to a client."
          action={
            <Link href="/admin/clients/new" className={buttonStyles()}>
              Add client
            </Link>
          }
        />
      ) : (
        <NewProjectForm
          clients={clients.map(({ id, name }) => ({ value: id, label: name }))}
          staff={staff
            .filter(({ status }) => status === "active")
            .map(({ user_id, profiles }) => ({ value: user_id, label: profiles.full_name }))}
          templates={templates.map(({ id, name }) => ({ value: id, label: name }))}
          types={types}
          clientId={typeof client === "string" ? client : undefined}
        />
      )}
    </div>
  );
}
