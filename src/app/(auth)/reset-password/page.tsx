import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConfirmResetForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Reset your password" };

/** Opening the link uses nothing up, because email scanners open links too. */
export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  if (typeof token !== "string") redirect("/forgot-password");
  return (
    <>
      <h1 className="text-title font-semibold">Reset your password</h1>
      <ConfirmResetForm token={token} />
    </>
  );
}
