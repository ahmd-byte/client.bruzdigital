import { redact, WITHHELD } from "@/lib/redact";
import type { Brief, Evidence } from "./schemas";

type Source = {
  projectType: string;
  industry: string | null;
  note: string | null;
  activity: { kind: string; title: string; happened_at: string }[];
  milestones: { name: string; status: string; completion: number }[];
  updates: { title: string; summary: string }[];
};

/** Anything that may hold a secret is left out altogether. */
const clean = (text: string | null) => {
  const result = text ? redact(text).trim() : "";
  return result && result !== WITHHELD ? result : null;
};

/** Everything the AI will be shown. Nothing reaches it except through here. */
export function buildBrief(source: Source): Brief {
  const items: Omit<Evidence, "id">[] = source.activity.map(({ kind, title, happened_at }) => ({
    kind,
    text: title,
    date: happened_at.slice(0, 10),
  }));
  if (source.note) items.unshift({ kind: "Note from the team", text: source.note });

  const evidence: Evidence[] = [];
  for (const { text, ...rest } of items) {
    const safe = clean(text);
    if (safe) evidence.push({ id: `E${evidence.length + 1}`, text: safe, ...rest });
  }
  return {
    projectType: clean(source.projectType) ?? "Software",
    industry: clean(source.industry),
    milestones: source.milestones.flatMap(({ name, status, completion }) => {
      const safe = clean(name);
      return safe ? [{ name: safe, status, percent: completion }] : [];
    }),
    previousUpdates: source.updates.flatMap(({ title, summary }) => {
      const safe = clean(`${title}: ${summary}`);
      return safe ? [safe.slice(0, 600)] : [];
    }),
    evidence,
  };
}
