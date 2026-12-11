import Link from "next/link";
import { z } from "zod";
import { EmptyPanel, quietLink } from "@/components/shared/client-look";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { markAllRead } from "./actions";
import { NotificationList } from "./notification-list";
import { countUnread, listNotifications } from "./service";

const beforeSchema = z.iso.datetime({ offset: true }).optional().catch(undefined);

type Props = { path: string; before: unknown; empty: string; dense?: boolean };

/** The list, the same for staff and clients. The page around it checks who is signed in. */
export async function Notifications({ path, before: given, empty, dense }: Props) {
  const before = beforeSchema.parse(given);
  const [{ items, next }, unread] = await Promise.all([listNotifications(before), countUnread()]);
  const Empty = dense ? EmptyState : EmptyPanel;
  return (
    <>
      {unread > 0 && (
        <form action={markAllRead} className="mb-4">
          <Button type="submit" variant="secondary" size={dense ? "compact" : "default"}>
            Mark all as read
          </Button>
        </form>
      )}
      {items.length === 0 ? (
        <Empty title={before ? "Nothing older" : "Nothing yet"} description={empty} />
      ) : (
        <NotificationList items={items} soft={!dense} />
      )}
      {next && (
        <Link
          href={`${path}?${new URLSearchParams({ before: next })}`}
          className={
            dense
              ? "inline-block py-2 text-brand underline underline-offset-4"
              : `mt-2 ${quietLink}`
          }
        >
          Older notifications
        </Link>
      )}
    </>
  );
}
