import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { recoveredRecently } from "@/features/auth/access";
import { NewPasswordForm } from "@/features/auth/forms";
import { getAuthenticator, getClaims } from "@/features/auth/session";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function NewPasswordPage() {
  const claims = await getClaims();
  if (!claims || !recoveredRecently(claims.amr)) redirect("/forgot-password");
  if (claims.aal !== "aal2" && (await getAuthenticator()).verified) redirect("/mfa?next=password");
  return (
    <>
      <h1 className="text-title font-semibold">Choose a new password</h1>
      <NewPasswordForm />
    </>
  );
}
