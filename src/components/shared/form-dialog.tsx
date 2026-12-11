"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";

/** A button that opens a form. The form is created on opening, so it starts empty each time. */
export function FormDialog({
  label,
  accessibleLabel,
  title,
  primary,
  children,
}: {
  label: string;
  accessibleLabel?: string;
  title: string;
  primary?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          size="compact"
          variant={primary ? "primary" : "secondary"}
          aria-label={accessibleLabel}
        >
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent title={title}>{children}</DialogContent>
    </Dialog>
  );
}
