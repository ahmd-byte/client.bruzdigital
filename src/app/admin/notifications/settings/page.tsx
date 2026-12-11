import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/features/auth/session";
import { groupsFor } from "@/features/notifications/kinds";
import { getMuted } from "@/features/notifications/service";
import { EmailSettingsForm } from "@/features/notifications/settings-form";

export const metadata: Metadata = { title: "Email settings" };

export default async function EmailSettingsPage() {
  const { role } = await requireStaff();
  const muted = await getMuted();
  return (
    <div className="max-w-3xl">
      <Link href="/admin/notifications" className="text-brand underline underline-offset-4">
        Notifications
      </Link>
      <h1 className="mt-2 text-lead font-semibold">Email settings</h1>
      <p className="mb-6 text-muted">Everything still appears under Notifications.</p>
      <EmailSettingsForm groups={groupsFor(role === "super_admin")} muted={muted} />
    </div>
  );
}
