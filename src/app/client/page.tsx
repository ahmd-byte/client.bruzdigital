import type { Metadata } from "next";
import { EmptyState } from "@/components/shared/states";
import { requireClient } from "@/features/auth/session";

export const metadata: Metadata = { title: "Overview" };

export default async function ClientOverviewPage() {
  const { name } = await requireClient();
  return (
    <>
      <h1 className="text-title font-semibold">Welcome, {name}</h1>
      <EmptyState
        title="No projects yet"
        description="Your first project will appear here as soon as we set it up."
      />
    </>
  );
}
