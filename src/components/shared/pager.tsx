import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";

/** Links to the pages either side, keeping the filters already in the address. */
export function Pager({
  path,
  params,
  page,
  more,
}: {
  path: string;
  params: Record<string, string | undefined>;
  page: number;
  more: boolean;
}) {
  if (page === 1 && !more) return null;
  const to = (target: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
    if (target > 1) query.set("page", String(target));
    return query.size > 0 ? `${path}?${query}` : path;
  };
  const style = buttonStyles({ variant: "secondary", size: "compact" });
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center gap-3">
      {page > 1 && (
        <Link href={to(page - 1)} className={style}>
          Previous
        </Link>
      )}
      <span className="text-muted">Page {page}</span>
      {more && (
        <Link href={to(page + 1)} className={style}>
          Next
        </Link>
      )}
    </nav>
  );
}
