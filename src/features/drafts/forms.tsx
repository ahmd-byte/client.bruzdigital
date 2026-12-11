"use client";

import { Choice, TextArea, useFormAction } from "@/components/shared/form-fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requestDraft, saveSettings } from "./actions";
import { frequencies, frequencyNames } from "./schemas";

export function SettingsForm({ projectId, current }: { projectId: string; current: string }) {
  const [state, action, pending] = useFormAction(saveSettings.bind(null, projectId));
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <p>
        When this is on, short descriptions of the project’s activity are sent to DeepSeek, which
        keeps data in China. Code and files are never sent. Switch it on only if the client has
        agreed.
      </p>
      <Choice
        state={state}
        name="frequency"
        label="AI drafts"
        initial={current}
        options={[
          { value: "off", label: "Off" },
          ...frequencies.map((value) => ({ value, label: frequencyNames[value] })),
        ]}
      />
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        Save
      </Button>
    </form>
  );
}

export function RequestForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useFormAction(requestDraft.bind(null, projectId));
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <TextArea
        state={state}
        name="note"
        label="Anything to mention or change? (optional)"
        hint="This is sent to the AI, so leave out names, passwords and anything private."
      />
      <Button type="submit" pendingLabel={pending ? "Asking…" : undefined}>
        Ask for a draft
      </Button>
    </form>
  );
}
