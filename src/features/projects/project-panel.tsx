import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { panel } from "@/components/shared/client-look";
import { MilestoneSteps, MilestoneStrip } from "@/components/shared/milestone-rail";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { clientStatusNames, standing, toRail } from "./rules";
import type { listOwnProjects } from "./service";

type Project = Awaited<ReturnType<typeof listOwnProjects>>[number];

/** More names than this do not fit under their dots. */
const MAX_STEPS = 5;

export function StatusLine({ status, progress }: Pick<Project, "status" | "progress">) {
  return (
    <p className="font-medium text-muted">
      {clientStatusNames[status]}
      {progress !== null && ` · ${progress}%`}
    </p>
  );
}

/** The client's answer to "where are we?": the rail, with what is done, now and next. */
export function Standing({ status, milestones }: Pick<Project, "status" | "milestones">) {
  const rail = toRail(milestones, status);
  if (rail.length === 0) return <p className="text-muted">We’re planning the milestones.</p>;
  const { done, now, next } = standing(rail, status);
  const steps =
    rail.length <= MAX_STEPS &&
    status !== "on_hold" &&
    rail.some((milestone) => milestone.status === "current");
  const rows = [
    { label: "Done", words: done, tone: "text-muted" },
    { label: "Now", words: now, tone: "font-medium text-turquoise-text" },
    { label: "Next", words: next, tone: "text-muted" },
  ].filter(({ words }) => words);
  return (
    <div>
      <div className={cn(steps && "sm:hidden")}>
        <MilestoneStrip milestones={rail} />
      </div>
      {steps && <MilestoneSteps milestones={rail} />}
      {/* Beside the named steps, these words are only for screen readers. */}
      <dl className={cn("mt-5 grid gap-2", steps && "sm:sr-only")}>
        {rows.map(({ label, words, tone }) => (
          <div key={label} className="grid grid-cols-[3.5rem_1fr] items-baseline">
            <dt className={cn("text-ui", tone)}>{label}</dt>
            <dd className={cn("min-w-0 break-words", label === "Now" && "font-semibold")}>
              {words}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** What is known besides progress, in a quiet line at the foot of a panel. */
export function ProjectFacts({ due, lead }: { due: string | null; lead?: string }) {
  const facts = [due && `Expected by ${formatDate(due)}.`, lead && `Led by ${lead}.`].filter(
    Boolean,
  );
  if (facts.length === 0) return null;
  return (
    <p className="border-t border-line pt-4 text-ui break-words text-muted">{facts.join(" ")}</p>
  );
}

/** One project in a list. The whole panel opens it. */
export function ProjectPanel({ project, lead }: { project: Project; lead?: string }) {
  return (
    <li
      className={cn(
        panel,
        "group relative grid gap-6 p-5 transition-shadow duration-150 hover:shadow-card-hover sm:p-8",
      )}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-title font-bold tracking-tight break-words">
            <Link
              href={`/client/projects/${project.id}`}
              className="text-ink after:absolute after:inset-0 after:rounded-card focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-brand"
            >
              {project.name}
            </Link>
          </h2>
          <div className="mt-1">
            <StatusLine status={project.status} progress={project.progress} />
          </div>
        </div>
        <ChevronRight
          size={20}
          aria-hidden
          className="mt-1.5 shrink-0 text-control transition-transform duration-150 group-hover:translate-x-0.5"
        />
      </div>
      <Standing {...project} />
      <ProjectFacts due={project.target_date} lead={lead} />
    </li>
  );
}
