"use client";
import { useState } from "react";
import type { Row } from "@/features/placement/lib/types";
import { number, text } from "@/features/placement/lib/types";
import { Table } from "./UI";
import { ChangeForm, DateInput } from "./Controls";
import { RemoveStudentButton } from "./RemoveStudentButton";
import {
  actionAllowed,
  campusToday,
  commonRound,
  registrationOpen,
  type CandidateAction,
} from "@/features/placement/lib/registration-actions";

const ACTIONS: { value: CandidateAction; label: string }[] = [
  { value: "interest.record", label: "Record invitation / interest" },
  { value: "registration.add", label: "Register candidates" },
  { value: "round.record", label: "Record round results" },
  { value: "registration.withdraw", label: "Withdraw candidates" },
  { value: "offer.create", label: "Create offers for selected candidates" },
  { value: "correct.result", label: "Correct: undo the last round result" },
  { value: "correct.reinstate", label: "Correct: reinstate withdrawn candidates" },
];

/** Why an action is not offered for the current selection. */
const BLOCKED: Record<CandidateAction, string> = {
  "interest.record": "Interest can only be recorded for eligible students while registration is open.",
  "registration.add": "Only eligible students who are not registered can be registered, and only while registration is open.",
  "round.record": "Round results can only be recorded for registered or in-progress candidates on a drive that is not cancelled.",
  "registration.withdraw": "Only registered, in-progress or selected candidates without an offer can be withdrawn.",
  "offer.create": "Offers can only be created for selected candidates (all rounds passed) on a drive that is not cancelled.",
  "correct.result": "A result can be undone only for candidates who are rejected, in progress or selected (without an offer) on a drive that is not cancelled.",
  "correct.reinstate": "Only withdrawn candidates can be reinstated, on a drive that is not cancelled.",
};

/**
 * The restriction column. A registered candidate who no longer meets the rules
 * (an equal or higher offer elsewhere, or tightened criteria) is flagged so the
 * officer can decide: the application is not closed automatically.
 */
function candidateNote(r: Row): string {
  const active = ["registered", "in-progress", "selected"].includes(String(r.status));
  if (!r.registration_id) return r.reason ? text(r.reason) : "Meets requirements";
  if (!active || !r.reason) return "Already registered";
  return r.reason === "Upward-only placement rule"
    ? "Registered, but holds an equal or higher offer: cannot receive an offer here"
    : `Registered, but no longer meets: ${text(r.reason)}`;
}

/** What a correction does, said before it is applied (the student is notified). */
function correctionNotice(action: CandidateAction, rows: Row[]) {
  const who = rows.length === 1 ? String(rows[0].name) : `${number(rows.length)} candidates`;
  if (action === "correct.result")
    return {
      title: `Undo the last round result for ${who}?`,
      body: (
        <>
          The latest recorded result is removed and {rows.length === 1 ? "they await" : "each awaits"} that round again.
          The change and your reason are kept in the drive history, and {rows.length === 1 ? "the student is" : "each student is"} notified
          in their dashboard and by email.
        </>
      ),
      yes: "Undo and notify",
    };
  return {
    title: `Reinstate ${who}?`,
    body: `${rows.length === 1 ? "The application returns" : "Each application returns"} to where it stood before the withdrawal. The change and your reason are kept in the drive history, and ${rows.length === 1 ? "the student is" : "each student is"} notified in their dashboard and by email.`,
    yes: "Reinstate and notify",
  };
}

// A date n days from today, India time (YYYY-MM-DD).
const replyDay = (n: number) => new Date(Date.now() + 5.5 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);

