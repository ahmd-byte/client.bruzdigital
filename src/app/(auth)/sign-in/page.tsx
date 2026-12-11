import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { landingPath } from "@/features/auth/access";
import { SignInForm } from "@/features/auth/forms";
import { getAccess } from "@/features/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  const access = await getAccess();
  if (access.kind !== "anonymous") redirect(landingPath(access));
  return (
    <>
      <h1 className="text-title font-semibold">Sign in to your workspace</h1>
      <SignInForm />
    </>
  );
}
