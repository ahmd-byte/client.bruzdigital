import type { Update } from "./service";

type Words = Pick<Update, "summary" | "done" | "doing" | "planned"> & {
  /** Left out while nobody has published it. */
  author_name?: string | null;
};

const text = "max-w-prose break-words whitespace-pre-line";

/** The words of an update, keeping finished, current and planned work apart. */
export function UpdateBody({ update }: { update: Words }) {
  const parts = [
    { label: "Done", words: update.done },
    { label: "In progress", words: update.doing },
    { label: "Coming next", words: update.planned },
  ].filter(({ words }) => words);
  return (
    <div className="mt-2 grid gap-3">
      <p className={text}>{update.summary}</p>
      {parts.length > 0 && (
        <dl className="grid gap-3">
          {parts.map(({ label, words }) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd className={text}>{words}</dd>
            </div>
          ))}
        </dl>
      )}
      {update.author_name !== undefined && (
        <p className="text-ui text-muted">
          {update.author_name ? `From ${update.author_name}, Bruz Digital` : "From Bruz Digital"}
        </p>
      )}
    </div>
  );
}
