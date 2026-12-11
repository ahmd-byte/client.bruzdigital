export const versionStatuses = [
  "draft",
  "submitted",
  "approved",
  "changes_requested",
  "superseded",
] as const;
export type VersionStatus = (typeof versionStatuses)[number];

export const versionStatusNames: Record<VersionStatus, string> = {
  draft: "Not sent yet",
  submitted: "With the client",
  approved: "Approved",
  changes_requested: "Changes requested",
  superseded: "Replaced by a newer version",
};

/** What the client reads instead. They never see drafts. */
export const clientVersionStatusNames: Record<VersionStatus, string> = {
  ...versionStatusNames,
  submitted: "Waiting for your answer",
  changes_requested: "You asked for changes",
};

export const clientStatusName = (status: VersionStatus, approver: boolean) =>
  status === "submitted" && !approver ? "Waiting for an answer" : clientVersionStatusNames[status];

/** The newest version first. */
export const newestFirst = <T extends { number: number }>(versions: T[]) =>
  versions.toSorted((a, b) => b.number - a.number);

export const isOverdue = (
  { status, due_date: due }: { status: VersionStatus; due_date: string | null },
  today: string,
) => status === "submitted" && due !== null && due < today;
