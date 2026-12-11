import { panel, panelSides } from "@/components/shared/client-look";
import { cn } from "@/lib/utils";
import type { getOwnTeam } from "./service";

const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words.at(-1) : ""]
    .map((word) => [...(word ?? "")][0] ?? "")
    .join("")
    .toUpperCase();
};

/** The Bruz Digital people on a project, as the client sees them. */
export function TeamList({ people }: { people: Awaited<ReturnType<typeof getOwnTeam>> }) {
  if (people.length === 0) return <p className="text-muted">We’re choosing your team.</p>;
  return (
    <ul className={cn(panel, panelSides, "divide-y divide-line")}>
      {people.map(({ full_name, job_title, role }, index) => (
        <li key={index} className="flex items-center gap-4 py-4">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-tint text-ui font-semibold text-brand"
          >
            {initials(full_name)}
          </span>
          <div className="min-w-0">
            <p className="font-semibold break-words">{full_name}</p>
            <p className="text-ui break-words text-muted">
              {[...new Set([role === "lead" && "Project lead", job_title])]
                .filter(Boolean)
                .join(", ") || "Team member"}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
