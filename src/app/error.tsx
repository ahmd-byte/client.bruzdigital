"use client";

import { ErrorState } from "@/components/shared/states";

export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      {/* Only loading the page afresh asks the server again. */}
      <ErrorState as="h1" onRetry={() => window.location.reload()} />
    </main>
  );
}
