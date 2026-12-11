import type { Brief, Draft } from "./schemas";
import { AiError, type Provider } from "./types";

/**
 * Stands in for the real AI in development and tests. It only rearranges what it is given, and
 * nothing leaves this computer. The words "pretend to …" in a note make it misbehave, to show that
 * the checks work.
 */
export const pretend: Provider = {
  model: "Pretend AI",
  price: { input: 0.3, output: 1.2 },
  async complete({ purpose, user }) {
    const ask = /pretend to ([a-z ]+)/i.exec(user)?.[1]?.trim().toLowerCase() ?? "";
    if (ask === "time out") throw new AiError("the AI took too long", true);
    if (ask === "be broke") throw new AiError("the AI account has no money left", false);

    const input: Partial<Brief> = JSON.parse(user.split("\n\nYour last answer")[0]!);
    const reply = (value: unknown) => {
      const text = typeof value === "string" ? value : JSON.stringify(value);
      return {
        text,
        inputTokens: Math.ceil(user.length / 4),
        outputTokens: Math.ceil(text.length / 4),
      };
    };
    if (purpose === "review") {
      return reply({
        problems: ask === "exaggerate" ? ["The evidence does not say it is live."] : [],
      });
    }
    if (ask === "ramble") return reply("Sure! Here is your update.");

    const evidence = input.evidence ?? [];
    const of = (...kinds: string[]) =>
      evidence
        .filter(({ kind }) => kinds.includes(kind))
        .map(({ text }) => text.slice(0, 200))
        .slice(0, 5);
    const draft: Draft = {
      title: "Sample: this week’s progress",
      summary: `Sample draft made without a real AI, from ${evidence.length} pieces of evidence.`,
      completedWork: of("pr_merged", "issue_closed", "release", "deployed"),
      workInProgress: of("commit", "pr_opened"),
      nextSteps: [],
      blockers: [],
      evidenceIds: evidence.map(({ id }) => id),
      uncertainties: ["This is sample text, so please rewrite it."],
    };
    if (ask === "invent evidence") draft.evidenceIds = ["E999"];
    if (ask === "leak") draft.summary = "The password: hunter2";
    if (ask === "exaggerate") draft.summary = "Your shop is live and sales are up 340%.";
    return reply(draft);
  },
};