export function DriveCandidates({
  drive,
  rows,
  pagination,
  canRemove = false,
}: {
  drive: Row;
  rows: Row[];
  /** Page links, shown directly under the table. */
  pagination?: React.ReactNode;
  /** The officer who posted the drive, or the Chief: every student gets Remove. */
  canRemove?: boolean;
}) {
  const [selected, setSelected] = useState<string[]>([]),
    [action, setAction] = useState<CandidateAction>("interest.record");
  const chosen = rows.filter((r) => selected.includes(String(r.student_id)));
  const rounds = Array.isArray(drive.rounds) ? drive.rounds.map(String) : [];
  const all = rows.length > 0 && selected.length === rows.length;
  const today = campusToday();
  // Bulk changes are all-or-nothing, so an action is offered only when the
  // backend accepts it for every selected candidate.
  const allows = (value: CandidateAction) =>
    chosen.length > 0 && chosen.every((r) => actionAllowed(value, r, drive, today));
  const round = commonRound(chosen);
  const ready = allows(action) && (action !== "round.record" || (round !== null && round <= rounds.length));
  const open = registrationOpen(drive, today);
  return (
    <div className="po-cand">
      <div className="po-cand-bar">
        <button
          type="button"
          className="erp-secondary"
          onClick={() =>
            setSelected(all ? [] : rows.map((r) => String(r.student_id)))
          }
        >
          {all ? "Clear selection" : "Select this page"}
        </button>
        <span aria-live="polite">{number(chosen.length)} selected</span>
      </div>
      <div className="po-cand-table">
      <Table
        caption="Drive candidate pool"
        rows={rows}
        columns={[
          {
            key: "selection",
            title: "Select",
            render: (r) => (
              <input
                type="checkbox"
                aria-label={`Select ${r.name}`}
                checked={selected.includes(String(r.student_id))}
                onChange={(e) =>
                  setSelected((old) =>
                    e.target.checked
                      ? [...old, String(r.student_id)]
                      : old.filter((id) => id !== String(r.student_id)),
                  )
                }
              />
            ),
          },
          {
            key: "usn",
            title: "USN",
            link: (r) => `/placement/students/${r.student_id}`,
          },
          { key: "name" },
          { key: "department" },
          { key: "cgpa", title: "CGPA", numeric: true },
          { key: "backlogs", numeric: true },
          { key: "interest" },
          {
            key: "current_round",
            render: (r) =>
              r.status === "selected" || r.status === "placed"
                ? "All rounds passed"
                : rounds[Number(r.current_round) - 1] || "Not registered",
          },
          {
            key: "reason",
            title: "Selection restrictions",
            render: (r) => candidateNote(r),
          },
          ...(canRemove
            ? [{
                key: "remove",
                title: "Actions",
                render: (r: Row) => (
                  <RemoveStudentButton studentId={String(r.student_id)} driveId={String(drive.id)}
                    name={String(r.name ?? r.usn ?? "this student")} status={String(r.status ?? "")}
                    applied={!!r.registration_id} interested={String(r.interest ?? "") === "interested"} />
                ),
              }]
            : []),
        ]}
      />
      </div>
      {pagination}
      <div className="po-bulk">
        <section className="po-bulk-card" aria-labelledby="po-bulk-selected">
          <header>
            <h3 id="po-bulk-selected">Act on selected candidates</h3>
            <span className="po-bulk-count">{number(chosen.length)} selected</span>
          </header>
          <label className="po-bulk-field">
            Action
            <select
              aria-label="Action"
              value={action}
              onChange={(e) => setAction(e.target.value as CandidateAction)}
            >
              {ACTIONS.map((a) => (
                <option
                  key={a.value}
                  value={a.value}
                  disabled={chosen.length > 0 && !allows(a.value)}
                >
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          {ready ? (
            <ChangeForm
              key={action}
              action={action}
              base={{
                drive_id: drive.id,
                student_ids: chosen.map((r) => r.student_id),
                registration_ids: chosen
                  .filter((r) => r.registration_id)
                  .map((r) => r.registration_id),
              }}
              submit={
                action === "round.record"
                  ? "Apply result to selection"
                  : action.startsWith("correct.")
                    ? "Apply correction"
                    : "Apply to selection"
              }
              confirm={
                action === "registration.add"
                  ? {
                      title: chosen.length === 1 ? `Register ${chosen[0].name}?` : `Register ${number(chosen.length)} students?`,
                      body:
                        chosen.length === 1
                          ? `${chosen[0].name} will be registered for this drive and notified in their dashboard and by email.`
                          : `The ${number(chosen.length)} selected students will be registered for this drive. Each is notified in their dashboard and by email.`,
                      yes: "Register and notify",
                    }
                  : action.startsWith("correct.")
                    ? correctionNotice(action, chosen)
                    : undefined
              }
            >
              {action === "interest.record" && (
                <label>
                  Recorded response
                  <select name="state">
                    <option value="invited">Invited</option>
                    <option value="interested">Interested</option>
                    <option value="not-interested">Not Interested</option>
                  </select>
                </label>
              )}
              {action === "registration.add" && (
                <label className="po-checkbox">
                  <input name="override_interest" type="checkbox" />
                  Confirm registration without a recorded Interested response
                </label>
              )}
              {action === "round.record" && (
                <>
                  <label>
                    Round
                    {/* The backend records only the round the candidates are awaiting. */}
                    <select name="round">
                      {round !== null && (
                        <option value={round}>
                          {round}. {rounds[round - 1]}
                        </option>
                      )}
                    </select>
                  </label>
                  <label>
                    Result
                    <select name="result">
                      <option value="pass">Pass All selected</option>
                      <option value="fail">Fail All selected</option>
                      <option value="absent">Absent</option>
                    </select>
                  </label>
                  <label>
                    Remarks
                    <textarea name="remarks" maxLength={2000} />
                  </label>
                </>
              )}
              {action === "offer.create" && (
                <label>
                  Offered package (LPA)
                  <input
                    name="package_lpa"
                    type="number"
                    min="0"
                    max="10000"
                    step="any"
                    defaultValue={String(drive.package_lpa)}
                    required
                  />
                </label>
              )}
              {action === "offer.create" && (
                <label>
                  Student replies by
                  <DateInput name="respond_by" min={replyDay(0)} max={replyDay(60)} defaultValue={replyDay(7)} required />
                  <small className="po-note">The student accepts or declines in the app before this date; an unanswered offer expires.</small>
                </label>
              )}
              {action.startsWith("correct.") && (
                <label>
                  Reason for the correction
                  <textarea
                    name="reason"
                    required
                    minLength={5}
                    maxLength={500}
                    placeholder="For example: the company's sheet listed the wrong USN"
                  />
                </label>
              )}
              <p className="po-note">
                Select one student for an individual update. Bulk changes
                succeed together or make no changes if any selection is invalid.
              </p>
            </ChangeForm>
          ) : (
            <p className="po-note po-bulk-hint">
              {!chosen.length
                ? "Select candidates first. Round, withdrawal and offer actions require every selected candidate to be registered."
                : !allows(action)
                  ? BLOCKED[action]
                  : "The selected candidates are awaiting different rounds. Select candidates awaiting the same round."}
            </p>
          )}
        </section>
        <section className="po-bulk-card" aria-labelledby="po-bulk-interested">
          <header>
            <h3 id="po-bulk-interested">Register all interested</h3>
          </header>
          <p className="po-note po-bulk-hint">
            Registers every eligible student who marked Interested and is not
            registered yet, across all pages. Each is notified in their
            dashboard and by email. Other candidates stay unchanged.
          </p>
          {open ? (
            <ChangeForm
              action="registration.interested"
              base={{ drive_id: drive.id }}
              submit="Register interested students"
              confirm={{
                title: "Register all interested students?",
                body: "Every eligible student who marked Interested and is not registered yet will be registered for this drive and notified in their dashboard and by email.",
                yes: "Register and notify",
              }}
            />
          ) : (
            <p className="po-note po-bulk-hint">Registration is closed for this drive.</p>
          )}
        </section>
      </div>
    </div>
  );
}
