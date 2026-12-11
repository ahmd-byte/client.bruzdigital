import Link from "next/link";
import { formatDate } from "@/lib/dates";
import { clientStatusName } from "./rules";
import type { DeliverableSummary } from "./service";

type Props = { items: DeliverableSummary[]; approver: boolean; hideProject?: boolean };

/** Work for approval, as the client sees it. */
export function OwnDeliverableList({ items, approver, hideProject }: Props) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map(({ id, title, projects, deliverable_versions: versions }) => {
        const { status, due_date: due, approval_decisions: answer } = versions[0]!;
        return (
          <li key={id}>
            <Link href={`/client/approvals/${id}`} className="block py-4">
              <span className="block font-semibold break-words text-brand">{title}</span>
              {!hideProject && (
                <span className="block break-words text-muted">{projects.name}</span>
              )}
              <span className="block">
                {clientStatusName(status, approver)}
                {status === "submitted" && due && `, needed by ${formatDate(due)}`}
                {answer && ` on ${formatDate(answer.decided_at)}`}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
