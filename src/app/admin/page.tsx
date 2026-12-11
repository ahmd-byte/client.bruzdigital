import type { Metadata } from "next";
import { EmptyState } from "@/components/shared/states";
import { requireStaff } from "@/features/auth/session";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const { name, role } = await requireStaff();
  return (
    <>
      <h1 className="text-lead font-semibold">Overview</h1>
      <p className="text-muted">
        Signed in as {name}, {role === "super_admin" ? "super admin" : "staff"}
      </p>
      <EmptyState
        title="Nothing to manage yet"
        description="Clients and projects will appear here once those tools are built."
      />
    </>
  );
}
