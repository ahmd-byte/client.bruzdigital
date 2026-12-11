import { z } from "zod";
import { activityKinds } from "@/lib/github/events";

/** Accepts what people paste: an address or just owner/name. GitHub ignores capitals. */
const repositoryField = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) =>
    value
      .replace(/^(https?:\/\/)?(www\.)?github\.com\//, "")
      .replace(/\/+$/, "")
      .replace(/\.git$/, ""),
  )
  .refine(
    (value) => /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9._-]{1,100}$/.test(value),
    "Enter a repository, like company/website.",
  );

const branchesField = z
  .string()
  .max(1200, "Use fewer branches.")
  .transform((value) => [...new Set(value.split(/[\s,]+/).filter(Boolean))])
  .refine(
    (names) => names.every((name) => /^[\w./#@+-]{1,100}$/.test(name)),
    "Enter branch names, separated by commas.",
  )
  .refine((names) => names.length <= 10, "Watch 10 branches or fewer.");

export const branchesSchema = z.object({ branches: branchesField });
export const repositorySchema = branchesSchema.extend({ fullName: repositoryField });

export const kindNames: Record<(typeof activityKinds)[number], string> = {
  commit: "Commit",
  pr_opened: "Pull request opened",
  pr_merged: "Pull request merged",
  pr_closed: "Pull request closed without merging",
  issue_opened: "Issue opened",
  issue_closed: "Issue completed",
  release: "Release",
  deployed: "Deployment reported successful",
  deploy_failed: "Deployment reported failed",
};
