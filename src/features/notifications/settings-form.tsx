"use client";

import { useActionState } from "react";
import { Alert, Notice } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { saveEmailSettings } from "./actions";
import { emailGroups, type EmailGroup } from "./kinds";

type Props = { groups: EmailGroup[]; muted: EmailGroup[] };

export function EmailSettingsForm({ groups, muted }: Props) {
  const [state, action, pending] = useActionState(saveEmailSettings, {});
  return (
    <form action={action} className="grid max-w-md gap-4">
      <Alert>{state.error}</Alert>
      <Notice>{state.notice}</Notice>
      <fieldset>
        <legend className="mb-2 font-medium">Email me about</legend>
        {groups.map((group) => (
          <label key={group} className="flex min-h-11 items-center gap-3">
            <input
              // Remade after saving, because React resets boxes when a form is sent.
              key={String(muted.includes(group))}
              type="checkbox"
              name="email"
              value={group}
              defaultChecked={!muted.includes(group)}
              className="size-5 accent-brand"
            />
            {emailGroups[group]}
          </label>
        ))}
      </fieldset>
      <div>
        <Button type="submit" size="compact" pendingLabel={pending ? "Saving…" : undefined}>
          Save
        </Button>
      </div>
    </form>
  );
}
