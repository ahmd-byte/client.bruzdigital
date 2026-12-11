"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { CloseDialog } from "./form-fields";

/** A button that opens a form. The form is created on opening, so it starts empty each time. */
export function FormDialog({
  label,
  accessibleLabel,
  title,
  primary,
  large,
  children,
}: {
  label: string;
  accessibleLabel?: string;
  title: string;
  primary?: boolean;
  /** Full-size, for client pages. */
  large?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size={large ? "default" : "compact"}
          variant={primary ? "primary" : "secondary"}
          aria-label={accessibleLabel}
        >
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent title={title}>
        <CloseDialog value={() => setOpen(false)}>{children}</CloseDialog>
      </DialogContent>
    </Dialog>
  );
}
