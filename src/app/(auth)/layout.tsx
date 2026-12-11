import { Wordmark } from "@/components/shared/wordmark";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col gap-6 px-4 py-12 sm:py-24">
      <Wordmark />
      {children}
    </main>
  );
}
