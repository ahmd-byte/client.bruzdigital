import { ConfirmAction } from "@/components/shared/confirm-action";
import { formatDate } from "@/lib/dates";
import { cancel, resend } from "./actions";
import type { OpenInvitation } from "./service";

/** `now` is passed in so every row agrees on what has expired. */
export function OpenInvitations({
  items,
  now,
  showClient,
}: {
  items: OpenInvitation[];
  now: number;
  showClient?: boolean;
}) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((item) => {
        const expired = Date.parse(item.expires_at) < now;
        return (
          <li
            key={item.email}
            className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="font-medium">{item.full_name}</p>
              <p className="break-words text-muted">
                {item.email}
                {showClient && item.client_organisations && `, ${item.client_organisations.name}`}
              </p>
              <p className={expired ? "text-danger" : "text-muted"}>
                {expired ? "Expired" : "Invited, expires"} {formatDate(item.expires_at)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <ConfirmAction
                label="New link"
                accessibleLabel={`New link for ${item.full_name}`}
                title="Make a new link?"
                description={`The link ${item.full_name} already has will stop working.`}
                action={resend.bind(null, item.id)}
              />
              <ConfirmAction
                label="Cancel invitation"
                accessibleLabel={`Cancel invitation for ${item.full_name}`}
                title="Cancel this invitation?"
                description={`${item.full_name} won’t be able to use the link. You can invite them again.`}
                action={cancel.bind(null, item.id)}
                danger
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
