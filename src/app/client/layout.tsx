import { ClientFrame } from "@/components/layouts/frames";
import { requireClient } from "@/features/auth/session";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { KeepFresh } from "@/features/notifications/keep-fresh";
import { countUnread } from "@/features/notifications/service";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const { organisation } = await requireClient();
  return (
    <ClientFrame
      organisation={organisation}
      unread={await countUnread()}
      account={<SignOutButton />}
    >
      <KeepFresh />
      {children}
    </ClientFrame>
  );
}
