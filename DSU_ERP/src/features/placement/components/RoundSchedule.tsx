"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckCircle2, MapPin, Video } from "lucide-react";
import { completeRound, scheduleRound, selectRegisteredForRound1 } from "@/app/placement/company-actions";
import { DateField } from "@/shared/dates/DateField";
import { ShortlistForm } from "./ShortlistForm";
import { formFor, roundFormProblems, scheduleBody, type RoundForm, type RoundPlanRow } from "@/features/placement/lib/rounds";

const FAILED = "The change could not be saved. Check your connection and try again.";
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Each round of the drive: its schedule, who is waiting for it and how it went.
// Saving tells the students awaiting the round and puts it in their calendar.
export function RoundSchedulePanel({ driveId, rounds, closed }: { driveId: string; rounds: RoundPlanRow[]; closed: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<number | null>(null);
  const [listing, setListing] = useState<number | null>(null);
  // "Complete round": the shortlist form in its completing mode.
  const [completing, setCompleting] = useState(false);
  // Round 1 extra: tell eligible students who have not applied.
  const [notifyUnapplied, setNotifyUnapplied] = useState(false);
  const [form, setForm] = useState<RoundForm>(formFor(null));
  const [problems, setProblems] = useState<ReturnType<typeof roundFormProblems>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const open = (row: RoundPlanRow) => {
    setListing(null);
    setEditing(row.round);
    setForm(formFor(row.schedule));
    setProblems({});
    setError("");
    setMessage("");
  };
  const set = <K extends keyof RoundForm>(key: K, value: RoundForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setProblems((current) => ({ ...current, [key]: undefined }));
  };
  const run = async (row: RoundPlanRow, body: Parameters<typeof scheduleRound>[2], done: (notified: number, toldUnapplied: number) => string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await scheduleRound(driveId, row.round, body);
      if (!result.ok) return setError(result.error);
      setMessage(done(result.data.notified, result.data.told_unapplied ?? 0));
      setEditing(null);
      router.refresh();
    } catch {
      setError(FAILED);
    } finally {
      setBusy(false);
    }
  };
  const save = (row: RoundPlanRow) => {
    const found = roundFormProblems(form);
    setProblems(found);
    if (Object.keys(found).length) return setError("Fix the highlighted fields.");
    const extras = row.round === 1 && !row.schedule
      ? { notify_unapplied: notifyUnapplied }
      : {};
    void run(row, { ...scheduleBody(form, row.schedule?.revision), ...extras }, (n, told) =>
      `${row.name} ${row.schedule ? "updated" : "scheduled"}. ${n ? `${plural(n, "student")} awaiting it ${n === 1 ? "was" : "were"} notified.` : "Nobody is awaiting this round yet; students who reach it will be told."}` +
      (told ? ` ${plural(told, "eligible student")} who had not applied ${told === 1 ? "was" : "were"} told about the drive.` : ""));
  };
  // Round 1: every registered student is selected to take it, and told.
  const selectRegistered = async (row: RoundPlanRow) => {
    const n = row.registeredWaiting ?? 0;
    if (busy || !window.confirm(`Select all ${plural(n, "registered student")} for ${row.name}? Each is told they are selected${row.schedule ? ", with the date and venue" : ""}.`)) return;
    setBusy(true);
    setError("");
    try {
      const result = await selectRegisteredForRound1(driveId);
      if (!result.ok) return setError(result.error);
      setMessage(`${plural(result.data.selected, "student")} selected for ${row.name} and told.`);
      router.refresh();
    } catch {
      setError(FAILED);
    } finally {
      setBusy(false);
    }
  };
  // Every student who reached the round already has a result: just mark it complete.
  const markComplete = async (row: RoundPlanRow) => {
    if (busy || !window.confirm(`Mark ${row.name} complete? The next round can then be scheduled.`)) return;
    setBusy(true);
    setError("");
    try {
      const result = await completeRound(driveId, row.round);
      if (!result.ok) return setError(result.error);
      setMessage(result.data.closed ? `${row.name} is complete. Nobody passed it, so the drive is now closed.` : `${row.name} is complete.`);
      router.refresh();
    } catch {
      setError(FAILED);
    } finally {
      setBusy(false);
    }
  };
  const cancel = (row: RoundPlanRow) => {
    if (!row.schedule) return;
    if (!window.confirm(`Cancel the ${row.name} schedule? ${plural(row.awaiting, "student")} awaiting it will be told.`)) return;
    void run(row, { cancel: true, revision: row.schedule.revision }, (n) => `${row.name} schedule cancelled. ${plural(n, "student")} notified.`);
  };
  const error_ = (key: keyof RoundForm) =>
    problems[key] ? <span className="po-field-error" id={`round-${key}-error`}>{problems[key]}</span> : null;

  return (
    <section className="erp-panel po-rounds" aria-labelledby="po-rounds-title">
      <div className="erp-section-heading">
        <h2 id="po-rounds-title">Rounds and schedule</h2>
      </div>
      {message && <p className="po-rounds-message" role="status">{message}</p>}
      {/* The rounds in order, left to right: a queue students move along. */}
      <ol className="po-rounds-list" aria-label="Selection rounds in order">
        {rounds.map((row) => (
          <li key={row.round} className="po-round" data-scheduled={row.schedule ? "yes" : "no"}
            data-active={editing === row.round || listing === row.round || undefined}>
            <div className="po-round-head">
              <span className="po-round-number" aria-hidden="true">{row.round}</span>
              <div className="po-round-title">
                <strong>{row.name}</strong>
                {row.completed && (
                  <span className="po-round-done"><CheckCircle2 size={13} aria-hidden="true" /> Complete</span>
                )}
                <span className="po-round-counts">
                  {plural(row.awaiting, "student")} awaiting · {row.cleared} cleared · {row.notCleared} not cleared
                  {row.absent ? ` · ${row.absent} absent` : ""}
                </span>
              </div>
            </div>
            <p className="po-round-slot">
              {row.schedule ? (
                <>
                  {row.schedule.mode === "online" ? <Video size={15} aria-hidden="true" /> : <MapPin size={15} aria-hidden="true" />}
                  {row.schedule.text}
                </>
              ) : (
                <><CalendarClock size={15} aria-hidden="true" />Not scheduled yet</>
              )}
            </p>
            {!closed && (() => {
              // Older backends send none of these: nothing is blocked then.
              const draft = row.published === false;
              const blocked = !row.schedule && (draft || row.previousComplete === false);
              const previous = rounds.find((r) => r.round === row.round - 1);
              return (
                <>
                  <div className="po-round-buttons">
                    <button type="button" className="erp-secondary" aria-pressed={editing === row.round} disabled={blocked}
                      onClick={() => (editing === row.round ? setEditing(null) : open(row))}>
                      {row.schedule ? "Edit schedule" : "Schedule"}
                    </button>
                    {row.round === 1 && !!row.registeredWaiting && !row.completed && (
                      <button type="button" className="erp-primary" disabled={busy || draft} onClick={() => void selectRegistered(row)}>
                        Select all registered students ({row.registeredWaiting})
                      </button>
                    )}
                    {row.awaiting > 0 && !row.completed && row.previousComplete !== false && (
                      <button type="button" className="erp-primary" aria-pressed={listing === row.round && completing}
                        onClick={() => { setEditing(null); setCompleting(true); setListing(listing === row.round && completing ? null : row.round); setMessage(""); }}>
                        Complete round
                      </button>
                    )}
                    {row.awaiting > 0 && (
                      <button type="button" className="erp-secondary" aria-pressed={listing === row.round && !completing}
                        onClick={() => { setEditing(null); setCompleting(false); setListing(listing === row.round && !completing ? null : row.round); setMessage(""); }}>
                        Upload shortlist
                      </button>
                    )}
                    {row.completed === false && row.awaiting === 0 && row.cleared + row.notCleared + row.absent > 0 && row.previousComplete !== false && (
                      <button type="button" className="erp-secondary" disabled={busy} onClick={() => void markComplete(row)}>
                        Mark complete
                      </button>
                    )}
                  </div>
                  {row.round === 1 && !!row.registeredSelected && (
                    <p className="po-round-blocked">
                      {plural(row.registeredSelected, "registered student")} selected for {row.name}
                      {row.registeredWaiting ? `; ${row.registeredWaiting} registered since` : ""}.
                    </p>
                  )}
                  {blocked && (
                    <p className="po-round-blocked">
                      {draft ? "Publish the drive to schedule rounds." : `Complete ${previous?.name ?? "the previous round"} first.`}
                    </p>
                  )}
                </>
              );
            })()}
          </li>
        ))}
      </ol>
      {/* The round being worked on opens full width under the queue. */}
      {rounds.filter((row) => row.round === editing || row.round === listing).map((row) => (
        <div key={row.round} className="po-round-workspace" aria-labelledby={`po-round-workspace-${row.round}`}>
          <h3 id={`po-round-workspace-${row.round}`}>
            Round {row.round} · {row.name}: {editing === row.round ? (row.schedule ? "edit schedule" : "schedule") : completing ? "complete the round" : "shortlist"}
          </h3>
          {listing === row.round && (
            <ShortlistForm key={completing ? "complete" : "shortlist"} driveId={driveId} row={row} complete={completing} onClose={() => setListing(null)} />
          )}
          {editing === row.round && (
          <form
            className="po-round-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              save(row);
            }}
          >
            <label>
              Date
              <DateField value={form.date} onValueChange={(v) => set("date", v)}
                aria-invalid={!!problems.date} aria-describedby={problems.date ? "round-date-error" : undefined} />
              {error_("date")}
            </label>
            <label>
              Starts
              <input type="time" value={form.start} onChange={(e) => set("start", e.target.value)}
                aria-invalid={!!problems.start} aria-describedby={problems.start ? "round-start-error" : undefined} />
              {error_("start")}
            </label>
            <label>
              Ends
              <input type="time" value={form.end} onChange={(e) => set("end", e.target.value)}
                aria-invalid={!!problems.end} aria-describedby={problems.end ? "round-end-error" : undefined} />
              {error_("end")}
            </label>
            <fieldset className="po-round-mode">
              <legend>Where</legend>
              {(["on-campus", "online"] as const).map((mode) => (
                <label key={mode}>
                  <input type="radio" name={`mode-${row.round}`} checked={form.mode === mode} onChange={() => set("mode", mode)} />
                  {mode === "on-campus" ? "On campus" : "Online"}
                </label>
              ))}
            </fieldset>
            {form.mode === "on-campus" ? (
              <label className="po-round-wide">
                Venue
                <input value={form.venue} maxLength={300} placeholder="Block, floor and room" onChange={(e) => set("venue", e.target.value)}
                  aria-invalid={!!problems.venue} aria-describedby={problems.venue ? "round-venue-error" : undefined} />
                {error_("venue")}
              </label>
            ) : (
              <label className="po-round-wide">
                Meeting link
                <input type="url" value={form.meeting_link} maxLength={500} placeholder="https://" onChange={(e) => set("meeting_link", e.target.value)}
                  aria-invalid={!!problems.meeting_link} aria-describedby={problems.meeting_link ? "round-meeting_link-error" : undefined} />
                {error_("meeting_link")}
              </label>
            )}
            <label className="po-round-wide">
              Instructions for students <small>(optional)</small>
              <textarea rows={3} value={form.instructions} maxLength={2000} placeholder="What to bring, reporting time, dress code"
                onChange={(e) => set("instructions", e.target.value)} />
              {error_("instructions")}
            </label>
            {row.round === 1 && !row.schedule && (
              <fieldset className="po-round-wide po-round-extras">
                <legend>When you schedule {row.name}</legend>
                <label className="po-checkbox">
                  <input type="checkbox" checked={notifyUnapplied} onChange={(e) => setNotifyUnapplied(e.target.checked)} />
                  Also tell eligible students who have not applied
                  {row.eligibleUnapplied !== undefined ? ` (${plural(row.eligibleUnapplied, "student")})` : ""} that they were eligible,
                  with the drive date and the {row.name} details, and that they can still apply while registration is open.
                </label>
              </fieldset>
            )}
            <p className="po-round-note po-round-wide">
              {row.awaiting
                ? `${plural(row.awaiting, "student")} awaiting this round will be notified and get it in their calendar.`
                : "Nobody is awaiting this round yet. Students are told when they clear the previous round."}
            </p>
            <div className="po-round-actions po-round-wide">
              <button type="submit" className="erp-primary" disabled={busy}>{busy ? "Saving…" : row.schedule ? "Save changes" : "Schedule round"}</button>
              <button type="button" className="erp-secondary" disabled={busy} onClick={() => setEditing(null)}>Close</button>
              {row.schedule && (
                <button type="button" className="erp-danger-link" disabled={busy} onClick={() => cancel(row)}>Cancel this schedule</button>
              )}
            </div>
          </form>
          )}
        </div>
      ))}
      {error && <p className="erp-error" role="alert">{error}</p>}
    </section>
  );
}
