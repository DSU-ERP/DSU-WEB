import { DRIVE_STATUSES, driveStatus, driveStatusLabel } from "@/features/placement/lib/drive-status";

/** A drive's status: In progress, On hold, Completed or Cancelled. */
export function DriveStatusBadge({ value }: { value: unknown }) {
  const status = typeof value === "string" ? value : driveStatus((value ?? {}) as { status?: unknown; held_at?: unknown });
  if (!(DRIVE_STATUSES as readonly unknown[]).includes(status)) return <>—</>;
  return <span className={`po-status po-drive-${status}`}>{driveStatusLabel(status)}</span>;
}

/** New: the company's first drive is this academic year. Existing: it came in an earlier year. */
export function ArrivalBadge({ value }: { value: unknown }) {
  if (value !== "new" && value !== "existing") return <span className="po-status po-arrival-none">No drive yet</span>;
  return (
    <span className={`po-status po-arrival-${value}`} title={value === "new" ? "First drive is in this academic year" : "Had a drive in an earlier academic year"}>
      {value === "new" ? "New" : "Existing"}
    </span>
  );
}
