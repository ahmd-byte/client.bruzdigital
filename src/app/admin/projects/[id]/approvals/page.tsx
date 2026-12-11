import type { Metadata } from "next";
import { FormDialog } from "@/components/shared/form-dialog";
import { EmptyState } from "@/components/shared/states";
import { DeliverableList } from "@/features/approvals/deliverable-list";
import { DeliverableForm } from "@/features/approvals/forms";
import { listDeliverables } from "@/features/approvals/service";
import { requireStaff } from "@/features/auth/session";
import { ProjectHeader } from "@/features/projects/project-header";
import { visibleMilestones } from "@/features/projects/rules";
import { getProject } from "@/features/projects/service";
import { today } from "@/lib/dates";

export const metadata: Metadata = { title: "Approvals" };

export default async function ProjectApprovalsPage({
  params,
}: PageProps<"/admin/projects/[id]/approvals">) {
  await requireStaff();
  const { id } = await params;
  const project = await getProject(id);
  const items = await listDeliverables(id);
  return (
    <div className="max-w-3xl">
      <ProjectHeader project={project} current="approvals" />
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-muted">Work the client is asked to approve.</p>
        {!project.archived_at && (
          <FormDialog label="Prepare work" title="Prepare work for approval" primary>
            <DeliverableForm projectId={id} milestones={visibleMilestones(project.milestones)} />
          </FormDialog>
        )}
      </div>
      {items.length === 0 ? (
        <EmptyState
          title="Nothing to approve yet"
          description="Prepare a design, preview or feature. The client sees it once a lead sends it."
        />
      ) : (
        <DeliverableList items={items} today={today()} hideProject />
      )}
    </div>
  );
}
