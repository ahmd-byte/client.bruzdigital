"use client";

import { House } from "lucide-react";
import { usePathname } from "next/navigation";
import { AdminShell, ClientShell, type NavItem } from "./shell";

// Only pages that exist are listed. Each stage adds its own.
const adminItems: NavItem[] = [{ label: "Overview", href: "/admin", icon: House }];
const clientItems: NavItem[] = [{ label: "Overview", href: "/client", icon: House, primary: true }];

type FrameProps = { account: React.ReactNode; children: React.ReactNode };

export function AdminFrame(props: FrameProps) {
  return (
    <AdminShell items={adminItems} currentHref={usePathname()} workspaceName="Admin" {...props} />
  );
}

export function ClientFrame({ organisation, ...props }: FrameProps & { organisation: string }) {
  return (
    <ClientShell
      items={clientItems}
      currentHref={usePathname()}
      workspaceName={organisation}
      {...props}
    />
  );
}
