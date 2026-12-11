export const MAX_FILE_BYTES = 4 * 1024 * 1024;

export const fileTypes = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;
export type FileType = keyof typeof fileTypes;

/** What a file really is, from its first bytes. Its name and stated type are not trusted. */
export function detectType(bytes: Uint8Array): FileType | null {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (text(0, 3) === "\xff\xd8\xff") return "image/jpeg";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  if (text(0, 5) === "%PDF-") return "application/pdf";
  return null;
}

/** A safe name with the ending that matches what the file really is. */
export function tidyFileName(name: string, type: FileType) {
  const base = name
    .split(/[/\\]/)
    .at(-1)!
    // Control and invisible characters, which can disguise a file's ending.
    .replace(/[\p{C}"<>:|?*]/gu, "")
    .replace(/\.[^.]*$/, "")
    .trim()
    .slice(0, 120);
  return `${base || "file"}.${fileTypes[type]}`;
}

export function fileSize(bytes: number) {
  return bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000))} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;
}
