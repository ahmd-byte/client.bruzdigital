import type { Metadata } from "next";
import { AcceptForm } from "@/features/auth/forms";
import { findInvitation } from "@/features/invitations/service";

export const metadata: Metadata = { title: "Your invitation" };

/** Opening the link uses nothing up, because email scanners open links too. */
export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const invitation = await findInvitation(token);

  if (!invitation) {
    return (
      <div>
        <h1 className="text-title font-semibold">This invitation isn’t valid</h1>
        <p className="mt-1 text-muted">
          It may have expired, been replaced, or already been used. Ask Bruz Digital for a new one.
        </p>
      </div>
    );
  }
  return (
    <>
      <div>
        <h1 className="text-title font-semibold">
          {invitation.organisation ?? "Join the Bruz Digital team"}
        </h1>
        <p className="mt-1 text-muted">
          {invitation.kind === "client"
            ? "Activate your account to see your projects with Bruz Digital."
            : "Activate your staff account."}
        </p>
      </div>
      <AcceptForm token={token} email={invitation.email} fullName={invitation.fullName} />
    </>
  );
}
