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
import { InputField } from "@/components/ui/field";
import { MAX_FILE_BYTES } from "@/lib/files";
import type { FormState } from "@/lib/forms";
import {
  addFile,
  approve,
  createDeliverable,
  requestChanges,
  saveVersion,
  startVersion,
} from "./actions";
import type { Deliverable, Version } from "./service";

type VersionValues = Pick<Version, "description" | "instructions" | "preview_url" | "due_date">;

function VersionFields({ state, version }: { state: FormState; version?: VersionValues }) {
  return (
    <>
      <TextArea
        state={state}
        name="description"
        label="What the client is looking at"
        hint="Use plain words, without technical terms."
        initial={version?.description}
      />
      <TextArea
        state={state}
        name="instructions"
        label="What to check (optional)"
        hint="For example: the colours, and the wording of the first page."
        initial={version?.instructions}
      />
      <TextInput
        state={state}
        name="previewUrl"
        label="Preview link (optional)"
        hint="A secure address the client can open."
        type="url"
        autoComplete="off"
        initial={version?.preview_url}
      />
      <TextInput
        state={state}
        name="dueDate"
        label="Answer needed by (optional)"
        type="date"
        initial={version?.due_date}
      />
    </>
  );
}

type DeliverableProps = {
  projectId: string;
  milestones: Option[];
  /** The first version, while it can still be changed. */
  editing?: { deliverable: Deliverable; version: Version };
};

/** Prepares work for approval, or changes its first version before it is sent. */
export function DeliverableForm({ projectId, milestones, editing }: DeliverableProps) {
  // Made once per opening of the form, so sending it twice is recognised.
  const [id] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useFormAction(
    editing
      ? saveVersion.bind(null, projectId, editing.version.id, true)
      : createDeliverable.bind(null, projectId),
  );
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      {!editing && <input type="hidden" name="id" value={id} />}
      <TextInput
        state={state}
        name="title"
        label="Name"
        hint="For example: Homepage design."
        autoComplete="off"
        initial={editing?.deliverable.title}
      />
      <VersionFields state={state} version={editing?.version} />
      <Choice
        state={state}
        name="milestoneId"
        label="Milestone (optional)"
        options={milestones}
        blank="None"
        initial={editing?.deliverable.milestone_id}
      />
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        {editing ? "Save changes" : "Save and continue"}
      </Button>
    </form>
  );
}

type VersionProps = {
  projectId: string;
  deliverableId: string;
  /** A later version being changed, or the last one, to start the next from. */
  version: Version;
  isNew?: boolean;
};

export function VersionForm({ projectId, deliverableId, version, isNew }: VersionProps) {
  const [state, action, pending] = useFormAction(
    isNew
      ? startVersion.bind(null, projectId, deliverableId)
      : saveVersion.bind(null, projectId, version.id, false),
  );
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      {/* The old date has usually passed. */}
      <VersionFields state={state} version={isNew ? { ...version, due_date: null } : version} />
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        {isNew ? "Save and continue" : "Save changes"}
      </Button>
    </form>
  );
}

export function FileForm({ projectId, versionId }: { projectId: string; versionId: string }) {
  const [state, action, pending] = useFormAction(async (previous, form) => {
    const file = form.get("file");
    // Checked here first, because the server refuses anything much larger outright.
    if (file instanceof File && file.size > MAX_FILE_BYTES) {
      return { fields: { file: "Choose a file smaller than 4 MB." } };
    }
    return addFile(projectId, versionId, previous, form);
  });
  return (
    <form action={action} noValidate className="grid gap-4">
      <InputField
        label="File"
        hint="A PNG, JPEG, WebP or PDF, up to 4 MB."
        type="file"
        name="file"
        accept="image/png,image/jpeg,image/webp,application/pdf"
        error={state.fields?.file}
      />
      <Button type="submit" pendingLabel={pending ? "Adding…" : undefined}>
        Add file
      </Button>
    </form>
  );
}

/** The client's answer. */
export function DecisionForm({ versionId, changes }: { versionId: string; changes?: boolean }) {
  const [state, action, pending] = useFormAction(
    (changes ? requestChanges : approve).bind(null, versionId),
  );
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      {!changes && (
        <p>
          You’re telling us you’re happy with this version. You’re not agreeing to a payment or to
          anything else. This can’t be undone.
        </p>
      )}
      <TextArea
        state={state}
        name="feedback"
        label={changes ? "What would you like changed?" : "Anything to add? (optional)"}
        hint={changes ? "Be as specific as you can, so we get it right." : undefined}
      />
      <Button type="submit" pendingLabel={pending ? "Sending…" : undefined}>
        {changes ? "Send to Bruz Digital" : "Approve"}
      </Button>
    </form>
  );
}
