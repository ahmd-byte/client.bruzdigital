import type { Metadata } from "next";
import Link from "next/link";
import { FormDialog } from "@/components/shared/form-dialog";
import { DecisionForm } from "@/features/approvals/forms";
import { clientStatusName, clientVersionStatusNames } from "@/features/approvals/rules";
import { canApprove, getOwnDeliverable } from "@/features/approvals/service";
import { VersionDetails, VersionHistory } from "@/features/approvals/version-details";
import { requireClient } from "@/features/auth/session";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Approval" };

export default async function ClientApprovalPage({ params }: PageProps<"/client/approvals/[id]">) {
  await requireClient();
  const { id } = await params;
  const [deliverable, approver] = await Promise.all([getOwnDeliverable(id), canApprove()]);
  const [latest, ...earlier] = deliverable.deliverable_versions;
  const version = latest!;
  const waiting = version.status === "submitted";
  return (
    <>
      <Link
        href="/client/approvals"
        className="inline-block py-2 text-brand underline underline-offset-4"
      >
        Approvals
      </Link>
      <h1 className="text-title font-semibold break-words">{deliverable.title}</h1>
      <p className="break-words text-muted">
        {deliverable.projects.name}
        {deliverable.milestones && `, ${deliverable.milestones.name}`}
      </p>
      <p className="mb-6">
        <span className="font-medium">{clientStatusName(version.status, approver)}</span>
        <span className="text-muted">
          , version {version.number}
          {version.submitted_at && `, sent ${formatDate(version.submitted_at)}`}
        </span>
      </p>

      <VersionDetails version={version} />

      {waiting && approver && (
        <section
          aria-labelledby="answer"
          className="mt-8 rounded-panel border border-orange bg-orange-tint p-4"
        >
          <h2 id="answer" className="mb-3 text-lead font-semibold">
            Are you happy with this?
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <FormDialog label="Approve" title="Approve this?" primary large>
              <DecisionForm versionId={version.id} />
            </FormDialog>
            <FormDialog label="Ask for changes" title="Ask for changes" large>
              <DecisionForm versionId={version.id} changes />
            </FormDialog>
          </div>
        </section>
      )}
      {waiting && !approver && (
        <p className="mt-8">A colleague who approves work for your business needs to answer.</p>
      )}
      {version.status === "changes_requested" && (
        <p className="mt-8">We’re working on it. A new version will appear here.</p>
      )}

      <VersionHistory versions={earlier} statusNames={clientVersionStatusNames} />
    </>
  );
}
