import type { Metadata } from "next";
import { EmptyState } from "@/components/shared/states";
import { requireClient } from "@/features/auth/session";
import { getOwnTeam, listOwnProjects } from "@/features/projects/service";
import { TeamList } from "@/features/projects/team-list";

export const metadata: Metadata = { title: "My Bruz team" };

export default async function ClientTeamPage() {
  await requireClient();
  const projects = await Promise.all(
    (await listOwnProjects()).map(async ({ id, name }) => ({
      id,
      name,
      people: await getOwnTeam(id),
    })),
  );
  return (
    <>
      <h1 className="text-title font-semibold">My Bruz team</h1>
      {projects.length === 0 && (
        <EmptyState
          title="No team yet"
          description="You’ll see who is working with you once your first project is set up."
        />
      )}
      {projects.map(({ id, name, people }) => (
        <section key={id} aria-labelledby={id} className="mt-8">
          <h2 id={id} className="mb-3 text-lead font-semibold break-words">
            {name}
          </h2>
          <TeamList people={people} />
        </section>
      ))}
    </>
  );
}
