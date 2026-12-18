"use client";
import { useRef, useState } from "react";
import { FileText, RefreshCw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { readSheet, shortlistRound } from "@/app/placement/company-actions";
import { usnsFrom, type RoundPlanRow, type ShortlistMatch } from "@/features/placement/lib/rounds";

// Leaving the others pending is the default: marking them failed is a decision the officer makes on purpose.
const REST = { keep: "Leave pending (record later)", fail: "Mark as not shortlisted", absent: "Mark as absent" } as const;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const CHANNELS = { drive: "As set on this drive", both: "Dashboard and email", app: "Dashboard only", email: "Email only" } as const;

/**
 * Paste or upload the company's shortlist for a round, check the match, then
 * apply it. With `complete`, this completes the round: everyone else awaiting
 * it is marked not selected (told by the channel chosen here) and the next
 * round can then be scheduled.
 */
export function ShortlistForm({ driveId, row, onClose, complete = false }: { driveId: string; row: RoundPlanRow; onClose: () => void; complete?: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [restChoice, setRest] = useState<keyof typeof REST>("keep");
  const rest: keyof typeof REST = complete ? "fail" : restChoice;
  const [channel, setChannel] = useState<keyof typeof CHANNELS>("drive");
  // Completing a round where nobody passed must be said on purpose.
  const [nobody, setNobody] = useState(false);
  // USNs that match nobody may be typos for a student who would then be failed.
  const [checkedUnknown, setCheckedUnknown] = useState(false);
  const [match, setMatch] = useState<ShortlistMatch | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  // The uploaded file, shown with Replace and Remove; the list itself stays editable.
  const [file, setFile] = useState<{ name: string; usns: number } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const usns = usnsFrom(text);

  const run = async (apply: boolean) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await shortlistRound(driveId, row.round, usns, rest, apply, {
        complete,
        notifyVia: channel === "drive" ? undefined : channel,
      });
      if (!result.ok) return setError(result.error);
      if (apply) {
        setDone(`${row.name}: ${plural(result.data.pass.length, "student")} cleared${rest === "keep" ? "" : `, ${result.data.rest.length} ${rest === "fail" ? "not selected" : "absent"}`}. Students have been notified.${complete ? ` ${row.name} is complete.` : ""}`);
        router.refresh();
      } else setMatch(result.data);
    } catch {
      setError("The shortlist could not be checked. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const readFile = async (chosen: File | undefined) => {
    if (!chosen) return;
    if (chosen.size > 2_000_000) return setError("The file is larger than 2 MB. Paste the USN column instead.");
    let content: string;
    if (/\.xlsx$/i.test(chosen.name)) {
      // Excel is read by the backend; the USNs are then found in its cell text.
      const bytes = new Uint8Array(await chosen.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      setBusy(true);
      const sheet = await readSheet(chosen.name, btoa(binary)).finally(() => setBusy(false));
      if (!sheet.ok) return setError(sheet.error);
      content = sheet.data.text;
    } else if (/\.xls$/i.test(chosen.name)) {
      return setError("Old .xls files can't be read. Save the sheet as .xlsx or .csv and upload that.");
    } else content = await chosen.text();
    setError("");
    setText(content);
    setFile({ name: chosen.name, usns: usnsFrom(content).length });
    setMatch(null);
  };
  // Removing the file clears the list it filled, and the picker, so the same file can be chosen again.
  const clear = () => {
    setText("");
    setFile(null);
    setMatch(null);
    setError("");
    if (picker.current) picker.current.value = "";
  };

  if (done)
    return (
      <div className="po-shortlist">
        <p className="po-rounds-message" role="status">{done}</p>
        <button type="button" className="erp-secondary" onClick={onClose}>Close</button>
      </div>
    );
  return (
    <div className="po-shortlist">
      <label className="po-round-wide">
        {complete ? `USNs of students who passed ${row.name}` : `Shortlisted USNs for ${row.name}`}
        <textarea rows={5} value={text} placeholder="Paste the company's list: one USN per line, or the whole sheet"
          onChange={(e) => { setText(e.target.value); setMatch(null); setCheckedUnknown(false); }} />
      </label>
      <div className="po-shortlist-file">
        <input ref={picker} id={`shortlist-file-${row.round}`} type="file"
          accept=".csv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="po-visually-hidden"
          onChange={(e) => void readFile(e.target.files?.[0])} />
        {file ? (
          <div className="po-file-chip">
            <FileText size={15} aria-hidden="true" />
            <span><strong>{file.name}</strong> · {plural(file.usns, "USN")}</span>
            <button type="button" className="erp-secondary" disabled={busy} onClick={() => picker.current?.click()}>
              <RefreshCw size={13} aria-hidden="true" /> Replace file
            </button>
            <button type="button" className="erp-secondary po-file-remove" disabled={busy} onClick={clear}>
              <X size={13} aria-hidden="true" /> Remove file
            </button>
          </div>
        ) : (
          <label htmlFor={`shortlist-file-${row.round}`} className="erp-secondary po-file-pick">
            <FileText size={14} aria-hidden="true" /> Or upload an Excel (.xlsx) or CSV file
          </label>
        )}
        {!file && text.trim() && (
          <button type="button" className="erp-secondary" disabled={busy} onClick={clear}>
            <X size={13} aria-hidden="true" /> Clear list
          </button>
        )}
      </div>
      {complete ? (
        <>
          <p className="po-round-note">
            Everyone awaiting {row.name} who is not on this list is marked <strong>not selected</strong>, and {row.name} is marked
            complete so the next round can be scheduled.
          </p>
          <label>
            Tell the students not selected by
            <select value={channel} onChange={(e) => setChannel(e.target.value as keyof typeof CHANNELS)}>
              {Object.entries(CHANNELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {!usns.length && (
            <label className="po-checkbox">
              <input type="checkbox" checked={nobody} onChange={(e) => { setNobody(e.target.checked); setMatch(null); }} />
              Nobody passed {row.name}: mark all {plural(row.awaiting, "student")} awaiting it as not selected.
            </label>
          )}
        </>
      ) : (
        <label>
          Students awaiting {row.name} who are not on the list
          <select value={restChoice} onChange={(e) => { setRest(e.target.value as keyof typeof REST); setMatch(null); setCheckedUnknown(false); }}>
            {Object.entries(REST).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      )}
      <p className="po-round-note">{usns.length ? `${plural(usns.length, "USN")} found in the list.` : "No USNs found yet."}</p>
      {match && (
        <div className="po-shortlist-match" role="status">
          <p><strong>{plural(match.pass.length, "student")}</strong> on the list will be marked as cleared {row.name}.</p>
          {rest !== "keep" && (
            <p><strong>{plural(match.rest.length, "student")}</strong> awaiting this round {match.rest.length === 1 ? "is" : "are"} not on the list and will be marked {rest === "fail" ? "not shortlisted" : "absent"}.</p>
          )}
          {match.notAwaiting.length > 0 && (
            <p>Skipped, not awaiting this round: {match.notAwaiting.map((r) => `${r.usn} (${r.status})`).join(", ")}.</p>
          )}
          {match.unknown.length > 0 && <p>Not registered for this drive: {match.unknown.join(", ")}.</p>}
          {match.unknown.length > 0 && rest !== "keep" && (
            <label className="po-checkbox">
              <input type="checkbox" checked={checkedUnknown} onChange={(e) => setCheckedUnknown(e.target.checked)} />
              I checked the unmatched USNs above. None is a typo for a student who would otherwise be marked{" "}
              {rest === "fail" ? "not shortlisted" : "absent"}.
            </label>
          )}
        </div>
      )}
      <div className="po-round-actions">
        {!match ? (
          <button type="button" className="erp-primary" disabled={busy || (!usns.length && !(complete && nobody))} onClick={() => void run(false)}>
            {busy ? "Checking…" : "Check the list"}
          </button>
        ) : (
          <button type="button" className="erp-primary"
            disabled={busy || (!match.pass.length && !complete) || (match.unknown.length > 0 && rest !== "keep" && !checkedUnknown)}
            onClick={() => window.confirm(complete
              ? `Complete ${row.name}? ${plural(match.pass.length, "student")} go to the next round and ${plural(match.rest.length, "student")} are marked not selected. Every student affected is notified.`
              : `Record ${row.name} results now? Every student affected is notified.`) && void run(true)}>
            {busy ? "Recording…" : complete ? `Complete ${row.name}` : "Record these results"}
          </button>
        )}
        <button type="button" className="erp-secondary" disabled={busy} onClick={onClose}>Close</button>
      </div>
      {error && <p className="erp-error" role="alert">{error}</p>}
    </div>
  );
}
