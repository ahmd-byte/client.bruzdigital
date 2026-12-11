export type RailMilestone = { id: string; name: string; status: "done" | "current" | "upcoming" };

/** The sentence a screen reader hears in place of the drawn rail. */
export function describeRail(milestones: RailMilestone[]): string {
  if (milestones.length === 0) return "Planning. Milestones have not been set yet.";
  const done = milestones.filter((m) => m.status === "done").length;
  const current = milestones.find((m) => m.status === "current");
  const next = milestones.find((m) => m.status === "upcoming");
  return [
    `${done} of ${milestones.length} milestones done.`,
    current && `Now: ${current.name}.`,
    next && `Next: ${next.name}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
