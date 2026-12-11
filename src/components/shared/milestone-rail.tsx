import { Check } from "lucide-react";
import { describeRail, type RailMilestone } from "@/lib/milestone-rail";
import { cn } from "@/lib/utils";

const word = { done: "Done", current: "Now", upcoming: "Coming up" } as const;

function Marker({ status, small }: { status: RailMilestone["status"]; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full border-2",
        small ? "size-3" : "size-6",
        status === "done" && "border-brand bg-brand text-white",
        status === "current" && "border-brand bg-turquoise",
        status === "upcoming" && "border-control bg-white",
      )}
    >
      {status === "done" && !small && <Check size={14} strokeWidth={3} />}
    </span>
  );
}

/** One-line rail for overviews and table cells. */
export function MilestoneStrip({ milestones }: { milestones: RailMilestone[] }) {
  return (
    <div>
      <span className="sr-only">{describeRail(milestones)}</span>
      <div aria-hidden className="flex items-center">
        {milestones.map((m, i) => (
          <div key={m.id} className={cn("flex items-center", i > 0 && "min-w-2 flex-1")}>
            {i > 0 && (
              <span
                className={cn("h-0.5 flex-1", m.status === "upcoming" ? "bg-line" : "bg-brand")}
              />
            )}
            <Marker status={m.status} small />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Full vertical rail for a project page. */
export function MilestoneTimeline({
  milestones,
}: {
  milestones: (RailMilestone & { description?: string | null; note?: string })[];
}) {
  return (
    <ol>
      {milestones.map((m, i) => {
        const following = milestones[i + 1];
        return (
          <li
            key={m.id}
            className="flex gap-3"
            aria-current={m.status === "current" ? "step" : undefined}
          >
            <div className="flex flex-col items-center">
              <Marker status={m.status} />
              {following && (
                <span
                  aria-hidden
                  className={cn(
                    "w-0.5 flex-1",
                    following.status === "upcoming" ? "bg-line" : "bg-brand",
                  )}
                />
              )}
            </div>
            <div className={cn("min-w-0", following && "pb-6")}>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span
                  className={cn(
                    "break-words",
                    m.status === "current" && "font-semibold",
                    m.status === "upcoming" && "text-muted",
                  )}
                >
                  {m.name}
                </span>
                <span
                  className={cn(
                    "text-ui",
                    m.status === "current" ? "font-medium text-turquoise-text" : "text-muted",
                  )}
                >
                  {word[m.status]}
                </span>
              </div>
              {m.description && (
                <p className="max-w-prose break-words whitespace-pre-line">{m.description}</p>
              )}
              {m.note && <p className="text-ui text-muted">{m.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function ProgressLine({ label, percent }: { label: string; percent: number }) {
  const value = Math.min(100, Math.max(0, percent));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 overflow-hidden rounded-full bg-line"
    >
      <div className="h-full bg-brand" style={{ width: `${value}%` }} />
    </div>
  );
}
