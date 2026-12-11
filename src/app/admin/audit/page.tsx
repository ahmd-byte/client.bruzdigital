import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { EmptyState } from "@/components/shared/states";
import { buttonStyles } from "@/components/ui/button";
import { listAudit } from "@/features/audit/service";
import { requireSuperAdmin } from "@/features/auth/session";
import { formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireSuperAdmin();
  const before = z.coerce
    .number()
    .int()
    .positive()
    .safeParse((await searchParams).before).data;
  const { entries, next } = await listAudit(before);

  return (
    <div className="max-w-3xl">
      <h1 className="text-lead font-semibold">Audit log</h1>
      <p className="mb-4 text-muted">Who changed access, newest first. Entries can’t be edited.</p>
      {entries.length === 0 ? (
        <EmptyState
          title="Nothing recorded yet"
          description="Invitations, role changes and suspensions will appear here."
        />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {entries.map(({ id, at, actor, what }) => (
            <li
              key={id}
              className="flex flex-col py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
            >
              <p className="min-w-0 break-words">
                <span className="font-medium">{what}</span>{" "}
                {actor && <span className="text-muted">by {actor}</span>}
              </p>
              <time dateTime={at} className="shrink-0 text-muted">
                {formatDateTime(at)}
              </time>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex gap-2">
        {before && (
          <Link
            href="/admin/audit"
            className={buttonStyles({ variant: "secondary", size: "compact" })}
          >
            Newest
          </Link>
        )}
        {next && (
          <Link
            href={`/admin/audit?before=${next}`}
            className={buttonStyles({ variant: "secondary", size: "compact" })}
          >
            Older
          </Link>
        )}
      </div>
    </div>
  );
}
