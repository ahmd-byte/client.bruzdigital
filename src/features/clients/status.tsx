import { ConfirmAction } from "@/components/shared/confirm-action";
import { setStatus } from "./actions";
import type { ClientStatus } from "./schemas";

export const statusNames: Record<ClientStatus, string> = {
  invited: "Invited",
  active: "Active",
  suspended: "Suspended",
  archived: "Archived",
};

/** Offers only the changes the database allows. */
export function StatusActions({
  id,
  name,
  status,
}: {
  id: string;
  name: string;
  status: ClientStatus;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {status === "active" && (
        <ConfirmAction
          label="Suspend"
          title={`Suspend ${name}?`}
          description="Everyone at this client loses access straight away. You can restore it at any time."
          action={setStatus.bind(null, id, "suspended")}
          danger
        />
      )}
      {(status === "suspended" || status === "archived") && (
        <ConfirmAction
          label="Restore access"
          title={`Restore access for ${name}?`}
          description="Everyone at this client can use the portal again, except people suspended one by one."
          action={setStatus.bind(null, id, "active")}
        />
      )}
      {status !== "archived" && (
        <ConfirmAction
          label="Archive"
          title={`Archive ${name}?`}
          description="They lose access, their open invitations are cancelled, and they leave the client list. Nothing is deleted."
          action={setStatus.bind(null, id, "archived")}
          danger
        />
      )}
    </div>
  );
}
