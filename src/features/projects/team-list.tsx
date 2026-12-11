import type { getOwnTeam } from "./service";

/** The Bruz Digital people on a project, as the client sees them. */
export function TeamList({ people }: { people: Awaited<ReturnType<typeof getOwnTeam>> }) {
  if (people.length === 0) return <p className="text-muted">We’re choosing your team.</p>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {people.map(({ full_name, job_title, role }, index) => (
        <li key={index} className="py-3">
          <p className="font-medium break-words">{full_name}</p>
          <p className="break-words text-muted">
            {[role === "lead" && "Project lead", job_title].filter(Boolean).join(", ") ||
              "Team member"}
          </p>
        </li>
      ))}
    </ul>
  );
}
