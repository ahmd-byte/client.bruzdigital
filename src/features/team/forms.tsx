"use client";

import { useActionState } from "react";
import { InviteLink } from "@/components/shared/invite-link";
import { Alert, Notice } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/field";
import type { FormState } from "@/lib/forms";
import { editStaff, inviteStaff } from "./actions";
import { roleNames } from "./schemas";

type Role = keyof typeof roleNames;

function RoleFields({
  state,
  role,
  jobTitle,
}: {
  state: FormState;
  role: Role;
  jobTitle?: string | null;
}) {
  const chosen = state.values?.role ?? role;
  return (
    <>
      <InputField
        label="Job title (optional)"
        name="jobTitle"
        autoComplete="off"
        defaultValue={state.values?.jobTitle ?? jobTitle ?? ""}
        error={state.fields?.jobTitle}
      />
      <SelectField
        // React resets a select to its first value after a form action unless it is remade.
        key={chosen}
        label="Role"
        name="role"
        hint="Super admins manage clients, the team and the audit log."
        defaultValue={chosen}
        error={state.fields?.role}
      >
        {Object.entries(roleNames).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
    </>
  );
}

export function InviteStaffForm() {
  const [state, action, pending] = useActionState(inviteStaff, {});
  if (state.link) return <InviteLink link={state.link} />;
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <InputField
        label="Name"
        name="fullName"
        autoComplete="off"
        defaultValue={state.values?.fullName}
        error={state.fields?.fullName}
      />
      <InputField
        label="Email"
        name="email"
        type="email"
        autoComplete="off"
        spellCheck={false}
        defaultValue={state.values?.email}
        error={state.fields?.email}
      />
      <RoleFields state={state} role="staff" />
      <Button type="submit" pendingLabel={pending ? "Inviting…" : undefined}>
        Invite
      </Button>
    </form>
  );
}

export function EditStaffForm({
  userId,
  role,
  jobTitle,
}: {
  userId: string;
  role: Role;
  jobTitle: string | null;
}) {
  const [state, action, pending] = useActionState(editStaff.bind(null, userId), {});
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <RoleFields state={state} role={role} jobTitle={jobTitle} />
      <div className="flex items-center gap-3">
        <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
          Save
        </Button>
        <Notice>{pending ? undefined : state.notice}</Notice>
      </div>
    </form>
  );
}
