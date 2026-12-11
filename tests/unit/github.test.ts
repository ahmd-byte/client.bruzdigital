import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { describe as sentence } from "@/features/audit/describe";
import { branchesSchema, repositorySchema } from "@/features/github/schemas";
import { readBody } from "@/lib/body";
import { parseEnv } from "@/lib/env-schema";
import { readEvent, tidy } from "@/lib/github/events";
import { validSignature } from "@/lib/github/signature";
import { redact, WITHHELD } from "@/lib/redact";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("signatures", () => {
  const secret = "a secret";
  const sign = (body: string, key = secret) =>
    `sha256=${createHmac("sha256", key).update(body).digest("hex")}`;

  it("accepts GitHub's published example", () => {
    const header = "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17";
    expect(validSignature(bytes("Hello, World!"), header, "It's a Secret to Everybody")).toBe(true);
  });
  it.each([
    ["nothing", null],
    ["an empty header", ""],
    ["another secret", sign("body", "wrong")],
    ["another body", sign("body ")],
    ["the old kind", `sha1=${"0".repeat(40)}`],
    ["the wrong length", "sha256=00"],
    ["no prefix", sign("body").slice(7)],
  ])("refuses %s", (_, header) => {
    expect(validSignature(bytes("body"), header, secret)).toBe(false);
  });
  it("accepts its own", () => {
    expect(validSignature(bytes("body"), sign("body"), secret)).toBe(true);
  });
});

describe("request bodies", () => {
  const request = (body: string) => new Request("http://x.test", { method: "POST", body });
  it("stops at the limit", async () => {
    expect(await readBody(request("12345"), 4)).toBeNull();
    expect(await readBody(request("1234"), 4)).toEqual(bytes("1234"));
  });
});

const repository = { id: 1, full_name: "Acme/Shop", default_branch: "main" };
const at = "2026-12-01T10:00:00+08:00";

describe("events", () => {
  const commit = (message: string, distinct = true) => ({
    message,
    distinct,
    timestamp: at,
    author: { name: "Aina", email: "aina@example.test" },
    modified: ["src/secret.ts"],
    url: "https://github.com/x",
  });
  const push = (extra: object) =>
    readEvent("push", {
      repository,
      ref: "refs/heads/main",
      deleted: false,
      commits: [],
      ...extra,
    });

  it("keeps only the first line of a commit, and nothing about who or what files", () => {
    const found = push({ commits: [commit("Add basket\n\nCo-authored-by: Aina")] });
    expect(found).toEqual({
      repository,
      branch: "main",
      items: [{ kind: "commit", title: "Add basket", branch: "main", at }],
    });
    expect(JSON.stringify(found)).not.toMatch(/Aina|aina|secret\.ts/);
  });
  it("leaves out merges and commits already seen", () => {
    const commits = [
      commit("Merge branch 'x'"),
      commit("Merge pull request #1"),
      commit("Old", false),
      commit("Merge sort for prices"),
    ];
    expect(push({ commits })?.items.map(({ title }) => title)).toEqual(["Merge sort for prices"]);
  });
  it("keeps at most 100 commits", () => {
    const commits = Array.from({ length: 150 }, (_, i) => commit(`c${i}`));
    const items = push({ commits })!.items;
    expect(items).toHaveLength(100);
    expect(items.at(-1)?.title).toBe("c149");
  });
  it.each([
    ["a tag", { ref: "refs/tags/v1", commits: [commit("x")] }],
    ["a deleted branch", { deleted: true, commits: [commit("x")] }],
  ])("ignores %s", (_, extra) => {
    expect(push(extra)?.items).toEqual([]);
  });

  const pr = (action: string, merged = false) =>
    readEvent("pull_request", {
      repository,
      action,
      pull_request: {
        number: 7,
        title: "Basket",
        merged,
        created_at: at,
        updated_at: at,
        closed_at: action === "closed" ? at : null,
        base: { ref: "main" },
      },
    });
  it.each([
    ["opened", false, "pr_opened"],
    ["reopened", false, "pr_opened"],
    ["closed", true, "pr_merged"],
    ["closed", false, "pr_closed"],
  ] as const)("reads a pull request %s (merged: %s)", (action, merged, kind) => {
    expect(pr(action, merged)).toMatchObject({
      branch: "main",
      items: [{ kind, number: 7, title: "Basket" }],
    });
  });
  it("ignores other pull request actions", () => {
    expect(pr("labeled")?.items).toEqual([]);
  });

  const issue = (action: string, reason: string | null = null) =>
    readEvent("issues", {
      repository,
      action,
      issue: {
        number: 3,
        title: "Bug",
        state_reason: reason,
        created_at: at,
        closed_at: action === "closed" ? at : null,
      },
    })?.items.map(({ kind }) => kind);
  it("does not count an issue closed as not planned", () => {
    expect(issue("opened")).toEqual(["issue_opened"]);
    expect(issue("closed", "completed")).toEqual(["issue_closed"]);
    expect(issue("closed", "not_planned")).toEqual([]);
    expect(issue("closed", "duplicate")).toEqual([]);
  });

  it("reads releases and deployments", () => {
    const release = { name: null, tag_name: "v1.2", published_at: at };
    expect(readEvent("release", { repository, action: "published", release })?.items).toEqual([
      { kind: "release", title: "v1.2", at },
    ]);
    expect(readEvent("release", { repository, action: "edited", release })?.items).toEqual([]);
    const deploy = (state: string) =>
      readEvent("deployment_status", {
        repository,
        deployment_status: { state, environment: "Live", created_at: at },
      })?.items.map(({ kind }) => kind);
    expect(deploy("success")).toEqual(["deployed"]);
    expect(deploy("error")).toEqual(["deploy_failed"]);
    expect(deploy("pending")).toEqual([]);
  });

  it.each(["star", "constructor", "__proto__", "toString", ""])(
    "does not use %j events",
    (name) => {
      expect(readEvent(name, { repository })).toBeNull();
    },
  );
  it.each([null, "x", [], {}, { repository: { ...repository, id: "1" } }])(
    "refuses malformed %j",
    (payload) => {
      expect(() => readEvent("push", payload)).toThrow();
    },
  );
});

