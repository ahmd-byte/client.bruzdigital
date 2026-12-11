import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Tell tailwind-merge our type scale, so `text-ui` is a size and not a colour.
const merge = extendTailwindMerge({
  extend: {
    classGroups: { "font-size": [{ text: ["label", "ui", "body", "lead", "title", "display"] }] },
  },
});

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
