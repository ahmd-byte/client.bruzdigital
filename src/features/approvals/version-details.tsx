import { panel, panelSides, sectionTitle } from "@/components/shared/client-look";
import { formatDate, formatDateTime } from "@/lib/dates";
import { fileSize } from "@/lib/files";
import { cn } from "@/lib/utils";
import type { Version } from "./service";

const text = "max-w-prose break-words whitespace-pre-line";
const link = "inline-block py-2 break-all text-brand underline underline-offset-4";

/** One version: what it is, how to look at it, and how it was answered. */
export function VersionDetails({
  version,
  fileAction,
}: {
  version: Version;
  /** Put beside each file, such as a button to remove it. */
  fileAction?: (file: Version["attachments"][number]) => React.ReactNode;
}) {
  const { description, instructions, preview_url: preview, attachments, due_date: due } = version;
  const answer = version.approval_decisions;
  return (
    <div className="grid gap-4">
      <p className={text}>{description}</p>
      {instructions && (
        <div>
          <p className="font-semibold">What to check</p>
          <p className={text}>{instructions}</p>
        </div>
      )}
      {(preview || attachments.length > 0) && (
        <ul className="divide-y divide-line border-y border-line">
          {preview && (
            <li className="py-1">
              {/* Opens apart from the portal, which the other site learns nothing about. */}
              <a href={preview} target="_blank" rel="noopener noreferrer" className={link}>
                Open the preview (new tab)
              </a>
              <p className="pb-2 text-ui break-all text-muted">{new URL(preview).hostname}</p>
            </li>
          )}
          {attachments.map((file) => (
            <li key={file.id} className="flex items-center justify-between gap-4 py-1">
              <div className="min-w-0">
                <a href={`/files/${file.id}`} className={link}>
                  {file.name}
                </a>
                <p className="pb-2 text-ui text-muted">Download, {fileSize(file.size)}</p>
              </div>
              {fileAction?.(file)}
            </li>
          ))}
        </ul>
      )}
      {version.status === "submitted" && due && (
        <p className="font-medium">Answer needed by {formatDate(due)}</p>
      )}
      {answer && (
        <div>
          <p className="font-semibold">
            {answer.decision === "approved" ? "Approved" : "Changes requested"} by{" "}
            {answer.reviewer_name}
          </p>
          <p className="text-ui text-muted">{formatDateTime(answer.decided_at)}</p>
          {answer.feedback && <p className={`mt-1 ${text}`}>{answer.feedback}</p>}
        </div>
      )}
    </div>
  );
}

/** Earlier versions, whose answers stay as they were. */
export function VersionHistory({
  versions,
  statusNames,
  soft,
}: {
  versions: Version[];
  statusNames: Record<Version["status"], string>;
  /** As client pages look. */
  soft?: boolean;
}) {
  if (versions.length === 0) return null;
  return (
    <section aria-labelledby="history" className="mt-10">
      <h2 id="history" className={soft ? `mb-3 ${sectionTitle}` : "mb-2 font-semibold"}>
        Earlier versions
      </h2>
      <ul
        className={cn(
          "divide-y divide-line",
          soft ? [panel, panelSides, "py-2"] : "border-y border-line",
        )}
      >
        {versions.map((version) => (
          <li key={version.id} className="py-4">
            <h3 className="font-medium">Version {version.number}</h3>
            <p className="mb-3 text-muted">
              {statusNames[version.status]}
              {version.submitted_at && `, sent ${formatDate(version.submitted_at)}`}
            </p>
            <VersionDetails version={version} />
          </li>
        ))}
      </ul>
    </section>
  );
}
