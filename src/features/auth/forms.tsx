"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import {
  accept,
  confirmReset,
  requestReset,
  setPassword,
  signIn,
  startMfa,
  verifyMfa,
} from "./actions";

function Alert({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-control bg-danger-tint p-3 text-danger">
      {children}
    </p>
  );
}

const link = "font-medium text-brand underline underline-offset-4";

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <InputField
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        spellCheck={false}
        defaultValue={state.values?.email}
        error={state.fields?.email}
      />
      <InputField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        error={state.fields?.password}
      />
      <Button type="submit" pendingLabel={pending ? "Signing in…" : undefined}>
        Sign in
      </Button>
      <Link href="/forgot-password" className={link}>
        Forgot your password?
      </Link>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestReset, {});
  if (state.notice) return <p role="status">{state.notice}</p>;
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <InputField
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        spellCheck={false}
        defaultValue={state.values?.email}
        error={state.fields?.email}
      />
      <Button type="submit" pendingLabel={pending ? "Sending…" : undefined}>
        Send reset link
      </Button>
    </form>
  );
}

export function ConfirmResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(confirmReset, {});
  return (
    <form action={action} className="grid gap-4">
      <Alert>{state.error}</Alert>
      <input type="hidden" name="token" value={token} />
      {state.error ? (
        <Link href="/forgot-password" className={link}>
          Ask for a new link
        </Link>
      ) : (
        <Button type="submit" pendingLabel={pending ? "Checking…" : undefined}>
          Continue
        </Button>
      )}
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(setPassword, {});
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <InputField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 12 characters. A few unrelated words work well."
        error={state.fields?.password}
      />
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        Save password
      </Button>
    </form>
  );
}

export function MfaCodeForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(verifyMfa, {});
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <input type="hidden" name="next" value={next ?? ""} />
      <InputField
        label="6-digit code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        error={state.fields?.code}
      />
      <Button type="submit" pendingLabel={pending ? "Checking…" : undefined}>
        Continue
      </Button>
    </form>
  );
}

export function MfaSetup() {
  const [state, action, pending] = useActionState(startMfa, {});
  if (!state.qr) {
    return (
      <form action={action} className="grid gap-4">
        <Alert>{state.error}</Alert>
        <Button type="submit" pendingLabel={pending ? "Loading…" : undefined}>
          Set up my app
        </Button>
      </form>
    );
  }
  return (
    <div className="grid gap-4">
      <p>Scan this with your authenticator app, then enter the code it shows.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- next/image rejects this inline SVG */}
      <img
        src={state.qr}
        alt="QR code for your authenticator app"
        width={192}
        height={192}
        className="rounded-control bg-white p-2"
      />
      <details>
        <summary className="cursor-pointer text-ui text-muted">Can’t scan it?</summary>
        <p className="mt-2 text-ui">Type this key into the app:</p>
        <code className="block break-all" data-testid="mfa-secret">
          {state.secret}
        </code>
      </details>
      <MfaCodeForm />
    </div>
  );
}

export function AcceptForm({
  token,
  email,
  fullName,
}: {
  token: string;
  email: string;
  fullName: string;
}) {
  const [state, action, pending] = useActionState(accept, {});
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <input type="hidden" name="token" value={token} />
      <InputField
        label="Email"
        type="email"
        autoComplete="username"
        value={email}
        readOnly
        className="bg-frost text-muted"
      />
      <InputField
        label="Your name"
        name="fullName"
        autoComplete="name"
        defaultValue={state.values?.fullName ?? fullName}
        error={state.fields?.fullName}
      />
      <InputField
        label="Choose a password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 12 characters. A few unrelated words work well."
        error={state.fields?.password}
      />
      <Button type="submit" pendingLabel={pending ? "Activating…" : undefined}>
        Activate account
      </Button>
    </form>
  );
}
