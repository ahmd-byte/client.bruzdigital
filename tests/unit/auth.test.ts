import { describe, expect, it } from "vitest";
import { landingPath, recoveredRecently, type Access } from "@/features/auth/access";
import { passwordSchema, signInSchema } from "@/features/auth/schemas";
import { invalid } from "@/lib/forms";
import { createToken, hashToken } from "@/lib/tokens";

const staff = { kind: "staff", name: "S", role: "staff", active: true, mfa: true } as const;
const client = { kind: "client", name: "C", organisation: "O", active: true } as const;

describe("landingPath", () => {
  it.each<[string, Access, string]>([
    ["nobody signed in", { kind: "anonymous" }, "/sign-in"],
    ["an account with no role", { kind: "none" }, "/no-access"],
    ["a client", client, "/client"],
    ["a suspended client", { ...client, active: false }, "/no-access"],
    ["staff with a second step", staff, "/admin"],
    ["staff without a second step", { ...staff, mfa: false }, "/mfa"],
    ["suspended staff, even with a second step", { ...staff, active: false }, "/no-access"],
  ])("sends %s to the right place", (_, access, path) => {
    expect(landingPath(access)).toBe(path);
  });
});

describe("recoveredRecently", () => {
  const now = 1_000_000_000;
  const ago = (seconds: number) => now / 1000 - seconds;

  it("accepts an emailed link from minutes ago", () => {
    expect(recoveredRecently([{ method: "otp", timestamp: ago(60) }], now)).toBe(true);
  });

  it("refuses an old one", () => {
    expect(recoveredRecently([{ method: "otp", timestamp: ago(901) }], now)).toBe(false);
  });

  it.each([
    ["a password", [{ method: "password", timestamp: ago(1) }]],
    ["an authenticator code", [{ method: "totp", timestamp: ago(1) }]],
    ["missing data", undefined],
    ["unexpected data", ["otp"]],
  ])("refuses %s", (_, amr) => {
    expect(recoveredRecently(amr, now)).toBe(false);
  });
});

describe("forms", () => {
  it("never echoes a password back", () => {
    const form = new FormData();
    form.set("email", "nope");
    form.set("password", "my secret");
    const result = signInSchema.safeParse(Object.fromEntries(form));
    expect(result.success).toBe(false);
    if (!result.success) {
      const state = invalid(result.error, form);
      expect(state.values).toEqual({ email: "nope" });
      expect(JSON.stringify(state)).not.toContain("my secret");
    }
  });

  it.each([
    ["eleven characters", "a".repeat(11), false],
    ["twelve", "a".repeat(12), true],
    ["seventy-two bytes", "a".repeat(72), true],
    ["more than bcrypt reads", "é".repeat(37), false],
  ])("password of %s", (_, password, ok) => {
    expect(passwordSchema.safeParse({ password }).success).toBe(ok);
  });
});

describe("invitation tokens", () => {
  it("are long, unique and safe in an address", () => {
    const tokens = new Set(Array.from({ length: 100 }, createToken));
    expect(tokens.size).toBe(100);
    for (const token of tokens) expect(token).toMatch(/^[\w-]{43}$/);
  });

  it("are stored only as a hash", () => {
    expect(hashToken("x")).toMatch(/^[0-9a-f]{64}$/);
  });
});
