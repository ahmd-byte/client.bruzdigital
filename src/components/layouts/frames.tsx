"use client";

import {
  Bell,
  BriefcaseBusiness,
  Building2,
  CircleCheck,
  FilePenLine,
  FolderOpen,
  House,
  LayoutTemplate,
  Newspaper,
  Plug,
  ScrollText,
  Users,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { AdminShell, ClientShell, type NavItem } from "./shell";

// Only pages that exist are listed. Each stage adds its own.
const staffItems: NavItem[] = [
  { label: "Overview", href: "/admin", icon: House },
  { label: "Projects", href: "/admin/projects", icon: FolderOpen },
  { label: "Approvals", href: "/admin/approvals", icon: CircleCheck },
  { label: "AI drafts", href: "/admin/drafts", icon: FilePenLine },
  { label: "Notifications", href: "/admin/notifications", icon: Bell },
];
const superAdminItems: NavItem[] = [
  ...staffItems,
  { label: "Clients", href: "/admin/clients", icon: Building2 },
  { label: "Team", href: "/admin/team", icon: Users },
  { label: "Templates", href: "/admin/templates", icon: LayoutTemplate },
  { label: "Integrations", href: "/admin/integrations", icon: Plug },
  { label: "Audit log", href: "/admin/audit", icon: ScrollText },
];
const clientItems: NavItem[] = [
  { label: "Overview", href: "/client", icon: House, primary: true },
  { label: "Projects", href: "/client/projects", icon: FolderOpen, primary: true },
  { label: "Approvals", href: "/client/approvals", icon: CircleCheck, primary: true },
  { label: "Notifications", href: "/client/notifications", icon: Bell, primary: true },
  { label: "Updates", href: "/client/updates", icon: Newspaper },
  { label: "My Bruz team", href: "/client/team", icon: Users },
  { label: "Business profile", href: "/client/profile", icon: BriefcaseBusiness },
];

/** The section a page belongs to: /admin/clients/123 is part of Clients. */
function useCurrent(items: NavItem[]) {
  const path = usePathname();
  const within = items.filter(({ href }) => path === href || path.startsWith(`${href}/`));
  return within.reduce((best, { href }) => (href.length > best.length ? href : best), "");
}

const withUnread = (items: NavItem[], unread: number) =>
  items.map((item) => (item.icon === Bell ? { ...item, badge: unread } : item));

type FrameProps = { unread: number; account: React.ReactNode; children: React.ReactNode };

export function AdminFrame({ superAdmin, unread, ...props }: FrameProps & { superAdmin: boolean }) {
  const items = withUnread(superAdmin ? superAdminItems : staffItems, unread);
  return (
    <AdminShell items={items} currentHref={useCurrent(items)} workspaceName="Admin" {...props} />
  );
}

export function ClientFrame({
  organisation,
  unread,
  ...props
}: FrameProps & { organisation: string }) {
  const items = withUnread(clientItems, unread);
  return (
    <ClientShell
      items={items}
      currentHref={useCurrent(items)}
      workspaceName={organisation}
      {...props}
    />
  );
}
