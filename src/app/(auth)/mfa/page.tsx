import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { landingPath } from "@/features/auth/access";
import { MfaCodeForm, MfaSetup } from "@/features/auth/forms";
import { getAccess, getAuthenticator } from "@/features/auth/session";
import { SignOutButton } from "@/features/auth/sign-out-button";

export const metadata: Metadata = { title: "Two-step sign-in" };

export default async function MfaPage({ searchParams }: PageProps<"/mfa">) {
  const access = await getAccess();
  const destination = landingPath(access);
  if (destination !== "/mfa") redirect(destination);

  const { next } = await searchParams;
  const { verified } = await getAuthenticator();
  return (
    <>
      <div>
        <h1 className="text-title font-semibold">
          {verified ? "Enter your sign-in code" : "Protect your account"}
        </h1>
        <p className="mt-1 text-muted">
          {verified
            ? "Open your authenticator app and enter the code for Bruz Digital."
            : "Staff accounts need a second step. You’ll need an app like Google Authenticator."}
        </p>
      </div>
      {verified ? (
        <MfaCodeForm next={next === "password" ? "password" : undefined} />
      ) : (
        <MfaSetup />
      )}
      <SignOutButton />
    </>
  );
}
