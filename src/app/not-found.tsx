import Link from "next/link";
import { EmptyState } from "@/components/shared/states";
import { buttonStyles } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <EmptyState
        as="h1"
        title="We can’t find that page"
        description="The link may be old, or you may not have access to it."
        action={
          <Link href="/" className={buttonStyles()}>
            Go to the start page
          </Link>
        }
      />
    </main>
  );
}
