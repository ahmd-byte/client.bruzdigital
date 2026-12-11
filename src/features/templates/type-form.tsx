"use client";

import { TextInput, useFormAction } from "@/components/shared/form-fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { addType } from "./actions";

export function AddTypeForm() {
  const [state, action, pending] = useFormAction(addType);
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <TextInput state={state} name="name" label="Type" autoComplete="off" />
      <Button type="submit" pendingLabel={pending ? "Adding…" : undefined}>
        Add type
      </Button>
    </form>
  );
}
