"use client";

import { createContext, use, useActionState } from "react";
import { InputField, SelectField, TextareaField } from "@/components/ui/field";
import type { FormAction, FormState } from "@/lib/forms";

/** Set by FormDialog, so a form inside it can close it after saving. */
export const CloseDialog = createContext<() => void>(() => {});

/** useActionState for a form that may be in a dialog, which closes once it has saved. */
export function useFormAction(action: FormAction) {
  const close = use(CloseDialog);
  return useActionState(async (state: FormState, form: FormData) => {
    const result = await action(state, form);
    if (result.notice) close();
    return result;
  }, {});
}

type Shared = {
  state: FormState;
  name: string;
  label: string;
  hint?: string;
  initial?: string | null;
};

const wired = ({ state, name, initial }: Shared) => ({
  name,
  defaultValue: state.values?.[name] ?? initial ?? "",
  error: state.fields?.[name],
});

type TextProps = Shared &
  Omit<React.ComponentProps<typeof InputField>, keyof Shared | "defaultValue" | "error">;

/** Fields that keep what was typed, and show their own error, after the form is sent. */
export function TextInput({ state, name, label, hint, initial, ...props }: TextProps) {
  return (
    <InputField {...props} label={label} hint={hint} {...wired({ state, name, label, initial })} />
  );
}

export function TextArea(props: Shared) {
  return <TextareaField label={props.label} hint={props.hint} {...wired(props)} />;
}

export type Option = { value: string; label: string };

export function Choice({
  options,
  blank,
  ...props
}: Shared & { options: Option[]; blank?: string }) {
  const field = wired(props);
  return (
    // React resets a select to its first option after a form is sent unless it is remade.
    <SelectField key={field.defaultValue} label={props.label} hint={props.hint} {...field}>
      {blank !== undefined && <option value="">{blank}</option>}
      {options.map(({ value, label }) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </SelectField>
  );
}
