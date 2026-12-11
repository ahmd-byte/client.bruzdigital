import { ClientFrame } from "@/components/layouts/frames";
import { requireClient } from "@/features/auth/session";
import { SignOutButton } from "@/features/auth/sign-out-button";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const { organisation } = await requireClient();
  return (
    <ClientFrame organisation={organisation} account={<SignOutButton />}>
      {children}
    </ClientFrame>
  );
}
