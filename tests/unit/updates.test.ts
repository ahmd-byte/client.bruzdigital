import { describe, expect, it } from "vitest";
import { describe as sentence } from "@/features/audit/describe";
import { isActive, standing } from "@/features/projects/rules";
import { newUpdateSchema, updateSchema } from "@/features/updates/schemas";

const m = (name: string, status: "done" | "current" | "upcoming") => ({ id: name, name, status });

describe("where a project stands", () => {
  const rail = [
    m("Plan", "done"),
    m("Design", "done"),
    m("Build", "current"),
    m("Test", "upcoming"),
  ];

  it("says what is done, happening and next", () => {
    expect(standing(rail, "in_progress")).toEqual({
      done: "Plan and Design",
      now: "Build",
      next: "Test",
    });
  });
  it("counts a long list instead of naming it", () => {
    const many = ["a", "b", "c", "d"].map((name) => m(name, "done"));
    expect(standing([...many, m("e", "upcoming")], "in_progress").done).toBe("4 of 5 milestones");
  });
  it("does not claim work is happening when it is paused or being planned", () => {
    expect(standing(rail, "on_hold").now).toBe("On hold");
    expect(standing([m("Plan", "upcoming")], "planning")).toEqual({
      done: undefined,
      now: "Planning your project",
      next: "Plan",
    });
  });
  it("has nothing left to say about a finished project", () => {
    expect(standing([m("Plan", "done")], "completed")).toEqual({
      done: "Plan",
      now: undefined,
      next: undefined,
    });
    expect(isActive({ status: "completed" })).toBe(false);
    expect(isActive({ status: "on_hold" })).toBe(true);
  });
});

describe("updates", () => {
  const update = { title: "T", summary: "S", milestoneId: "", done: "", doing: "", planned: "" };

  it("turns blanks into nothing", () => {
    expect(updateSchema.parse(update)).toMatchObject({ milestoneId: null, done: null });
  });
  it.each([
    ["no title", { title: " " }],
    ["no words", { summary: "" }],
    ["a title that is too long", { title: "x".repeat(161) }],
    ["a bad milestone", { milestoneId: "1" }],
  ])("refuses %s", (_, change) => {
    expect(updateSchema.safeParse({ ...update, ...change }).success).toBe(false);
  });
  it("needs an ID for a new one", () => {
    expect(newUpdateSchema.safeParse({ ...update, id: "1" }).success).toBe(false);
  });
});

describe("audit sentences", () => {
  it.each([
    ["progress_updates.insert", {}, "Published the update “News” for Shop"],
    ["progress_updates.update", { title: {} }, "Corrected the update “News” for Shop"],
    [
      "progress_updates.update",
      { withdrawn_at: { to: "now" } },
      "Took back the update “News” for Shop",
    ],
    [
      "progress_updates.update",
      { withdrawn_at: { to: null } },
      "Restored the update “News” for Shop",
    ],
  ])("%s", (action, details, expected) => {
    expect(sentence({ action, details }, "News", "Shop")).toBe(expected);
  });
});
