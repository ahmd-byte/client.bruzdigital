import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { landingPath } from "@/features/auth/access";
import { getAccess } from "@/features/auth/session";
import { SignOutButton } from "@/features/auth/sign-out-button";

export const metadata: Metadata = { title: "No access" };

export default async function NoAccessPage() {
  const access = await getAccess();
  const destination = landingPath(access);
  if (destination !== "/no-access") redirect(destination);
  return (
    <>
      <div>
        <h1 className="text-title font-semibold">
          {access.kind === "none" ? "No workspace yet" : "Your access is paused"}
        </h1>
        <p className="mt-1 text-muted">
          {access.kind === "none"
            ? "This account isn’t linked to a workspace. Ask Bruz Digital for an invitation."
            : "Contact Bruz Digital to have it restored."}
        </p>
      </div>
      <SignOutButton />
    </>
  );
}
