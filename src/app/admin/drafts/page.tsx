import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/shared/states";
import { requireStaff } from "@/features/auth/session";
import { listPendingDrafts } from "@/features/drafts/service";
import { formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "AI drafts" };

export default async function DraftsPage() {
  await requireStaff();
  const drafts = await listPendingDrafts();
  return (
    <div className="max-w-3xl">
      <h1 className="text-lead font-semibold">AI drafts</h1>
      <p className="mb-6 text-muted">
        Updates written by AI. Clients see nothing until a project lead publishes it.
      </p>
      {drafts.length === 0 ? (
        <EmptyState
          title="Nothing to review"
          description="Ask for a draft from a project’s Updates tab, and it will appear here."
        />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {drafts.map(({ id, title, model, created_at, projects }) => (
            <li key={id}>
              <Link href={`/admin/projects/${projects.id}/updates/draft`} className="block py-3">
                <span className="block font-medium break-words text-brand">{title}</span>
                <span className="block break-words text-muted">
                  {projects.client_organisations.name}, {projects.name}
                </span>
                <span className="block text-muted">
                  Written by {model} on {formatDateTime(created_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
