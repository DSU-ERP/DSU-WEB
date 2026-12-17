"use client";
import { useRef, useState } from "react";
import { FileText, RefreshCw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { shortlistRound } from "@/app/placement/company-actions";
import { usnsFrom, type RoundPlanRow, type ShortlistMatch } from "@/features/placement/lib/rounds";

// Leaving the others pending is the default: marking them failed is a decision the officer makes on purpose.
const REST = { keep: "Leave pending (record later)", fail: "Mark as not shortlisted", absent: "Mark as absent" } as const;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Paste or upload the company's shortlist for a round, check the match, then apply it.
export function ShortlistForm({ driveId, row, onClose }: { driveId: string; row: RoundPlanRow; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [rest, setRest] = useState<keyof typeof REST>("keep");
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
      const result = await shortlistRound(driveId, row.round, usns, rest, apply);
      if (!result.ok) return setError(result.error);
      if (apply) {
        setDone(`${row.name}: ${plural(result.data.pass.length, "student")} cleared${rest === "keep" ? "" : `, ${result.data.rest.length} ${rest === "fail" ? "not shortlisted" : "absent"}`}. Students have been notified.`);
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
    const content = await chosen.text();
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
        Shortlisted USNs for {row.name}
        <textarea rows={5} value={text} placeholder="Paste the company's list: one USN per line, or the whole sheet"
          onChange={(e) => { setText(e.target.value); setMatch(null); setCheckedUnknown(false); }} />
      </label>
      <div className="po-shortlist-file">
        <input ref={picker} id={`shortlist-file-${row.round}`} type="file" accept=".csv,.txt,text/csv,text/plain" className="po-visually-hidden"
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
            <FileText size={14} aria-hidden="true" /> Or upload a CSV or text file
          </label>
        )}
        {!file && text.trim() && (
          <button type="button" className="erp-secondary" disabled={busy} onClick={clear}>
            <X size={13} aria-hidden="true" /> Clear list
          </button>
        )}
      </div>
      <label>
        Students awaiting {row.name} who are not on the list
        <select value={rest} onChange={(e) => { setRest(e.target.value as keyof typeof REST); setMatch(null); setCheckedUnknown(false); }}>
          {Object.entries(REST).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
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
          <button type="button" className="erp-primary" disabled={busy || !usns.length} onClick={() => void run(false)}>
            {busy ? "Checking…" : "Check the list"}
          </button>
        ) : (
          <button type="button" className="erp-primary" disabled={busy || !match.pass.length || (match.unknown.length > 0 && rest !== "keep" && !checkedUnknown)}
            onClick={() => window.confirm(`Record ${row.name} results now? Every student affected is notified.`) && void run(true)}>
            {busy ? "Recording…" : "Record these results"}
          </button>
        )}
        <button type="button" className="erp-secondary" disabled={busy} onClick={onClose}>Close</button>
      </div>
      {error && <p className="erp-error" role="alert">{error}</p>}
    </div>
  );
}
