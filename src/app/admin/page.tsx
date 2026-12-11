import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/shared/states";
import { buttonStyles } from "@/components/ui/button";
import { requireStaff } from "@/features/auth/session";
import { OpenInvitations } from "@/features/invitations/open-invitations";
import { listOpenInvitations } from "@/features/invitations/service";
import { roleNames } from "@/features/team/schemas";
import { currentTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const { name, role } = await requireStaff();
  return (
    <div className="max-w-3xl">
      <h1 className="text-lead font-semibold">Overview</h1>
      <p className="mb-6 text-muted">
        Signed in as {name}, {roleNames[role].toLowerCase()}
      </p>
      {role === "super_admin" ? (
        <Waiting />
      ) : (
        <EmptyState
          title="No projects yet"
          description="Projects you’re assigned to will appear here."
        />
      )}
    </div>
  );
}

async function Waiting() {
  const invitations = await listOpenInvitations();
  if (invitations.length === 0) {
    return (
      <EmptyState
        title="Nobody is waiting to join"
        description="Invitations that haven’t been accepted will appear here."
        action={
          <Link href="/admin/clients/new" className={buttonStyles({ size: "compact" })}>
            Add client
          </Link>
        }
      />
    );
  }
  return (
    <>
      <h2 className="mb-2 font-semibold">Waiting to join</h2>
      <OpenInvitations items={invitations} now={currentTime()} showClient />
    </>
  );
}
