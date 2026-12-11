import { describe, expect, it } from "vitest";
import { describeRail, type RailMilestone } from "@/lib/milestone-rail";

const m = (name: string, status: RailMilestone["status"]) => ({ id: name, name, status });

describe("describeRail", () => {
  it("says planning when there are no milestones", () => {
    expect(describeRail([])).toContain("Planning");
  });

  it("states done, now and next", () => {
    expect(describeRail([m("Design", "done"), m("Build", "current"), m("Test", "upcoming")])).toBe(
      "1 of 3 milestones done. Now: Build. Next: Test.",
    );
  });

  it("claims nothing is next when everything is done", () => {
    expect(describeRail([m("Design", "done")])).toBe("1 of 1 milestones done.");
  });
});
