"use client";

import { Bell, CircleCheck, FolderOpen, House, Newspaper, Settings, Users } from "lucide-react";
import { ClientShell, type NavItem } from "@/components/layouts/shell";
import { ActionNotice } from "@/components/shared/action-notice";
import { MilestoneStrip } from "@/components/shared/milestone-rail";
import { Button } from "@/components/ui/button";
import { sampleMilestones } from "../sample";

const here = "/dev/client";
const items: NavItem[] = [
  { label: "Overview", href: here, icon: House, primary: true },
  { label: "Projects", href: `${here}?p=projects`, icon: FolderOpen, primary: true },
  { label: "Progress updates", href: `${here}?p=updates`, icon: Newspaper },
  { label: "Approvals", href: `${here}?p=approvals`, icon: CircleCheck, primary: true },
  { label: "My Bruz team", href: `${here}?p=team`, icon: Users },
  { label: "Notifications", href: `${here}?p=notifications`, icon: Bell, primary: true },
  { label: "Settings", href: `${here}?p=settings`, icon: Settings },
];

export function ClientPreview() {
  return (
    <ClientShell items={items} currentHref={here} workspaceName="Sample Company">
      <p className="mb-4 text-ui text-muted">Design preview with sample data</p>
      <h1 className="mb-4 text-title font-semibold">Good morning, Aina</h1>
      <ActionNotice
        title="The homepage design needs your approval"
        action={<Button>Review the design</Button>}
      />

      <section aria-labelledby="project" className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="project" className="text-lead font-semibold">
            Online store
          </h2>
          <p className="text-muted">In progress, 50% complete</p>
        </div>
        <div className="my-4">
          <MilestoneStrip milestones={sampleMilestones} />
        </div>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-ui text-muted">Done</dt>
            <dd>Requirements and design</dd>
          </div>
          <div>
            <dt className="text-ui font-medium text-turquoise-text">Now</dt>
            <dd className="font-semibold">Building your product pages</dd>
          </div>
          <div>
            <dt className="text-ui text-muted">Next</dt>
            <dd>Testing on phones and computers</dd>
          </div>
        </dl>
        <p className="mt-4 text-muted">Expected by 30 January 2027. Led by Sample Lead.</p>
      </section>

      <section aria-labelledby="update" className="mt-8 border-t border-line pt-6">
        <p className="text-ui text-muted">Latest update, 9 December 2026</p>
        <h2 id="update" className="mt-1 font-semibold">
          Your product pages are taking shape
        </h2>
        <p className="mt-1 max-w-prose">
          Customers will be able to filter products by size and colour. We’re still working on the
          checkout, and expect to show it to you next week.
        </p>
      </section>
    </ClientShell>
  );
}
