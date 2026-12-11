"use client";

import Link from "next/link";
import { Menu, type LucideIcon } from "lucide-react";
import { Wordmark } from "@/components/shared/wordmark";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * `badge` counts what is unread.
 * `primary` items get a place in the client's phone bar; the rest go under More.
 */
export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  primary?: boolean;
  badge?: number;
};

type ShellProps = {
  items: NavItem[];
  currentHref: string;
  workspaceName: string;
  /** Sign-out and similar; sits in the header on phones and the sidebar on desktop. */
  account?: React.ReactNode;
  children: React.ReactNode;
};

function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only z-20 rounded-control bg-brand px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
    >
      Skip to content
    </a>
  );
}

/** What the badge says, which a spoken name must repeat. */
const shown = (count: number) => (count > 9 ? "9+" : String(count));

function Badge({ count, className }: { count?: number; className?: string }) {
  if (!count) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[0.6875rem] leading-none font-semibold text-white",
        className,
      )}
    >
      {shown(count)}
    </span>
  );
}

const Unread = ({ count }: { count?: number }) =>
  count ? <span className="sr-only">, {count} unread</span> : null;

function NavList({
  items,
  currentHref,
  dense,
  closeOnPick,
}: {
  items: NavItem[];
  currentHref: string;
  dense?: boolean;
  closeOnPick?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map(({ label, href, icon: Icon, badge }) => {
        const current = href === currentHref;
        const link = (
          <Link
            href={href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-control px-3 transition-colors duration-150",
              dense ? "h-9 text-ui" : "h-11 text-body",
              current
                ? "bg-brand-tint font-semibold text-brand"
                : "text-ink hover:bg-brand-tint/60",
            )}
          >
            <Icon size={dense ? 16 : 20} aria-hidden className="shrink-0" />
            <span>
              {label}
              <Unread count={badge} />
            </span>
            <Badge count={badge} className="ml-auto" />
          </Link>
        );
        return <li key={href}>{closeOnPick ? <DialogClose asChild>{link}</DialogClose> : link}</li>;
      })}
    </ul>
  );
}

/** Roomy layout: sidebar on desktop, bottom bar on phones. */
export function ClientShell({ items, currentHref, workspaceName, account, children }: ShellProps) {
  const primary = items.filter((item) => item.primary);
  const rest = items.filter((item) => !item.primary);
  return (
    <div data-look="soft" className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <SkipLink />
      <header className="flex min-h-14 items-center justify-between gap-4 border-b border-line bg-white px-4 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-stretch lg:justify-start lg:gap-6 lg:border-r lg:border-b-0 lg:p-4 lg:pt-6">
        <div className="flex min-w-0 items-baseline gap-2 lg:flex-col lg:gap-0 lg:px-3">
          <span className="shrink-0">
            <Wordmark />
          </span>
          <span className="max-w-full min-w-0 truncate text-ui text-muted">{workspaceName}</span>
        </div>
        <nav aria-label="Main" className="hidden lg:block">
          <NavList items={items} currentHref={currentHref} />
        </nav>
        <div className="lg:mt-auto lg:px-3">{account}</div>
      </header>

      <main id="main" tabIndex={-1} className="min-w-0 px-4 py-6 pb-28 sm:px-8 lg:px-12 lg:py-10">
        <div className="max-w-[55rem]">{children}</div>
      </main>

      <nav
        aria-label="Main"
        className={cn(
          "fixed inset-x-0 bottom-0 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden",
          items.length < 2 && "hidden",
        )}
      >
        <ul className="flex">
          {primary.map(({ label, href, icon: Icon, badge }) => (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-current={href === currentHref ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-label -outline-offset-2",
                  href === currentHref ? "font-semibold text-brand" : "text-muted",
                )}
              >
                <span className="relative">
                  <Icon size={20} aria-hidden />
                  <Badge count={badge} className="absolute -top-2 left-1/2" />
                </span>
                <span>
                  {label}
                  <Unread count={badge} />
                </span>
              </Link>
            </li>
          ))}
          {rest.length > 0 && (
            <li className="min-w-0 flex-1">
              <Dialog>
                <DialogTrigger className="flex h-16 w-full flex-col items-center justify-center gap-1 text-label text-muted -outline-offset-2">
                  <Menu size={20} aria-hidden />
                  More
                </DialogTrigger>
                <DialogContent title="More">
                  <nav aria-label="More">
                    <NavList items={rest} currentHref={currentHref} closeOnPick />
                  </nav>
                </DialogContent>
              </Dialog>
            </li>
          )}
        </ul>
      </nav>
    </div>
  );
}

/** Dense layout: fixed sidebar on desktop, menu dialog on small screens. */
export function AdminShell({ items, currentHref, workspaceName, account, children }: ShellProps) {
  const unread = items.reduce((total, { badge = 0 }) => total + badge, 0);
  return (
    <div className="min-h-dvh bg-white text-ui lg:grid lg:grid-cols-[13rem_1fr]">
      <SkipLink />
      <header className="flex min-h-14 items-center justify-between gap-4 border-b border-line bg-frost px-4 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-stretch lg:justify-start lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-2 lg:py-4">
        <div className="flex items-baseline gap-2 lg:px-3">
          <Wordmark />
          <span className="text-muted">{workspaceName}</span>
        </div>
        <nav aria-label="Main" className="hidden lg:block">
          <NavList items={items} currentHref={currentHref} dense />
        </nav>
        <div className="ml-auto lg:mt-auto lg:ml-0 lg:px-3">{account}</div>
        <div className={cn("lg:hidden", items.length < 2 && "hidden")}>
          <Dialog>
            <DialogTrigger
              aria-label={unread ? `Open menu, ${shown(unread)} unread` : "Open menu"}
              className="grid size-11 place-items-center rounded-control hover:bg-brand-tint"
            >
              <span className="relative">
                <Menu size={20} aria-hidden />
                <Badge count={unread} className="absolute -top-2 left-1/2" />
              </span>
            </DialogTrigger>
            <DialogContent title="Menu">
              <nav aria-label="Main">
                <NavList items={items} currentHref={currentHref} closeOnPick />
              </nav>
            </DialogContent>
          </Dialog>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="min-w-0 px-4 py-4 lg:px-6 lg:py-5">
        {children}
      </main>
    </div>
  );
}
