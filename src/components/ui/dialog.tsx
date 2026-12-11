"use client";

import { Dialog as Primitive } from "radix-ui";
import { X } from "lucide-react";

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

export function DialogContent({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 bg-ink/40" />
      <Primitive.Content
        {...(description ? {} : { "aria-describedby": undefined })}
        className="fixed top-1/2 left-1/2 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto overscroll-contain rounded-panel bg-white p-6 shadow-overlay"
      >
        <div className="pr-10">
          <Primitive.Title className="text-lead font-semibold">{title}</Primitive.Title>
          {description && (
            <Primitive.Description className="mt-1 text-muted">{description}</Primitive.Description>
          )}
        </div>
        {children}
        <Primitive.Close
          aria-label="Close"
          className="absolute top-3 right-3 grid size-11 place-items-center rounded-control text-muted hover:bg-frost"
        >
          <X size={20} aria-hidden />
        </Primitive.Close>
      </Primitive.Content>
    </Primitive.Portal>
  );
}
