import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type HeadingLevel = "h1" | "h2" | "h3";

export function EmptyState({
  title,
  description,
  action,
  as: Heading = "h2",
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  as?: HeadingLevel;
}) {
  return (
    <div className="flex flex-col items-start gap-2 py-8">
      <Heading className="text-lead font-semibold">{title}</Heading>
      <p className="max-w-prose text-muted">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ onRetry, as }: { onRetry?: () => void; as?: HeadingLevel }) {
  return (
    <div role="alert">
      <EmptyState
        as={as}
        title="Something went wrong"
        description="Try again. If it keeps happening, tell your project lead."
        action={onRetry && <Button onClick={onRetry}>Try again</Button>}
      />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("h-4 animate-pulse rounded-control bg-line", className)} />;
}
