import { z } from "zod";
import { optionalDate, optionalId, optionalText, requiredText } from "@/lib/forms";

export const taskStatusNames = {
  to_do: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  in_review: "In review",
  completed: "Completed",
} as const;

export const priorityNames = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
} as const;

export const taskStatus = z.enum(
  ["to_do", "in_progress", "blocked", "in_review", "completed"],
  "Choose a status.",
);
export const taskPriority = z.enum(["low", "normal", "high", "urgent"], "Choose a priority.");

export const taskSchema = z.object({
  title: requiredText(200, "Say what needs doing."),
  milestoneId: z.uuid("Choose a milestone."),
  status: taskStatus,
  priority: taskPriority,
  assigneeId: optionalId,
  dueDate: optionalDate,
  githubUrl: z
    .string()
    .trim()
    .max(300, "Use 300 characters or fewer.")
    .refine(
      (value) => value === "" || /^https:\/\/github\.com\/\S+$/.test(value),
      "Enter a link starting with https://github.com/.",
    )
    .transform((value) => value || null),
  description: optionalText(5000),
  notes: optionalText(5000),
});
