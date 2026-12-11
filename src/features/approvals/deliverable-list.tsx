import Link from "next/link";
import { formatDate } from "@/lib/dates";
import { isOverdue, versionStatusNames } from "./rules";
import type { DeliverableSummary } from "./service";

type Props = { items: DeliverableSummary[]; today: string; hideProject?: boolean };

/** Work for approval, as staff see it. */
export function DeliverableList({ items, today, hideProject }: Props) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map(({ id, title, projects, deliverable_versions: versions }) => {
        const latest = versions[0]!;
        const overdue = isOverdue(latest, today);
        return (
          <li key={id}>
            <Link href={`/admin/projects/${projects.id}/approvals/${id}`} className="block py-3">
              <span className="block font-medium break-words text-brand">{title}</span>
              {!hideProject && (
                <span className="block break-words text-muted">
                  {projects.client_organisations.name}, {projects.name}
                </span>
              )}
              <span className="block text-muted">
                {versionStatusNames[latest.status]}, version {latest.number}
                {latest.status === "submitted" && latest.due_date && (
                  <span className={overdue ? "text-danger" : undefined}>
                    , {overdue ? "answer overdue since" : "answer needed by"}{" "}
                    {formatDate(latest.due_date)}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