describe("tidy", () => {
  it("drops what the database refuses, and hidden characters", () => {
    expect(tidy("a\u0000b‮c\uD800d")).toBe("a b c d");
  });
  it("never cuts a character in half", () => {
    expect(tidy("😀".repeat(5), 3)).toBe("😀😀😀");
  });
});

describe("redact", () => {
  it.each([
    "Fix basket total on phones",
    "Release 1.2.3 on 2026-12-11",
    "Add 5-star reviews, 10:30 reminders",
    "Improve feature/checkout-page-2027-redesign",
    "Reset password page and token expiry",
    "Use RM 1,250.00 as the limit",
  ])("leaves ordinary words alone: %s", (text) => {
    expect(redact(text)).toBe(text);
  });
  it.each([
    ["Ask aina@example.test today", "Ask [removed] today"],
    ["See https://x.test/a?b=1 now", "See [removed] now"],
    ["Thanks @octo-cat", "Thanks [removed]"],
    ["Server 10.0.0.1 down", "Server [removed] down"],
    ["Server fe80:0:0:0:1:2:3:4 down", "Server [removed] down"],
    ["Call +60 12-345 6789", "Call [removed]"],
    ["Call 0123456789", "Call [removed]"],
  ])("removes private details: %s", (text, expected) => {
    expect(redact(text)).toBe(expected);
  });
  it.each([
    `Add ghp_${"a1".repeat(18)}`,
    "Use AKIAIOSFODNN7EXAMPLE",
    "password: hunter2",
    "set API_KEY = abc",
    "set api key=abc",
    "-----BEGIN RSA PRIVATE KEY-----",
    "postgres://user:pass@host/db",
    `jwt eyJhbGciOiJIUzI1NiJ9.x`,
    `key ${"9f8e7d6c5b4a".repeat(4)}`,
  ])("keeps nothing that may be a secret: %s", (text) => {
    expect(redact(text)).toBe(WITHHELD);
  });
});

describe("connecting", () => {
  const read = (fullName: string, branches = "") =>
    repositorySchema.safeParse({ fullName, branches });
  it.each([
    "Acme/Shop",
    "https://github.com/acme/shop",
    "github.com/acme/shop.git",
    " acme/shop/ ",
  ])("understands %s", (name) => expect(read(name).data?.fullName).toBe("acme/shop"));
  it.each(["", "acme", "acme/shop/tree", "https://gitlab.com/acme/shop", "acme/../x", "-a/b"])(
    "refuses %j",
    (name) => expect(read(name).success).toBe(false),
  );
  it("reads branches", () => {
    expect(branchesSchema.parse({ branches: "main, release/1 main" }).branches).toEqual([
      "main",
      "release/1",
    ]);
    expect(branchesSchema.parse({ branches: "" }).branches).toEqual([]);
    expect(branchesSchema.safeParse({ branches: "a;b" }).success).toBe(false);
    expect(branchesSchema.safeParse({ branches: "abcdefghijk".split("").join() }).success).toBe(
      false,
    );
  });
  it("needs only a webhook secret, and a long one", () => {
    expect(parseEnv({ GITHUB_WEBHOOK_SECRET: "x".repeat(32) }).GITHUB_WEBHOOK_SECRET).toHaveLength(
      32,
    );
    expect(() => parseEnv({ GITHUB_WEBHOOK_SECRET: "short" })).toThrow("GITHUB_WEBHOOK_SECRET");
  });
  it("is described in the audit log", () => {
    const say = (action: string, change: object) =>
      sentence({ action, details: { full_name: change } }, "x", "Shop");
    expect(say("project_repositories.insert", { to: "a/b" })).toBe("Connected a/b to Shop");
    expect(say("project_repositories.delete", { from: "a/b" })).toBe("Disconnected a/b from Shop");
  });
});
