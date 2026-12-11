import { describe, expect, it } from "vitest";
import { describe as sentence } from "@/features/audit/describe";
import { invitationEmail } from "@/features/invitations/email";
import { kept, optionalText, websiteField } from "@/lib/forms";

describe("website", () => {
  it.each([
    ["", null],
    ["  ", null],
    ["company.com", "https://company.com/"],
    ["http://company.com/a", "http://company.com/a"],
    ["HTTPS://Company.com", "https://company.com/"],
  ])("%j becomes %j", (input, output) => {
    expect(websiteField.parse(input)).toBe(output);
  });

  it.each(["javascript:alert(1)", "ftp://company.com", "not a site", "data:text/html,x"])(
    "refuses %s",
    (input) => {
      expect(websiteField.safeParse(input).success).toBe(false);
    },
  );
});

describe("forms", () => {
  it("stores blank optional text as nothing", () => {
    expect(optionalText(5).parse("  ")).toBeNull();
    expect(optionalText(5).safeParse("123456").success).toBe(false);
  });

  it("never echoes secrets or framework fields", () => {
    const form = new FormData();
    for (const name of ["name", "password", "token", "code", "$ACTION_ID"]) form.set(name, "x");
    expect(kept(form)).toEqual({ name: "x" });
  });
});

describe("invitation email", () => {
  it("makes names safe in HTML", () => {
    const { html, text } = invitationEmail({
      to: "a@b.test",
      fullName: "<img src=x>",
      organisation: 'A & "B"',
      link: "https://x.test/invite/t",
    });
    expect(html).not.toContain("<img");
    expect(html).not.toContain('"B"');
    expect(html).toContain('href="https://x.test/invite/t"');
    expect(text).toContain("<img src=x>");
  });
});

describe("audit sentences", () => {
  it.each([
    ["invitations.insert", { kind: { from: null, to: "staff" } }, "Invited Ana as staff"],
    ["invitations.update", { accepted_at: { to: "now" } }, "Ana accepted an invitation"],
    ["invitations.update", { revoked_at: { to: "now" } }, "Cancelled the invitation for Ana"],
    [
      "staff_members.update",
      { role: { from: "staff", to: "super_admin" } },
      "Made Ana super admin",
    ],
    [
      "client_memberships.update",
      { can_approve: { from: true, to: false } },
      "Stopped Ana approving work",
    ],
    ["client_organisations.update", { status: { from: "active", to: "archived" } }, "Archived Ana"],
    ["staff_members.delete", {}, "staff_members.delete: Ana"],
  ])("%s", (action, details, expected) => {
    expect(sentence({ action, details }, "Ana")).toBe(expected);
  });
});
