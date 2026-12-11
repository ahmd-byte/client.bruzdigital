import { notFound } from "next/navigation";
import { env } from "@/lib/env";

/** Design previews with labelled sample data. Never reachable in staging or production. */
export default function DevLayout({ children }: { children: React.ReactNode }) {
  const { APP_ENV } = env();
  if (APP_ENV !== "development" && APP_ENV !== "test") notFound();
  return children;
}
