"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";

export function InviteLink({ link }: { link: string }) {
  const [copied, setCopied] = useState<"yes" | "no">();
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  }
  return (
    <div className="grid gap-3">
      <p>
        Email isn’t connected yet, so send this link yourself. It works once, for 7 days, and won’t
        be shown again.
      </p>
      <InputField
        label="Invitation link"
        value={link}
        readOnly
        onFocus={(event) => event.target.select()}
      />
      <div className="flex items-center gap-3">
        <Button onClick={copy}>Copy link</Button>
        <p role="status" className="text-ui">
          {copied === "yes" && "Copied"}
          {copied === "no" && "Couldn’t copy. Select the link and copy it yourself."}
        </p>
      </div>
    </div>
  );
}
