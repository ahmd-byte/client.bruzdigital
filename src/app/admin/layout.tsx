import { AdminFrame } from "@/components/layouts/frames";
import { requireStaff } from "@/features/auth/session";
import { SignOutButton } from "@/features/auth/sign-out-button";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireStaff();
  return <AdminFrame account={<SignOutButton />}>{children}</AdminFrame>;
}
