import { Wordmark } from "@/components/shared/wordmark";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-6">
      <Wordmark />
      <h1 className="text-display font-semibold">Client portal</h1>
      <p className="text-muted">The portal is being built. Sign-in isn’t available yet.</p>
    </main>
  );
}
