import type { Metadata } from "next";
import { pageTitle, panel } from "@/components/shared/client-look";
import { requireClient } from "@/features/auth/session";
import { OwnProfileForm } from "@/features/clients/forms";
import { getOwnProfile } from "@/features/clients/service";

export const metadata: Metadata = { title: "Business profile" };

export default async function ProfilePage({ searchParams }: PageProps<"/client/profile">) {
  await requireClient();
  const welcome = (await searchParams).welcome === "1";
  const profile = await getOwnProfile();
  return (
    <>
      <h1 className={pageTitle}>
        {welcome ? "Welcome. Tell us about your business" : "Business profile"}
      </h1>
      <p className="mt-1 mb-6 text-muted">
        {welcome
          ? "This helps us plan your projects. You can change it later."
          : "We use this to plan your projects."}
      </p>
      <div className={`p-5 sm:p-8 ${panel}`}>
        <OwnProfileForm profile={profile} welcome={welcome} />
      </div>
    </>
  );
}
