"use client";

import { useState } from "react";
import {
  Choice,
  type Option,
  TextArea,
  TextInput,
  useFormAction,
} from "@/components/shared/form-fields";
import { Alert, Notice } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { publishDraft } from "@/features/drafts/actions";
import { correctUpdate, publishUpdate } from "./actions";
import type { Update } from "./service";

type Words = Pick<Update, "title" | "summary" | "done" | "doing" | "planned">;
type Props = {
  projectId: string;
  milestones: Option[];
  /** An update being corrected. */
  update?: Update;
  /** An AI draft being published. */
  draft?: Words & { id: string; milestone_id: string | null };
};

export function UpdateForm({ projectId, milestones, update, draft }: Props) {
  // Made once per opening of the form, so a second press of Publish is recognised.
  const [id] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useFormAction(
    update
      ? correctUpdate.bind(null, projectId, update.id)
      : draft
        ? publishDraft.bind(null, projectId, draft.id)
        : publishUpdate.bind(null, projectId),
  );
  const words: Words | undefined = update ?? draft;
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      {!words && <input type="hidden" name="id" value={id} />}
      <TextInput
        state={state}
        name="title"
        label="Title"
        autoComplete="off"
        initial={words?.title}
      />
      <TextArea
        state={state}
        name="summary"
        label="What the client should know"
        hint="Use plain words, without technical terms."
        initial={words?.summary}
      />
      <Choice
        state={state}
        name="milestoneId"
        label="Milestone (optional)"
        options={milestones}
        blank="None"
        initial={(update ?? draft)?.milestone_id}
      />
      <TextArea state={state} name="done" label="Done (optional)" initial={words?.done} />
      <TextArea state={state} name="doing" label="In progress (optional)" initial={words?.doing} />
      <TextArea
        state={state}
        name="planned"
        label="Coming next (optional)"
        initial={words?.planned}
      />
      <Notice>{state.notice}</Notice>
      {/* First, so that pressing Enter in a box saves and never publishes. */}
      {draft && (
        <Button type="submit" name="intent" value="save" variant="secondary" disabled={pending}>
          Save edits
        </Button>
      )}
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        {update ? "Save correction" : "Publish to client"}
      </Button>
    </form>
  );
}
