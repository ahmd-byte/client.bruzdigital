import type { RailMilestone } from "@/lib/milestone-rail";

/** Invented data for design previews only. */
export const sampleMilestones: RailMilestone[] = [
  { id: "1", name: "Requirements", status: "done" },
  { id: "2", name: "Design", status: "done" },
  { id: "3", name: "Development", status: "current" },
  { id: "4", name: "Testing", status: "upcoming" },
  { id: "5", name: "Launch", status: "upcoming" },
];
