import type { Metadata } from "next";
import { EmptyState } from "@/components/shared/states";
import { OwnDeliverableList } from "@/features/approvals/own-list";
import { canApprove, listOwnDeliverables } from "@/features/approvals/service";
import { requireClient } from "@/features/auth/session";

export const metadata: Metadata = { title: "Approvals" };

export default async function ClientApprovalsPage() {
  await requireClient();
  const [all, approver] = await Promise.all([listOwnDeliverables(), canApprove()]);
  const isWaiting = (item: (typeof all)[number]) =>
    item.deliverable_versions[0]!.status === "submitted";
  const waiting = all.filter(isWaiting);
  const answered = all.filter((item) => !isWaiting(item));
  return (
    <>
      <h1 className="text-title font-semibold">Approvals</h1>
      {all.length === 0 && (
        <EmptyState
          title="Nothing to approve yet"
          description="When we have something for you to look at, it will appear here."
        />
      )}
      {waiting.length > 0 && (
        <section aria-labelledby="waiting" className="mt-6">
          <h2 id="waiting" className="text-lead font-semibold">
            {approver ? "Waiting for you" : "Waiting for an answer"}
          </h2>
          {!approver && (
            <p className="mt-1 text-muted">A colleague who approves work needs to answer these.</p>
          )}
          <div className="mt-2">
            <OwnDeliverableList items={waiting} approver={approver} />
          </div>
        </section>
      )}
      {answered.length > 0 && (
        <section aria-labelledby="answered" className="mt-8">
          <h2 id="answered" className="mb-2 text-lead font-semibold">
            Answered
          </h2>
          <OwnDeliverableList items={answered} approver={approver} />
        </section>
      )}
    </>
  );
}
