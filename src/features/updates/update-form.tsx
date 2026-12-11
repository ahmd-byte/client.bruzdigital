"use client";

import { useState } from "react";
import {
  Choice,
  type Option,
  TextArea,
  TextInput,
  useFormAction,
} from "@/components/shared/form-fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { correctUpdate, publishUpdate } from "./actions";
import type { Update } from "./service";

type Props = { projectId: string; milestones: Option[]; update?: Update };

export function UpdateForm({ projectId, milestones, update }: Props) {
  // Made once per opening of the form, so a second press of Publish is recognised.
  const [id] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useFormAction(
    update ? correctUpdate.bind(null, projectId, update.id) : publishUpdate.bind(null, projectId),
  );
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      {!update && <input type="hidden" name="id" value={id} />}
      <TextInput
        state={state}
        name="title"
        label="Title"
        autoComplete="off"
        initial={update?.title}
      />
      <TextArea
        state={state}
        name="summary"
        label="What the client should know"
        hint="Use plain words, without technical terms."
        initial={update?.summary}
      />
      <Choice
        state={state}
        name="milestoneId"
        label="Milestone (optional)"
        options={milestones}
        blank="None"
        initial={update?.milestone_id}
      />
      <TextArea state={state} name="done" label="Done (optional)" initial={update?.done} />
      <TextArea state={state} name="doing" label="In progress (optional)" initial={update?.doing} />
      <TextArea
        state={state}
        name="planned"
        label="Coming next (optional)"
        initial={update?.planned}
      />
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        {update ? "Save correction" : "Publish to client"}
      </Button>
    </form>
  );
}
