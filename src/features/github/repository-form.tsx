"use client";

import { TextInput, useFormAction } from "@/components/shared/form-fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { connect, saveBranches } from "./actions";

type Props = { projectId: string; repository?: { id: string; branches: string[] } };

/** Connects a repository, or changes which branches of one are watched. */
export function RepositoryForm({ projectId, repository }: Props) {
  const [state, action, pending] = useFormAction(
    repository ? saveBranches.bind(null, projectId, repository.id) : connect.bind(null, projectId),
  );
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      {!repository && (
        <TextInput
          state={state}
          name="fullName"
          label="Repository"
          hint="The address, or a name like company/website."
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      )}
      <TextInput
        state={state}
        name="branches"
        label="Branches to watch (optional)"
        hint="Separate them with commas. Leave blank for the main one."
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        initial={repository?.branches.join(", ")}
      />
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        {repository ? "Save branches" : "Connect repository"}
      </Button>
    </form>
  );
}
