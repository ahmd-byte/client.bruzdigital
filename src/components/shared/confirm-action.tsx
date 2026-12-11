"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import type { FormState } from "@/lib/forms";
import { InviteLink } from "./invite-link";

type Props = {
  /** Names the action; repeated on the confirm button. */
  label: string;
  accessibleLabel?: string;
  title: string;
  description: string;
  action: () => Promise<FormState>;
  danger?: boolean;
  /** The main thing to do on the page. */
  primary?: boolean;
};

/** A button that asks first. */
export function ConfirmAction({ label, accessibleLabel, primary, ...rest }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size="compact"
          variant={primary ? "primary" : "secondary"}
          aria-label={accessibleLabel}
        >
          {label}
        </Button>
      </DialogTrigger>
      {open && <Confirmation label={label} {...rest} close={() => setOpen(false)} />}
    </Dialog>
  );
}

/** Mounted only while open, so reopening starts afresh. */
function Confirmation({
  label,
  title,
  description,
  action,
  danger,
  close,
}: Omit<Props, "accessibleLabel" | "primary"> & { close: () => void }) {
  const [state, run, pending] = useActionState(async (): Promise<FormState> => {
    const result = await action();
    if (!result.error && !result.link) close();
    return result;
  }, {});
  if (state.link) {
    return (
      <DialogContent title="New invitation link">
        <InviteLink link={state.link} />
      </DialogContent>
    );
  }
  return (
    <DialogContent title={title} description={description}>
      <form action={run} className="grid gap-4">
        <Alert>{state.error}</Alert>
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose asChild>
            <Button variant="secondary">Keep as is</Button>
          </DialogClose>
          <Button
            type="submit"
            variant={danger ? "danger" : "primary"}
            pendingLabel={pending ? "Working…" : undefined}
          >
            {label}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}
