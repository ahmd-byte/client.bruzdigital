import { redact, WITHHELD } from "@/lib/redact";
import type { Brief, Draft } from "./schemas";

const words = (draft: Draft) => [
  draft.title,
  draft.summary,
  ...draft.completedWork,
  ...draft.workInProgress,
  ...draft.nextSteps,
  ...draft.blockers,
];

/** Why a draft must not be kept, if it must not. */
export function refuseDraft(draft: Draft, { evidence }: Brief) {
  const known = new Set(evidence.map(({ id }) => id));
  if (draft.evidenceIds.some((id) => !known.has(id)))
    return "it cited evidence that does not exist";
  for (const text of [...words(draft), ...draft.uncertainties]) {
    const clean = redact(text);
    if (clean === WITHHELD) return "it may contain a secret";
    if (clean !== text) return "it contained a link, address, phone number or username";
  }
  return undefined;
}

const live = /\b(live|launched|deployed|released|in production|published|online now)\b/i;

/** Claims a person should look at twice. These never block a draft. */
export function concernsAbout(draft: Draft, brief: Brief) {
  const concerns: string[] = [];
  const text = words(draft).join("\n");
  const proof = brief.evidence.some(
    ({ id, kind }) => draft.evidenceIds.includes(id) && (kind === "deployed" || kind === "release"),
  );
  if (live.test(text) && !proof) {
    concerns.push("It says something is live or released, but no deployment or release was cited.");
  }
  const shown = JSON.stringify(brief);
  const numbers = [...new Set(text.match(/\d+(?:[.,]\d+)*\s?%?/g) ?? [])].map((n) => n.trim());
  const unknown = numbers.filter((n) => !shown.includes(n.replace(/\s?%$/, "")));
  if (unknown.length > 0) {
    concerns.push(`These numbers are not in the evidence: ${unknown.slice(0, 5).join(", ")}.`);
  }
  return concerns;
}
