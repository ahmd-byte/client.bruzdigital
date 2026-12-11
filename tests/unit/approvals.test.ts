import { describe, expect, it } from "vitest";
import {
  clientStatusName,
  isOverdue,
  newestFirst,
  type VersionStatus,
} from "@/features/approvals/rules";
import { changesSchema, newDeliverableSchema, previewField } from "@/features/approvals/schemas";
import { describe as sentence } from "@/features/audit/describe";
import { visibleMilestones } from "@/features/projects/rules";
import { detectType, fileSize, tidyFileName } from "@/lib/files";

describe("preview links", () => {
  it.each([
    ["", null],
    ["preview.company.com/a?b=c", "https://preview.company.com/a?b=c"],
    ["//company.com", "https://company.com/"],
    [" https://x.vercel.app ", "https://x.vercel.app/"],
  ])("accepts %j", (given, saved) => {
    expect(previewField.parse(given)).toBe(saved);
  });
  it.each([
    "http://company.com",
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,x",
    "ftp://company.com",
    "https://user:pass@company.com",
    "https://localhost",
    "https://",
    `https://company.com/${"a".repeat(500)}`,
  ])("refuses %s", (given) => {
    expect(previewField.safeParse(given).success).toBe(false);
  });
});

describe("files", () => {
  const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
  it.each([
    ["\x89PNG\r\n\x1a\nrest", "image/png"],
    ["\xff\xd8\xff\xe0", "image/jpeg"],
    ["RIFF1234WEBPVP8 ", "image/webp"],
    ["%PDF-1.7", "application/pdf"],
    ["<svg xmlns=", null],
    ["<!doctype html>", null],
    ["RIFF1234WAVE", null],
    ["GIF89a", null],
    ["MZ\x90", null],
    ["PNG", null],
    [" %PDF-1.7", null],
    ["", null],
  ])("knows what %j is", (start, type) => {
    expect(detectType(bytes(start))).toBe(type);
  });
  it.each([
    ["Home page.PNG", "Home page.png"],
    ["../../etc/passwd", "passwd.png"],
    ["C:\\Users\\me\\a.b.jpeg", "a.b.png"],
    ["evil.html", "evil.png"],
    ["invoice\u202egnp.exe", "invoicegnp.png"],
    ['a"\r\nSet-Cookie: x.png', "aSet-Cookie x.png"],
    [".png", "file.png"],
    ["", "file.png"],
    ["x".repeat(300), `${"x".repeat(120)}.png`],
  ])("tidies the name %j", (given, tidy) => {
    expect(tidyFileName(given, "image/png")).toBe(tidy);
  });
  it("shows sizes", () => {
    expect([10, 34_000, 2_500_000].map(fileSize)).toEqual(["1 KB", "34 KB", "2.5 MB"]);
  });
});

describe("answers", () => {
  it("need a reason when asking for changes", () => {
    expect(changesSchema.safeParse({ feedback: "  " }).success).toBe(false);
    expect(changesSchema.safeParse({ feedback: "Bigger" }).success).toBe(true);
  });
  it("cannot be smuggled into a new deliverable", () => {
    const input = newDeliverableSchema.parse({
      id: crypto.randomUUID(),
      title: "T",
      description: "D",
      instructions: "",
      previewUrl: "",
      dueDate: "",
      milestoneId: "",
      status: "approved",
    });
    expect(input).not.toHaveProperty("status");
  });
  it("do not ask people who may not approve", () => {
    expect(clientStatusName("submitted", true)).toBe("Waiting for your answer");
    expect(clientStatusName("submitted", false)).toBe("Waiting for an answer");
  });
  it.each<[VersionStatus, string | null, boolean]>([
    ["submitted", "2026-12-10", true],
    ["submitted", "2026-12-11", false],
    ["submitted", null, false],
    ["approved", "2026-12-10", false],
  ])("%s, needed by %s: overdue %s", (status, due_date, overdue) => {
    expect(isOverdue({ status, due_date }, "2026-12-11")).toBe(overdue);
  });
});

it("puts the newest version first", () => {
  expect(newestFirst([{ number: 2 }, { number: 10 }, { number: 1 }])).toEqual([
    { number: 10 },
    { number: 2 },
    { number: 1 },
  ]);
});

it("offers hidden milestones only if already chosen", () => {
  const all = [
    { id: "a", name: "A", client_visible: true },
    { id: "b", name: "B", client_visible: false },
  ];
  expect(visibleMilestones(all).map(({ value }) => value)).toEqual(["a"]);
  expect(visibleMilestones(all, "b")).toHaveLength(2);
});

it("describes approvals in the audit log", () => {
  const say = (action: string, details: object) =>
    sentence({ action, details: { ...details } }, "Homepage, version 2", "Shop");
  const changed = (to: string) => say("deliverable_versions.update", { status: { to } });
  expect(changed("submitted")).toBe("Sent for approval: “Homepage, version 2” for Shop");
  expect(changed("approved")).toBe("Approved “Homepage, version 2” for Shop");
  expect(changed("changes_requested")).toBe("Asked for changes to “Homepage, version 2” for Shop");
  expect(say("deliverable_versions.insert", {})).toBe("Prepared “Homepage, version 2” for Shop");
});
