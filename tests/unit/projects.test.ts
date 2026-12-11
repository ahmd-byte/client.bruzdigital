import { describe, expect, it } from "vitest";
import { describe as sentence } from "@/features/audit/describe";
import { allowedStatuses, settleProgress, toRail } from "@/features/projects/rules";
import { planSchema, readPlan, templatePlanSchema } from "@/features/projects/schemas";
import { taskSchema } from "@/features/tasks/schemas";

describe("status changes", () => {
  it("lets only a super admin reopen a completed project", () => {
    expect(allowedStatuses("completed", false)).toEqual(["maintenance"]);
    expect(allowedStatuses("completed", true)).toContain("in_progress");
  });
});

describe("milestone progress", () => {
  it.each([
    ["completed", 40, 100],
    ["not_started", 40, 0],
    ["in_progress", 40, 40],
    ["in_progress", 100, 99],
    ["in_progress", 0, 0],
  ] as const)("%s at %i is stored as %i", (status, given, stored) => {
    expect(settleProgress(status, given)).toEqual({ status, completion: stored });
  });
});

describe("rail", () => {
  const m = (id: string, status: "not_started" | "in_progress" | "completed") => ({
    id,
    name: id,
    status,
  });
  const shown = (...args: Parameters<typeof toRail>) => toRail(...args).map((r) => r.status);

  it("marks nothing as current while planning", () => {
    expect(shown([m("a", "not_started")], "planning")).toEqual(["upcoming"]);
  });
  it("points at the next milestone when none is in progress", () => {
    expect(
      shown([m("a", "completed"), m("b", "not_started"), m("c", "not_started")], "in_progress"),
    ).toEqual(["done", "current", "upcoming"]);
  });
  it("shows everything in progress as current", () => {
    expect(
      shown([m("a", "not_started"), m("b", "in_progress"), m("c", "in_progress")], "in_progress"),
    ).toEqual(["upcoming", "current", "current"]);
  });
});

describe("plans", () => {
  const row = {
    id: null,
    name: "Design",
    description: "",
    weight: 100,
    startDate: "",
    targetDate: "",
    clientVisible: true,
  };
  const read = (rows: unknown) => readPlan(planSchema, JSON.stringify(rows));

  it("turns blanks into nothing", () => {
    expect(read([row]).plan?.[0]).toMatchObject({ description: null, startDate: null });
  });
  it.each([
    ["no name", { name: " " }],
    ["a negative weight", { weight: -1 }],
    ["too much weight", { weight: 101 }],
    ["half a percent", { weight: 0.5 }],
    ["a weight that is not a number", { weight: null }],
    ["a bad date", { startDate: "tomorrow" }],
    ["dates the wrong way round", { startDate: "2027-02-01", targetDate: "2027-01-01" }],
    ["a bad ID", { id: "1" }],
  ])("refuses %s", (_, change) => {
    expect(read([{ ...row, ...change }]).error).toEqual(expect.any(String));
  });
  it.each(["", "{", "null", '"x"'])("survives nonsense: %s", (text) => {
    expect(readPlan(planSchema, text).error).toEqual(expect.any(String));
  });
  it("needs a template to have a milestone", () => {
    expect(readPlan(templatePlanSchema, "[]").error).toBe("Add at least one milestone.");
  });
});

describe("tasks", () => {
  const task = {
    title: "T",
    milestoneId: "7f0c1b0e-7c0a-4c55-9d0c-0a3b5c2d1e4f",
    status: "to_do",
    priority: "normal",
    assigneeId: "",
    dueDate: "",
    githubUrl: "",
    description: "",
    notes: "",
  };
  it.each(["javascript:alert(1)", "https://github.com.evil.test/x", "http://github.com/a"])(
    "refuses the link %s",
    (githubUrl) => {
      expect(taskSchema.safeParse({ ...task, githubUrl }).success).toBe(false);
    },
  );
  it("accepts a GitHub link or none", () => {
    expect(taskSchema.parse(task).githubUrl).toBeNull();
    const githubUrl = "https://github.com/a/b/issues/1";
    expect(taskSchema.parse({ ...task, githubUrl }).githubUrl).toBe(githubUrl);
  });
});

describe("audit sentences", () => {
  it.each([
    ["projects.insert", { status: { to: "planning" } }, "Created project Ana"],
    [
      "projects.update",
      { status: { from: "planning", to: "in_progress" } },
      "Changed Ana to in progress",
    ],
    ["projects.update", { archived_at: { from: null, to: "now" } }, "Archived project Ana"],
    ["projects.update", { archived_at: { from: "then", to: null } }, "Restored project Ana"],
    ["project_members.insert", { role: { to: "member" } }, "Added Ana to Shop as a member"],
    ["project_members.delete", { role: { from: "member" } }, "Removed Ana from Shop"],
    [
      "milestones.update",
      { completion: { from: 0, to: 50 }, status: {} },
      "Changed Ana in Shop: progress 0% to 50%",
    ],
    ["milestones.delete", { name: { from: "Design" } }, "Removed milestone Design from Shop"],
  ])("%s", (action, details, expected) => {
    expect(sentence({ action, details }, "Ana", "Shop")).toBe(expected);
  });
});
