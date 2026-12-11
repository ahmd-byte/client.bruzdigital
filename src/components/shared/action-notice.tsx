/** The one thing the client owes us. Orange is reserved for this. */
export function ActionNotice({ title, action }: { title: string; action: React.ReactNode }) {
  return (
    <section
      aria-label="Waiting for you"
      className="flex flex-col gap-4 rounded-card bg-orange-tint p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-6"
    >
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-ui font-semibold text-orange-text">
          <span aria-hidden className="size-2 rounded-full bg-orange" />
          Waiting for you
        </p>
        <p className="mt-1 text-lead font-semibold tracking-tight break-words">{title}</p>
      </div>
      {action}
    </section>
  );
}
