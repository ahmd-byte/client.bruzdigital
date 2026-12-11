"use client";

import Link from "next/link";
import { useActionState } from "react";
import { InviteLink } from "@/components/shared/invite-link";
import { Alert, Notice } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { InputField, TextareaField } from "@/components/ui/field";
import type { FormAction, FormState } from "@/lib/forms";
import { createNewClient, invitePerson, saveDetails, saveNotes, saveOwnProfile } from "./actions";
import type { Profile } from "./schemas";

type TextProps = Omit<React.ComponentProps<typeof InputField>, "name"> & {
  name: string;
  state: FormState;
  initial?: string | null;
};

const wired = (state: FormState, name: string, initial?: string | null) => ({
  name,
  defaultValue: state.values?.[name] ?? initial ?? "",
  error: state.fields?.[name],
});

function Text({ state, name, initial, ...props }: TextProps) {
  return <InputField {...props} {...wired(state, name, initial)} />;
}

function Multiline({
  state,
  name,
  initial,
  label,
  hint,
}: Pick<TextProps, "state" | "name" | "initial" | "label" | "hint">) {
  return <TextareaField label={label} hint={hint} {...wired(state, name, initial)} />;
}

export function NewClientForm() {
  const [state, action, pending] = useActionState(createNewClient, {});
  if (state.link) {
    return (
      <div className="grid gap-4">
        <h2 className="font-semibold">{state.values?.name} has been added</h2>
        <InviteLink link={state.link} />
        <Link
          href={`/admin/clients/${state.values?.id}`}
          className={buttonStyles({ variant: "secondary", className: "justify-self-start" })}
        >
          Open client
        </Link>
      </div>
    );
  }
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <Text state={state} name="name" label="Business name" autoComplete="off" />
      <Text state={state} name="industry" label="Industry (optional)" autoComplete="off" />
      <Text state={state} name="fullName" label="Main contact’s name" autoComplete="off" />
      <Text
        state={state}
        name="email"
        label="Main contact’s email"
        hint="They’ll be invited and can approve work."
        type="email"
        autoComplete="off"
        spellCheck={false}
      />
      <Text
        state={state}
        name="phone"
        label="Main contact’s phone (optional)"
        hint="Only your team sees this."
        type="tel"
        autoComplete="off"
      />
      <Multiline
        state={state}
        name="notes"
        label="Internal notes (optional)"
        hint="Only your team sees this."
      />
      <Button
        type="submit"
        className="justify-self-start"
        pendingLabel={pending ? "Adding…" : undefined}
      >
        Add client
      </Button>
    </form>
  );
}

function ProfileFields({ state, profile }: { state: FormState; profile: Profile }) {
  return (
    <>
      <Text state={state} name="name" label="Business name" initial={profile.name} />
      <Text state={state} name="industry" label="Industry (optional)" initial={profile.industry} />
      <Multiline
        state={state}
        name="description"
        label="What the business does (optional)"
        initial={profile.description}
      />
      <Text
        state={state}
        name="website"
        label="Website (optional)"
        inputMode="url"
        spellCheck={false}
        initial={profile.website}
      />
      <Multiline
        state={state}
        name="objectives"
        label="Goals for working with Bruz Digital (optional)"
        initial={profile.objectives}
      />
    </>
  );
}

function ProfileForm({
  action: save,
  profile,
  children,
}: {
  action: FormAction;
  profile: Profile;
  children?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState(save, {});
  return (
    <form action={action} noValidate className="grid max-w-xl gap-4">
      <Alert>{state.error}</Alert>
      <ProfileFields state={state} profile={profile} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
          Save
        </Button>
        {children}
        <Notice>{pending ? undefined : state.notice}</Notice>
      </div>
    </form>
  );
}

export function ClientDetailsForm({ id, profile }: { id: string; profile: Profile }) {
  return <ProfileForm action={saveDetails.bind(null, id)} profile={profile} />;
}

export function OwnProfileForm({ profile, welcome }: { profile: Profile; welcome: boolean }) {
  return (
    <ProfileForm action={saveOwnProfile.bind(null, welcome)} profile={profile}>
      {welcome && (
        <Link href="/client" className={buttonStyles({ variant: "quiet" })}>
          Skip for now
        </Link>
      )}
    </ProfileForm>
  );
}

export function NotesForm({
  id,
  notes,
}: {
  id: string;
  notes: {
    contact_name: string | null;
    contact_phone: string | null;
    notes: string | null;
  } | null;
}) {
  const [state, action, pending] = useActionState(saveNotes.bind(null, id), {});
  return (
    <form action={action} noValidate className="grid max-w-xl gap-4">
      <Alert>{state.error}</Alert>
      <Text
        state={state}
        name="contactName"
        label="Main contact’s name"
        autoComplete="off"
        initial={notes?.contact_name}
      />
      <Text
        state={state}
        name="phone"
        label="Phone"
        type="tel"
        autoComplete="off"
        initial={notes?.contact_phone}
      />
      <Multiline state={state} name="notes" label="Notes" initial={notes?.notes} />
      <div className="flex items-center gap-3">
        <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
          Save notes
        </Button>
        <Notice>{pending ? undefined : state.notice}</Notice>
      </div>
    </form>
  );
}

export function InvitePersonForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(invitePerson.bind(null, id), {});
  if (state.link) return <InviteLink link={state.link} />;
  const checked = state.values?.canApprove === "on";
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <Text state={state} name="fullName" label="Name" autoComplete="off" />
      <Text
        state={state}
        name="email"
        label="Email"
        type="email"
        autoComplete="off"
        spellCheck={false}
      />
      <label className="flex min-h-11 items-center gap-3">
        <input
          key={String(checked)}
          type="checkbox"
          name="canApprove"
          defaultChecked={checked}
          className="size-5 accent-brand"
        />
        Can approve work
      </label>
      <Button type="submit" pendingLabel={pending ? "Inviting…" : undefined}>
        Invite
      </Button>
    </form>
  );
}
