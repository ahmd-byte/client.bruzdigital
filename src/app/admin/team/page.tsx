import type { Metadata } from "next";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { FormDialog } from "@/components/shared/form-dialog";
import { getClaims, requireSuperAdmin } from "@/features/auth/session";
import { OpenInvitations } from "@/features/invitations/open-invitations";
import { listOpenInvitations } from "@/features/invitations/service";
import { setStaffStatus } from "@/features/team/actions";
import { EditStaffForm, InviteStaffForm } from "@/features/team/forms";
import { roleNames } from "@/features/team/schemas";
import { listStaff } from "@/features/team/service";
import { currentTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  await requireSuperAdmin();
  const [staff, invitations, claims] = await Promise.all([
    listStaff(),
    listOpenInvitations({ kind: "staff" }),
    getClaims(),
  ]);

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-lead font-semibold">Team</h1>
        <FormDialog label="Invite team member" title="Invite a team member" primary>
          <InviteStaffForm />
        </FormDialog>
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {staff.map(({ user_id, role, job_title, status, profiles: person }) => {
          const self = user_id === claims?.sub;
          const active = status === "active";
          return (
            <li
              key={user_id}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {person.full_name}
                  {self && " (you)"}
                </p>
                <p className="break-words text-muted">{person.email}</p>
                <p className="text-muted">
                  {roleNames[role]}
                  {job_title && `, ${job_title}`}
                  {!active && <span className="text-danger">, suspended</span>}
                </p>
              </div>
              {!self && (
                <div className="flex shrink-0 gap-2">
                  <FormDialog
                    label="Edit"
                    accessibleLabel={`Edit ${person.full_name}`}
                    title={`Edit ${person.full_name}`}
                  >
                    <EditStaffForm userId={user_id} role={role} jobTitle={job_title} />
                  </FormDialog>
                  <ConfirmAction
                    label={active ? "Suspend" : "Restore access"}
                    accessibleLabel={`${active ? "Suspend" : "Restore access for"} ${person.full_name}`}
                    title={
                      active
                        ? `Suspend ${person.full_name}?`
                        : `Restore access for ${person.full_name}?`
                    }
                    description={
                      active
                        ? "They lose access straight away. You can restore it at any time."
                        : "They’ll be able to use the portal again."
                    }
                    action={setStaffStatus.bind(null, user_id, active ? "suspended" : "active")}
                    danger={active}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {invitations.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 font-semibold">Waiting to join</h2>
          <OpenInvitations items={invitations} now={currentTime()} />
        </>
      )}
    </div>
  );
}
