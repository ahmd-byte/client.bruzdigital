import type { Metadata } from "next";
import { pageTitle } from "@/components/shared/client-look";
import { requireClient } from "@/features/auth/session";
import { Notifications } from "@/features/notifications/notification-page";

export const metadata: Metadata = { title: "Notifications" };

export default async function ClientNotificationsPage({
  searchParams,
}: PageProps<"/client/notifications">) {
  await requireClient();
  return (
    <>
      <h1 className={`mb-6 ${pageTitle}`}>Notifications</h1>
      <Notifications
        path="/client/notifications"
        before={(await searchParams).before}
        empty="We’ll tell you here when there’s news about your projects."
      />
    </>
  );
}
