import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "./states";

// The look shared by every client page. DESIGN.md section 3.
export const pageTitle = "text-title font-bold tracking-tight break-words sm:text-hero";
export const sectionTitle = "text-lead font-bold tracking-tight break-words sm:text-title";
export const panel = "rounded-card bg-white shadow-card";
/** Keeps words level with each other, inside a panel. */
export const panelSides = "px-5 sm:px-8";
export const quietLink =
  "inline-flex min-h-11 items-center gap-1 font-medium text-brand hover:text-brand-strong";

export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className={cn(quietLink, "-ml-1")}>
      <ChevronLeft size={20} aria-hidden />
      {children}
    </Link>
  );
}

export function EmptyPanel(props: React.ComponentProps<typeof EmptyState>) {
  return (
    <div className={cn(panel, panelSides, "mt-6")}>
      <EmptyState {...props} />
    </div>
  );
}
