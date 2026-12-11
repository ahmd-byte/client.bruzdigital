export function Alert({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-control bg-danger-tint p-3 text-danger">
      {children}
    </p>
  );
}

export function Notice({ children }: { children?: string }) {
  // Always present, so screen readers notice when the text arrives.
  return (
    <p role="status" className="text-ui font-medium text-success empty:hidden">
      {children}
    </p>
  );
}
