import { panel } from "@/components/shared/client-look";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { openNotification } from "./actions";
import { sentence } from "./kinds";
import type { Notification } from "./service";

/** Each is a button, not a link, because opening one also marks it read. */
export function NotificationList({ items, soft }: { items: Notification[]; soft?: boolean }) {
  return (
    <ul
      className={cn(
        "divide-y divide-line",
        soft ? [panel, "overflow-hidden"] : "border-y border-line",
      )}
    >
      {items.map((item) => {
        const unread = item.read_at === null;
        return (
          <li key={item.id}>
            <form action={openNotification.bind(null, item.id)}>
              <button
                type="submit"
                className={cn(
                  "flex w-full items-start gap-3 text-left -outline-offset-2 transition-colors duration-150",
                  soft ? "px-5 py-4 hover:bg-frost sm:px-8" : "py-3 hover:bg-brand-tint/60",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-[0.5em] size-2 shrink-0 rounded-full",
                    unread ? "bg-brand" : "bg-transparent",
                  )}
                />
                <span className="min-w-0">
                  <span className={cn("block break-words", unread && "font-semibold")}>
                    {unread && <span className="sr-only">Unread: </span>}
                    {sentence(item)}
                  </span>
                  <span className="block text-ui break-words text-muted">
                    {item.projects && `${item.projects.name}, `}
                    {formatDateTime(item.created_at)}
                  </span>
                </span>
              </button>
            </form>
          </li>
        );
      })}
    </ul>
  );
}
