import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { panel, panelSides } from "@/components/shared/client-look";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { clientStatusName } from "./rules";
import type { DeliverableSummary } from "./service";

type Props = { items: DeliverableSummary[]; approver: boolean; hideProject?: boolean };

/** Work for approval, as the client sees it. */
export function OwnDeliverableList({ items, approver, hideProject }: Props) {
  return (
    <ul className={cn(panel, "divide-y divide-line overflow-hidden")}>
      {items.map(({ id, title, projects, deliverable_versions: versions }) => {
        const { status, due_date: due, approval_decisions: answer } = versions[0]!;
        const waiting = status === "submitted" && approver;
        return (
          <li key={id}>
            <Link
              href={`/client/approvals/${id}`}
              className={cn(
                panelSides,
                "flex items-center gap-3 py-5 -outline-offset-2 transition-colors duration-150 hover:bg-frost",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{title}</span>
                {!hideProject && (
                  <span className="block break-words text-muted">{projects.name}</span>
                )}
                <span
                  className={cn(
                    "block text-ui",
                    waiting ? "font-semibold text-orange-text" : "text-muted",
                  )}
                >
                  {clientStatusName(status, approver)}
                  {status === "submitted" && due && `, needed by ${formatDate(due)}`}
                  {answer && ` on ${formatDate(answer.decided_at)}`}
                </span>
              </span>
              <ChevronRight size={20} aria-hidden className="shrink-0 text-control" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
