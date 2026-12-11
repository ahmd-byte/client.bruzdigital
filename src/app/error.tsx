"use client";

import { ErrorState } from "@/components/shared/states";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <ErrorState as="h1" onRetry={reset} />
    </main>
  );
}
