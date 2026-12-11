import { z } from "zod";

// Eight of these fit in one box of an update.
const line = z.string().trim().min(1).max(240);
const lines = z.array(line).max(8);

/** What the AI must return. Nothing outside this is kept. */
export const draftSchema = z.object({
  title: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(1).max(1500),
  completedWork: lines,
  workInProgress: lines,
  nextSteps: lines,
  blockers: lines,
  evidenceIds: z.array(z.string().max(10)).min(1).max(100),
  uncertainties: lines,
});
export type Draft = z.infer<typeof draftSchema>;

export const reviewSchema = z.object({ problems: z.array(line).max(8) });

export const evidenceSchema = z.object({
  id: z.string(),
  kind: z.string(),
  text: z.string(),
  date: z.string().optional(),
});
export type Evidence = z.infer<typeof evidenceSchema>;

/** Everything the AI is shown about a project. */
export type Brief = {
  projectType: string;
  industry: string | null;
  milestones: { name: string; status: string; percent: number }[];
  previousUpdates: string[];
  evidence: Evidence[];
};
