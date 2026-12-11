import type { Metadata } from "next";
import { EmptyPanel, pageTitle, sectionTitle } from "@/components/shared/client-look";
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
      <h1 className={pageTitle}>My Bruz team</h1>
      {projects.length === 0 && (
        <EmptyPanel
          title="No team yet"
          description="You’ll see who is working with you once your first project is set up."
        />
      )}
      {projects.map(({ id, name, people }) => (
        <section key={id} aria-labelledby={id} className="mt-8">
          <h2 id={id} className={`mb-3 ${sectionTitle}`}>
            {name}
          </h2>
          <TeamList people={people} />
        </section>
      ))}
    </>
  );
}
