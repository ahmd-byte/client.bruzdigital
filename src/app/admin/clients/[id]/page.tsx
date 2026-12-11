import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { buttonStyles } from "@/components/ui/button";
import { requireSuperAdmin } from "@/features/auth/session";
import { changeMember } from "@/features/clients/actions";
import { ClientDetailsForm, InvitePersonForm, NotesForm } from "@/features/clients/forms";
import { getClient } from "@/features/clients/service";
import { StatusActions, statusNames } from "@/features/clients/status";
import { OpenInvitations } from "@/features/invitations/open-invitations";
import { listOpenInvitations } from "@/features/invitations/service";
import { ProjectList } from "@/features/projects/project-list";
import { listProjects } from "@/features/projects/service";
import { currentTime, formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Client" };

export default async function ClientPage({ params }: PageProps<"/admin/clients/[id]">) {
  await requireSuperAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [client, invitations, projects] = await Promise.all([
    getClient(id),
    listOpenInvitations({ organisationId: id }),
    listProjects({ organisationId: id }),
  ]);
  if (!client) notFound();
  const people = client.client_memberships;
  const canInvite = client.status === "invited" || client.status === "active";

  return (
    <div className="max-w-3xl">
      <Link href="/admin/clients" className="text-brand underline underline-offset-4">
        Clients
      </Link>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lead font-semibold break-words">{client.name}</h1>
          <p className="text-muted">
            {statusNames[client.status]}, added {formatDate(client.created_at)}
          </p>
        </div>
        <StatusActions id={id} name={client.name} status={client.status} />
      </div>

      <section aria-labelledby="people" className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="people" className="font-semibold">
            People
          </h2>
          {canInvite && (
            <FormDialog label="Invite person" title={`Invite someone from ${client.name}`}>
              <InvitePersonForm id={id} />
            </FormDialog>
          )}
        </div>
        {people.length === 0 ? (
          <p className="text-muted">Nobody has joined yet.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {people.map(({ user_id, can_approve, status, profiles: person }) => (
              <li
                key={user_id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium">{person.full_name}</p>
                  <p className="break-words text-muted">{person.email}</p>
                  <p className={status === "suspended" ? "text-danger" : "text-muted"}>
                    {status === "suspended"
                      ? "Suspended"
                      : can_approve
                        ? "Can approve work"
                        : "Can view only"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {status === "active" && (
                    <ConfirmAction
                      label={can_approve ? "Stop approvals" : "Allow approvals"}
                      accessibleLabel={`${can_approve ? "Stop" : "Allow"} approvals by ${person.full_name}`}
                      title={
                        can_approve
                          ? `Stop ${person.full_name} approving work?`
                          : `Let ${person.full_name} approve work?`
                      }
                      description={
                        can_approve
                          ? "They’ll still see projects. Past approvals stay."
                          : "Their approval will count as the client’s decision."
                      }
                      action={changeMember.bind(null, user_id, { can_approve: !can_approve })}
                    />
                  )}
                  <ConfirmAction
                    label={status === "active" ? "Suspend" : "Restore access"}
                    accessibleLabel={`${status === "active" ? "Suspend" : "Restore access for"} ${person.full_name}`}
                    title={
                      status === "active"
                        ? `Suspend ${person.full_name}?`
                        : `Restore access for ${person.full_name}?`
                    }
                    description={
                      status === "active"
                        ? "They lose access straight away. You can restore it at any time."
                        : "They’ll be able to use the portal again."
                    }
                    action={changeMember.bind(null, user_id, {
                      status: status === "active" ? "suspended" : "active",
                    })}
                    danger={status === "active"}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        {invitations.length > 0 && (
          <>
            <h3 className="mt-6 mb-2 font-medium">Waiting to join</h3>
            <OpenInvitations items={invitations} now={currentTime()} />
          </>
        )}
      </section>

      <section aria-labelledby="projects" className="mt-10">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="projects" className="font-semibold">
            Projects
          </h2>
          {client.status !== "archived" && (
            <Link
              href={`/admin/projects/new?client=${id}`}
              className={buttonStyles({ variant: "secondary", size: "compact" })}
            >
              New project
            </Link>
          )}
        </div>
        {projects.length === 0 ? (
          <p className="text-muted">No projects yet.</p>
        ) : (
          <ProjectList projects={projects} />
        )}
      </section>

      <section aria-labelledby="details" className="mt-10">
        <h2 id="details" className="font-semibold">
          Business details
        </h2>
        <p className="mb-4 text-muted">The client can see and edit these.</p>
        <ClientDetailsForm id={id} profile={client} />
      </section>

      <section aria-labelledby="notes" className="mt-10">
        <h2 id="notes" className="font-semibold">
          Internal notes
        </h2>
        <p className="mb-4 text-muted">Only your team sees these.</p>
        <NotesForm id={id} notes={client.client_internal_notes} />
      </section>
    </div>
  );
}
