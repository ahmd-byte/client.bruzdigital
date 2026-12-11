import Link from "next/link";
import { MilestoneStrip } from "@/components/shared/milestone-rail";
import { clientStatusNames, standing, toRail } from "./rules";
import type { listOwnProjects } from "./service";

type Project = Awaited<ReturnType<typeof listOwnProjects>>[number];

export function StatusLine({ status, progress }: Pick<Project, "status" | "progress">) {
  return (
    <p className="font-medium">
      {clientStatusNames[status]}
      {progress !== null && ` · ${progress}%`}
    </p>
  );
}

/** The client's answer to "where are we?": the rail, then done, now and next in words. */
export function Standing({ status, milestones }: Pick<Project, "status" | "milestones">) {
  const rail = toRail(milestones, status);
  if (rail.length === 0) return <p className="text-muted">We’re planning the milestones.</p>;
  const { done, now, next } = standing(rail, status);
  return (
    <>
      <MilestoneStrip milestones={rail} />
      <dl className="grid gap-3 sm:grid-cols-3">
        {done && (
          <div>
            <dt className="text-ui text-muted">Done</dt>
            <dd className="break-words">{done}</dd>
          </div>
        )}
        {now && (
          <div>
            <dt className="text-ui font-medium text-turquoise-text">Now</dt>
            <dd className="font-semibold break-words">{now}</dd>
          </div>
        )}
        {next && (
          <div>
            <dt className="text-ui text-muted">Next</dt>
            <dd className="break-words">{next}</dd>
          </div>
        )}
      </dl>
    </>
  );
}

/** One project in a list, with whatever the page adds underneath. */
export function ProjectSummary({
  project,
  children,
}: {
  project: Project;
  children?: React.ReactNode;
}) {
  return (
    <li className="grid gap-3 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="min-w-0 text-lead font-semibold break-words">
          <Link
            href={`/client/projects/${project.id}`}
            className="inline-block py-2 text-brand underline underline-offset-4"
          >
            {project.name}
          </Link>
        </h2>
        <StatusLine status={project.status} progress={project.progress} />
      </div>
      {children}
    </li>
  );
}
