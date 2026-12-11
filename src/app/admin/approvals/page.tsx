import type { Metadata } from "next";
import { EmptyState } from "@/components/shared/states";
import { DeliverableList } from "@/features/approvals/deliverable-list";
import type { VersionStatus } from "@/features/approvals/rules";
import { listDeliverables } from "@/features/approvals/service";
import { requireStaff } from "@/features/auth/session";
import { today } from "@/lib/dates";

export const metadata: Metadata = { title: "Approvals" };

// Whatever needs us comes first.
const groups: { status: VersionStatus; title: string }[] = [
  { status: "changes_requested", title: "The client asked for changes" },
  { status: "draft", title: "Not sent yet" },
  { status: "submitted", title: "Waiting for the client" },
  { status: "approved", title: "Approved" },
];

export default async function ApprovalsPage() {
  await requireStaff();
  const all = await listDeliverables();
  const date = today();
  return (
    <div className="max-w-3xl">
      <h1 className="mb-6 text-lead font-semibold">Approvals</h1>
      {all.length === 0 && (
        <EmptyState
          title="Nothing to approve yet"
          description="Prepare work from a project’s Approvals tab, and it will appear here."
        />
      )}
      {groups.map(({ status, title }) => {
        const items = all.filter((item) => item.deliverable_versions[0]!.status === status);
        if (items.length === 0) return null;
        return (
          <section key={status} aria-labelledby={status} className="mb-8">
            <h2 id={status} className="mb-2 font-semibold">
              {title}
            </h2>
            <DeliverableList items={items} today={date} />
          </section>
        );
      })}
    </div>
  );
}
