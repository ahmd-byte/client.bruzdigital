"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

const control =
  "w-full min-h-11 rounded-control border border-control bg-white px-3 py-2 text-body text-ink placeholder:text-muted disabled:bg-frost disabled:text-muted aria-invalid:border-danger";

type Common = { label: string; hint?: string; error?: string };
type Wiring = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

function Field({
  label,
  hint,
  error,
  children,
}: Common & { children: (wiring: Wiring) => React.ReactNode }) {
  const id = useId();
  const describedBy =
    [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-ui font-medium">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-ui text-muted">
          {hint}
        </p>
      )}
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {error && (
        <p id={`${id}-error`} className="text-ui text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

type Props<T extends "input" | "textarea" | "select"> = Common &
  Omit<React.ComponentProps<T>, keyof Wiring>;

export function InputField({ label, hint, error, className, ...props }: Props<"input">) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(wiring) => <input {...props} {...wiring} className={cn(control, className)} />}
    </Field>
  );
}

export function TextareaField({ label, hint, error, className, ...props }: Props<"textarea">) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(wiring) => <textarea rows={4} {...props} {...wiring} className={cn(control, className)} />}
    </Field>
  );
}

export function SelectField({ label, hint, error, className, ...props }: Props<"select">) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(wiring) => <select {...props} {...wiring} className={cn(control, className)} />}
    </Field>
  );
}
