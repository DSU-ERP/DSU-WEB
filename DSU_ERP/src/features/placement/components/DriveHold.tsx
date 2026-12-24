import { ChangeForm } from "./Controls";
import { formatDateTime } from "@/shared/dates/format";
import { text, type Row } from "@/features/placement/lib/types";

/**
 * Pauses a running drive, or resumes it. While on hold, students still see the
 * drive but cannot apply, and no round can be scheduled or recorded (the
 * database enforces this). Applicants are told both times.
 */
export function DriveHold({ drive, hold, canChange }: { drive: Row; hold: Row | null; canChange: boolean }) {
  const base = { id: drive.id, revision: drive.revision };
  if (drive.held_at)
    return (
      <section className="erp-panel po-hold" aria-labelledby="hold-heading">
        <h2 id="hold-heading">This drive is on hold</h2>
        <p>
          Since {formatDateTime(drive.held_at)}
          {hold?.by ? `, by ${text(hold.by)}` : ""}. Students see it marked On hold and cannot apply. Rounds cannot be
          scheduled or recorded, and offers cannot be made or answered, until it resumes.
        </p>
        {hold?.reason ? <p className="erp-muted">Reason (officers only): {text(hold.reason)}</p> : null}
        {canChange && (
          <ChangeForm
            action="drive.resume"
            base={base}
            submit="Resume drive"
            confirm={{ title: "Resume this drive?", body: "Applicants are told the drive has resumed, and students can apply again until the registration deadline. Open offers get the days on hold added to their reply-by date.", yes: "Resume and notify" }}
          />
        )}
      </section>
    );
  if (!canChange) return null;
  return (
    <details className="erp-panel po-hold">
      <summary>Put this drive on hold</summary>
      <p className="erp-muted">
        Students still see the drive, marked On hold, but cannot apply. Rounds cannot be scheduled or recorded until you
        resume it. Results already recorded stay as they are. Open offers wait: students cannot answer them, none expires, and
        the days on hold are added to each reply-by date.
      </p>
      <ChangeForm
        action="drive.hold"
        base={base}
        submit="Put on hold"
        confirm={{ title: "Put this drive on hold?", body: "Every student still in this drive, or with an unanswered offer from it, is told in their dashboard and by email.", yes: "Put on hold and notify" }}
      >
        <label>
          Reason · optional, seen only by officers
          <textarea name="reason" maxLength={500} />
        </label>
      </ChangeForm>
    </details>
  );
}
