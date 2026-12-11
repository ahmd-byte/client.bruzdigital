import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <div>
        <h1 className="text-title font-semibold">Reset your password</h1>
        <p className="mt-1 text-muted">We’ll email you a link to choose a new one.</p>
      </div>
      <ForgotPasswordForm />
    </>
  );
}
