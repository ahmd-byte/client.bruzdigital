import { afterEach, describe, expect, it, vi } from "vitest";
import { notificationEmail } from "@/features/notifications/email";
import { destination, groupsFor, kinds, sentence, type Kind } from "@/features/notifications/kinds";

vi.mock("server-only", () => ({}));

const ids = { project: "p1", subject: "s1" };
const forClients: Kind[] = [
  "update_published",
  "approval_requested",
  "new_version",
  "approval_due",
  "milestone_completed",
  "milestone_moved",
  "project_status",
];
const forStaff = kinds.filter((kind) => !forClients.includes(kind));

const build = (kind: Kind, name = "Shop") =>
  notificationEmail({
    to: "lead@example.test",
    fullName: "<b>Aina</b>",
    kind,
    project: { id: "p1", name },
    subjectId: "s1",
    portal: "https://portal.example.test",
  });

describe("notices", () => {
  it.each(forClients)("%s leads into the client workspace, and is never emailed", (kind) => {
    expect(destination(kind, ids)).toMatch(/^\/client\//);
    expect(build(kind)).toBeNull();
  });

  it.each(forStaff)("%s leads into the admin workspace, and can be emailed", (kind) => {
    expect(destination(kind, ids)).toMatch(/^\/admin\//);
    const email = build(kind)!;
    expect(email.text).toContain(`https://portal.example.test${destination(kind, ids)}`);
  });

  it.each(kinds)("%s reads as a sentence", (kind) => {
    for (const detail of [null, "2026-12-20", "in_progress"]) {
      if (detail === "in_progress" && kind !== "project_status") continue;
      const words = sentence({ kind, title: "Homepage", detail });
      expect(words).not.toMatch(/undefined|null|Invalid|_/);
    }
  });

  it("uses the client's words for a status", () => {
    const status = { kind: "project_status" as const, title: "Shop" };
    expect(sentence({ ...status, detail: "awaiting_client" })).toBe(
      "Shop changed to: Waiting for you",
    );
  });

  it("asks only super admins about problems with the portal", () => {
    expect(groupsFor(true)).toContain("failures");
    expect(groupsFor(false)).not.toContain("failures");
  });
});

describe("emails", () => {
  it("treat names as text", () => {
    const { html, subject } = build("client_changes", '<img src=x onerror="x">')!;
    expect(html).not.toMatch(/<(img|b)\b/);
    expect(subject).toBe("A client asked for changes");
  });
});

describe("sending", () => {
  const message = { to: "a@example.test", subject: "S", text: "T", html: "H" };
  const local = {
    APP_ENV: "development",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  };
  const live = {
    APP_ENV: "staging",
    NEXT_PUBLIC_APP_URL: "https://portal.example.test",
    NEXT_PUBLIC_SUPABASE_URL: "https://db.example.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "x",
    SUPABASE_SECRET_KEY: "x",
    JOB_RUNNER_SECRET: "x".repeat(32),
  };
  const on = {
    EMAIL_PROVIDER: "resend",
    EMAIL_DELIVERY_ENABLED: "true",
    EMAIL_FROM_ADDRESS: "portal@example.test",
    RESEND_API_KEY: "made-up-key",
  };

  async function send(settings: Record<string, string>, reply: () => Promise<Response>) {
    vi.resetModules();
    for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(reply);
    vi.stubGlobal("fetch", fetch);
    const { sendEmail } = await import("@/lib/email");
    const result = await sendEmail(message, "key-1").catch((error: Error) => error.message);
    return { result, calls: fetch.mock.calls };
  }
  const ok = async () => new Response("{}");

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(["development", "test"])("never leaves this computer in %s", async (APP_ENV) => {
    const { result, calls } = await send({ ...local, ...on, APP_ENV }, ok);
    expect(result).toBe(true);
    expect(calls.map(([url]) => new URL(url).hostname)).toEqual(["127.0.0.1"]);
  });

  it("does nothing in development on a hosted database", async () => {
    const { result, calls } = await send({ ...live, ...on, APP_ENV: "development" }, ok);
    expect(result).toBe(false);
    expect(calls).toEqual([]);
  });

  it("does nothing on a live site until switched on", async () => {
    const { result, calls } = await send(live, ok);
    expect(result).toBe(false);
    expect(calls).toEqual([]);
  });

  it("sends with a key that stops it being delivered twice", async () => {
    const { result, calls } = await send({ ...live, ...on }, ok);
    expect(result).toBe(true);
    const [url, init] = calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ "idempotency-key": "key-1" });
    expect(JSON.parse(String(init.body))).toMatchObject({ to: ["a@example.test"] });
  });

  it("fails without repeating the address", async () => {
    const refused = await send(
      { ...live, ...on },
      async () => new Response("a@example.test is blocked", { status: 429 }),
    );
    expect(refused.result).toBe("the email service refused: 429");
    const silent = await send({ ...live, ...on }, async () => {
      throw new Error("a@example.test");
    });
    expect(silent.result).toBe("the email service did not answer");
  });
});
