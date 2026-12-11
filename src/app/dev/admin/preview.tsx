"use client";

import {
  Bell,
  Building2,
  CircleCheck,
  FilePenLine,
  FolderOpen,
  House,
  ListTodo,
  Plug,
  ScrollText,
  Settings,
  Users,
} from "lucide-react";
import { AdminShell, type NavItem } from "@/components/layouts/shell";
import { MilestoneStrip } from "@/components/shared/milestone-rail";
import { Button } from "@/components/ui/button";
import { sampleMilestones } from "../sample";

const here = "/dev/admin";
const items: NavItem[] = [
  { label: "Overview", href: here, icon: House },
  { label: "Clients", href: `${here}?p=clients`, icon: Building2 },
  { label: "Projects", href: `${here}?p=projects`, icon: FolderOpen },
  { label: "Team members", href: `${here}?p=team`, icon: Users },
  { label: "Tasks", href: `${here}?p=tasks`, icon: ListTodo },
  { label: "AI review centre", href: `${here}?p=review`, icon: FilePenLine },
  { label: "Approvals", href: `${here}?p=approvals`, icon: CircleCheck },
  { label: "Integrations", href: `${here}?p=integrations`, icon: Plug },
  { label: "Notifications", href: `${here}?p=notifications`, icon: Bell },
  { label: "Audit logs", href: `${here}?p=audit`, icon: ScrollText },
  { label: "Settings", href: `${here}?p=settings`, icon: Settings },
];

const rows = [
  { project: "Online store", client: "Sample Company", status: "Awaiting client", due: "30 Jan" },
  { project: "Booking automation", client: "Example Clinic", status: "In progress", due: "14 Feb" },
  { project: "Stock dashboard", client: "Demo Trading", status: "Planning", due: "Not set" },
];

const attention = [
  { what: "Homepage design: changes requested", where: "Online store" },
  { what: "Testing is 2 days overdue", where: "Booking automation" },
];

export function AdminPreview() {
  return (
    <AdminShell items={items} currentHref={here} workspaceName="Admin">
      <p className="mb-3 text-muted">Design preview with sample data</p>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-lead font-semibold">Overview</h1>
        <Button size="compact">New project</Button>
      </div>

      <h2 className="font-semibold">Needs attention</h2>
      <ul className="mt-2 mb-6 divide-y divide-line border-y border-line">
        {attention.map(({ what, where }) => (
          <li key={what} className="flex items-center justify-between gap-4 py-2">
            <p className="min-w-0">
              <span className="font-medium">{what}</span>{" "}
              <span className="text-muted">{where}</span>
            </p>
            <Button size="compact" variant="quiet" className="-mr-3" aria-label={`Open: ${what}`}>
              Open
            </Button>
          </li>
        ))}
      </ul>

      <h2 className="font-semibold">Active projects</h2>
      <table className="mt-2 hidden w-full text-left sm:table">
        <thead>
          <tr className="border-b border-line text-muted">
            {["Project", "Client", "Status", "Milestones", "Due"].map((heading) => (
              <th key={heading} scope="col" className="py-2 pr-4 font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.project} className="border-b border-line hover:bg-frost">
              <th scope="row" className="py-2.5 pr-4 font-medium">
                {row.project}
              </th>
              <td className="pr-4">{row.client}</td>
              <td className="pr-4">{row.status}</td>
              <td className="w-40 pr-4">
                {row.status === "Planning" ? (
                  <span className="text-muted">Not set</span>
                ) : (
                  <MilestoneStrip milestones={sampleMilestones} />
                )}
              </td>
              <td className="whitespace-nowrap">{row.due}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-2 divide-y divide-line border-y border-line sm:hidden">
        {rows.map((row) => (
          <li key={row.project} className="py-3">
            <p className="font-medium">{row.project}</p>
            <p className="text-muted">
              {row.client}. {row.status}. Due: {row.due}
            </p>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
