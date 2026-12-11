/** How many rows a list shows at once. */
export const PAGE_SIZE = 50;

/** The page asked for in the address, from 1. Anything odd means the first. */
export function pageNumber(value: unknown) {
  return typeof value === "string" && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;
}

/** Row numbers to ask for: one more than is shown, which says whether there is another page. */
export const pageRange = (page: number) => [(page - 1) * PAGE_SIZE, page * PAGE_SIZE] as const;
