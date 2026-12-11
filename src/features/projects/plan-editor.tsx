"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { TextInput } from "@/components/shared/form-fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import type { FormAction } from "@/lib/forms";

export type PlanRow = {
  id: string | null;
  name: string;
  description: string;
  weight: string;
  startDate: string;
  targetDate: string;
  clientVisible: boolean;
};

const blank: PlanRow = {
  id: null,
  name: "",
  description: "",
  weight: "0",
  startDate: "",
  targetDate: "",
  clientVisible: true,
};

/** Edits a whole list of milestones: a project's, or a template's if it has a name. */
export function PlanEditor({
  action: save,
  initial,
  templateName,
}: {
  action: FormAction;
  initial: PlanRow[];
  templateName?: string;
}) {
  const isTemplate = templateName !== undefined;
  const [state, action, pending] = useActionState(save, {});
  const nextKey = useRef(initial.length);
  const [rows, setRows] = useState(() => initial.map((row, key) => ({ ...row, key })));
  const total = rows.reduce((sum, { weight }) => sum + (Number(weight) || 0), 0);

  const change = (key: number, values: Partial<PlanRow>) =>
    setRows((all) => all.map((row) => (row.key === key ? { ...row, ...values } : row)));
  const move = (index: number, by: number) =>
    setRows((all) => {
      const copy = [...all];
      const [row] = copy.splice(index, 1);
      if (row) copy.splice(index + by, 0, row);
      return copy;
    });
  const add = () => {
    const key = nextKey.current++;
    setRows((all) => [...all, { ...blank, key }]);
  };

  const plan = rows.map(
    ({ id, name, description, weight, startDate, targetDate, clientVisible }) =>
      isTemplate
        ? { name, weight: Number(weight) }
        : { id, name, description, weight: Number(weight), startDate, targetDate, clientVisible },
  );

  return (
    <form action={action} noValidate className="grid gap-4">
      {isTemplate && (
        <TextInput
          state={state}
          name="name"
          label="Template name"
          autoComplete="off"
          initial={templateName}
        />
      )}
      <input type="hidden" name="plan" value={JSON.stringify(plan)} />
      <ol className="divide-y divide-line border-y border-line">
        {rows.map((row, index) => {
          const called = row.name || `milestone ${index + 1}`;
          return (
            <li key={row.key} className="grid gap-3 py-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
                <InputField
                  label={`Milestone ${index + 1}`}
                  value={row.name}
                  autoComplete="off"
                  onChange={(event) => change(row.key, { name: event.target.value })}
                />
                <InputField
                  label="Weight, %"
                  aria-label={`Weight, % for ${called}`}
                  type="number"
                  min={0}
                  max={100}
                  inputMode="numeric"
                  value={row.weight}
                  onChange={(event) => change(row.key, { weight: event.target.value })}
                />
              </div>
              {!isTemplate && (
                <>
                  <InputField
                    label="Description (optional)"
                    value={row.description}
                    autoComplete="off"
                    onChange={(event) => change(row.key, { description: event.target.value })}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <InputField
                      label="Start date (optional)"
                      type="date"
                      value={row.startDate}
                      onChange={(event) => change(row.key, { startDate: event.target.value })}
                    />
                    <InputField
                      label="Target date (optional)"
                      type="date"
                      value={row.targetDate}
                      onChange={(event) => change(row.key, { targetDate: event.target.value })}
                    />
                  </div>
                </>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {isTemplate ? (
                  <span />
                ) : (
                  <label className="flex min-h-11 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={row.clientVisible}
                      onChange={(event) => change(row.key, { clientVisible: event.target.checked })}
                      className="size-5 accent-brand"
                    />
                    Client can see this
                  </label>
                )}
                <div className="flex gap-1">
                  <Button
                    size="compact"
                    variant="quiet"
                    aria-label={`Move ${called} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp size={16} aria-hidden />
                  </Button>
                  <Button
                    size="compact"
                    variant="quiet"
                    aria-label={`Move ${called} down`}
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown size={16} aria-hidden />
                  </Button>
                  <Button
                    size="compact"
                    variant="quiet"
                    aria-label={`Remove ${called}`}
                    onClick={() => setRows((all) => all.filter(({ key }) => key !== row.key))}
                  >
                    <Trash2 size={16} aria-hidden />
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" size="compact" onClick={add} disabled={rows.length >= 30}>
          Add milestone
        </Button>
        <p role="status" className={total > 100 ? "text-danger" : undefined}>
          <span className="font-medium">Total weight {total}%.</span>{" "}
          {total !== 100 &&
            (isTemplate ? "It must be 100%." : "It must be 100% before work starts.")}
        </p>
      </div>
      <Alert>{state.error}</Alert>
      <Button
        type="submit"
        className="justify-self-start"
        pendingLabel={pending ? "Saving…" : undefined}
      >
        {isTemplate ? "Save template" : "Save milestones"}
      </Button>
    </form>
  );
}
