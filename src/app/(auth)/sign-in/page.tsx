import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { landingPath } from "@/features/auth/access";
import { SignInForm } from "@/features/auth/forms";
import { getAccess } from "@/features/auth/session";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  const access = await getAccess();
  if (access.kind !== "anonymous") redirect(landingPath(access));
  return (
    <>
      <h1 className="text-title font-semibold">Sign in to your workspace</h1>
      <SignInForm />
      {env().APP_ENV === "development" && (
        <p className="border-t border-line pt-4 text-ui text-muted">
          Trying this on your computer?{" "}
          <Link href="/dev" className="font-medium text-brand underline underline-offset-4">
            Get a demo sign-in
          </Link>
        </p>
      )}
    </>
  );
}
