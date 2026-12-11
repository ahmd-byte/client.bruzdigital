import { redirect } from "next/navigation";
import { landingPath } from "@/features/auth/access";
import { getAccess } from "@/features/auth/session";

export default async function HomePage() {
  redirect(landingPath(await getAccess()));
}
