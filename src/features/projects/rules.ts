import type { RailMilestone } from "@/lib/milestone-rail";

export const projectStatuses = [
  "planning",
  "in_progress",
  "awaiting_client",
  "under_review",
  "on_hold",
  "completed",
  "maintenance",
] as const;
export type ProjectStatus = (typeof projectStatuses)[number];

export const projectStatusNames: Record<ProjectStatus, string> = {
  planning: "Planning",
  in_progress: "In progress",
  awaiting_client: "Awaiting client",
  under_review: "Under review",
  on_hold: "On hold",
  completed: "Completed",
  maintenance: "Maintenance",
};

/** Mirrors the database rule, which is the one that counts. */
const nextStatuses: Record<ProjectStatus, ProjectStatus[]> = {
  planning: ["in_progress", "on_hold"],
  in_progress: ["awaiting_client", "under_review", "on_hold", "completed"],
  awaiting_client: ["in_progress", "under_review", "on_hold"],
  under_review: ["in_progress", "awaiting_client", "on_hold", "completed"],
  on_hold: ["planning", "in_progress"],
  completed: ["maintenance", "in_progress"],
  maintenance: ["in_progress", "completed"],
};

export function allowedStatuses(from: ProjectStatus, superAdmin: boolean) {
  return nextStatuses[from].filter(
    (to) => superAdmin || !(from === "completed" && to === "in_progress"),
  );
}

export type MilestoneStatus = "not_started" | "in_progress" | "completed";
export const milestoneStatusNames: Record<MilestoneStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
};

/** Keeps the percentage in step with the status, as the database requires. */
export function settleProgress(status: MilestoneStatus, completion: number) {
  if (status === "completed") return { status, completion: 100 };
  if (status === "not_started") return { status, completion: 0 };
  return { status, completion: Math.min(99, completion) };
}

/**
 * What the rail shows. Anything in progress is current; if nothing is, the first unfinished
 * milestone is, once the project has begun.
 */
export function toRail(
  milestones: { id: string; name: string; status: MilestoneStatus }[],
  projectStatus: ProjectStatus,
): RailMilestone[] {
  const anyCurrent = milestones.some(({ status }) => status === "in_progress");
  const fallback =
    anyCurrent || projectStatus === "planning"
      ? undefined
      : milestones.find(({ status }) => status === "not_started")?.id;
  return milestones.map(({ id, name, status }) => ({
    id,
    name,
    status:
      status === "completed"
        ? "done"
        : status === "in_progress" || id === fallback
          ? "current"
          : "upcoming",
  }));
}
