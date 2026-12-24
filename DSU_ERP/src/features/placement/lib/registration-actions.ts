/**
 * Which officer actions the backend accepts for a drive candidate, so the
 * drive screens only offer what will succeed. Mirrors the database rules:
 *
 *   registered  -> in-progress | selected | rejected | withdrawn  (round results, withdraw)
 *   in-progress -> in-progress | selected | rejected | withdrawn  (round results, withdraw)
 *   selected    -> placed (offer created) | withdrawn
 *   placed      -> selected only automatically, when its offer is declined or revoked
 *   rejected, withdrawn: final in the normal flow
 *
 * Corrections (with a written reason; the student is notified):
 *   correct.result     undo the latest round result: rejected | selected | in-progress -> awaiting that round again
 *   correct.reinstate  withdrawn -> where the candidate was (not when a released offer closed it)
 *
 * Withdraw is allowed from registered, in-progress or selected (a selected
 * registration has no active offer: creating one moves it to placed), and is
 * the one change still allowed on a cancelled drive. Interest and
 * registration need the drive open for registration.
 *
 * Offers: offered -> accepted | declined | revoked; accepted -> revoked;
 * released -> offered (correct.offer); an unanswered offer's package can be corrected.
 */
export type CandidateAction =
  | "interest.record"
  | "registration.add"
  | "round.record"
  | "registration.withdraw"
  | "offer.create"
  | "correct.result"
  | "correct.reinstate";

export type CandidateRow = {
  registration_id?: unknown;
  status?: unknown;
  eligible?: unknown;
  current_round?: unknown;
};

export type DriveState = { status?: unknown; registration_deadline?: unknown; held_at?: unknown };

/** Today's date in campus time (YYYY-MM-DD), as the database compares it. */
export function campusToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

/** Registration (and recording interest) is open: upcoming/ongoing, not on hold and before the deadline. */
export function registrationOpen(drive: DriveState, today: string): boolean {
  if (drive.status !== "upcoming" && drive.status !== "ongoing") return false;
  if (drive.held_at) return false;
  const deadline = typeof drive.registration_deadline === "string" ? drive.registration_deadline.slice(0, 10) : "";
  return !deadline || deadline >= today;
}

export function actionAllowed(action: CandidateAction, row: CandidateRow, drive: DriveState, today: string): boolean {
  const registered = !!row.registration_id;
  const status = typeof row.status === "string" ? row.status : "";
  const cancelled = drive.status === "cancelled";
  switch (action) {
    case "interest.record":
      return registrationOpen(drive, today) && row.eligible === true;
    case "registration.add":
      return registrationOpen(drive, today) && row.eligible === true && !registered;
    case "round.record":
      return !cancelled && !drive.held_at && registered && (status === "registered" || status === "in-progress");
    case "registration.withdraw":
      return registered && (status === "registered" || status === "in-progress" || status === "selected");
    case "offer.create":
      return !cancelled && registered && status === "selected";
    case "correct.result":
      return !cancelled && registered && (status === "rejected" || status === "selected" || status === "in-progress");
    case "correct.reinstate":
      return !cancelled && registered && status === "withdrawn";
  }
}

/**
 * The round every selected candidate is awaiting, or null when they differ
 * (the backend records a round only for candidates whose current round it is).
 */
export function commonRound(rows: CandidateRow[]): number | null {
  const rounds = new Set(rows.map((row) => Number(row.current_round)));
  if (rounds.size !== 1) return null;
  const [round] = rounds;
  return Number.isInteger(round) && round >= 1 ? round : null;
}

/** Decisions an officer may record on an offer in this status. */
export function offerDecisions(status: unknown): string[] {
  if (status === "offered") return ["accepted", "declined", "revoked"];
  if (status === "accepted") return ["revoked"];
  return [];
}
