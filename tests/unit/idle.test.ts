import { describe, expect, it } from "vitest";
import { idleTooLong } from "@/lib/idle";
import { pageNumber, pageRange } from "@/lib/paging";

const HOUR = 3_600_000;
const now = 1_800_000_000_000;
const ago = (hours: number) => String(now - hours * HOUR);
const signedIn = (hours: number, aal: string) => ({
  aal,
  amr: [{ method: "password", timestamp: (now - hours * HOUR) / 1000 }],
});

describe("idleTooLong", () => {
  it.each<[string, unknown, string | undefined, boolean]>([
    ["staff seen 7 hours ago", signedIn(90, "aal2"), ago(7), false],
    ["staff seen 9 hours ago", signedIn(90, "aal2"), ago(9), true],
    ["a client seen 6 days ago", signedIn(900, "aal1"), ago(144), false],
    ["a client seen 8 days ago", signedIn(900, "aal1"), ago(192), true],
    ["staff who just signed in", signedIn(0, "aal2"), undefined, false],
    ["staff whose record is missing, signed in 9 hours ago", signedIn(9, "aal2"), undefined, true],
    ["a nonsense record", signedIn(9, "aal2"), "soon", true],
    ["a record from the future", signedIn(9, "aal2"), ago(-1), true],
    ["no sign-in time at all", { aal: "aal1" }, undefined, true],
  ])("%s", (_, claims, seen, expected) => {
    expect(idleTooLong(claims, seen, now)).toBe(expected);
  });
});

describe("paging", () => {
  it.each([
    [undefined, 1],
    ["3", 3],
    ["0", 1],
    ["-2", 1],
    ["99999", 1],
    [["2"], 1],
  ])("reads %s as page %i", (value, page) => {
    expect(pageNumber(value)).toBe(page);
  });
  it("asks for one more row than it shows", () => {
    expect(pageRange(1)).toEqual([0, 50]);
    expect(pageRange(2)).toEqual([50, 100]);
  });
});
