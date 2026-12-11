/** The one thing the client owes us. Orange is reserved for this. */
export function ActionNotice({ title, action }: { title: string; action: React.ReactNode }) {
  return (
    <section
      aria-label="Waiting for you"
      className="flex flex-col gap-3 rounded-panel border border-orange bg-orange-tint p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p className="text-ui font-medium text-orange-text">Waiting for you</p>
        <p className="font-semibold break-words">{title}</p>
      </div>
      {action}
    </section>
  );
}
