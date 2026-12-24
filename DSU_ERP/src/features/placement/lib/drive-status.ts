/**
 * The status officers see on a drive. The database keeps "upcoming" and
 * "ongoing" apart (both mean the drive is still running) and marks a paused
 * drive with `held_at`; officers see one of four words.
 */
export const DRIVE_STATUSES = ["in-progress", "on-hold", "completed", "cancelled"] as const;
export type DriveStatus = (typeof DRIVE_STATUSES)[number];
export const DRIVE_STATUS_LABELS: Record<DriveStatus, string> = {
  "in-progress": "In progress",
  "on-hold": "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function driveStatus(drive: { status?: unknown; held_at?: unknown }): DriveStatus | null {
  if (drive.status === "completed" || drive.status === "cancelled") return drive.status;
  if (drive.status !== "upcoming" && drive.status !== "ongoing") return null;
  return drive.held_at ? "on-hold" : "in-progress";
}

/** The label of a drive, or of a status the backend already worked out. */
export function driveStatusLabel(value: unknown): string {
  const status = typeof value === "string" ? value : driveStatus((value ?? {}) as { status?: unknown; held_at?: unknown });
  return DRIVE_STATUS_LABELS[status as DriveStatus] ?? "—";
}
