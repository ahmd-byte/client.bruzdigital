import { AdminFrame } from "@/components/layouts/frames";
import { requireStaff } from "@/features/auth/session";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { KeepFresh } from "@/features/notifications/keep-fresh";
import { countUnread } from "@/features/notifications/service";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role } = await requireStaff();
  return (
    <AdminFrame
      superAdmin={role === "super_admin"}
      unread={await countUnread()}
      account={<SignOutButton />}
    >
      <KeepFresh />
      {children}
    </AdminFrame>
  );
}
