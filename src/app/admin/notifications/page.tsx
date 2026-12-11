import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/features/auth/session";
import { Notifications } from "@/features/notifications/notification-page";

export const metadata: Metadata = { title: "Notifications" };

export default async function AdminNotificationsPage({
  searchParams,
}: PageProps<"/admin/notifications">) {
  await requireStaff();
  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-lead font-semibold">Notifications</h1>
        <Link
          href="/admin/notifications/settings"
          className="py-2 text-brand underline underline-offset-4"
        >
          Email settings
        </Link>
      </div>
      <Notifications
        path="/admin/notifications"
        before={(await searchParams).before}
        empty="Answers from clients, drafts to review and new tasks will appear here."
        dense
      />
    </div>
  );
}
