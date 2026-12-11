"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyValue({ label, value }: { label: string; value: string }) {
  // Remembers what was copied, so a new code can be copied again.
  const [copied, setCopied] = useState<string>();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
    } catch {
      setCopied(undefined);
    }
  }
  return (
    <li className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="text-ui text-muted">{label}</p>
        <p className="font-medium break-all">{value}</p>
      </div>
      <Button variant="secondary" size="compact" aria-label={`Copy ${label}`} onClick={copy}>
        <span aria-live="polite">{copied === value ? "Copied" : "Copy"}</span>
      </Button>
    </li>
  );
}
