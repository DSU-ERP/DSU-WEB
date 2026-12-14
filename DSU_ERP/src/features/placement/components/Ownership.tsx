"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Send, Undo2, X } from "lucide-react";
import { answerHandover, decideApproval, offerHandover, submitDrive, withdrawApproval } from "@/app/placement/approvals/actions";
import {
  APPROVAL_KIND,
  APPROVAL_STATUS,
  cohortLabel,
  eventText,
  shortDate,
  type ApprovalRow,
  type CompanyOwnership,
} from "@/features/placement/lib/ownership-types";

const FAILED = "That could not be saved. Check your connection and try again.";

/** The owner's decision on a publish request. Only the owner sees it. */
export function ApprovalDecision({ id, revision, kind }: { id: string; revision: number; kind: ApprovalRow["kind"] }) {
  const router = useRouter();
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const decide = async (decision: "approve" | "reject" | "changes") => {
    setError("");
    if (decision !== "approve" && !comment.trim()) return setError("Say why, so the officer knows what to do next.");
    setBusy(decision);
    try {
      const result = await decideApproval(id, decision, comment, revision);
      if (!result.ok) return setError(result.error);
      setDone(
        result.data.status === "approved"
          ? kind === "drive" ? "Approved. The drive is live for students." : "Approved. The change is live."
          : result.data.status === "superseded"
            ? "The details changed after this was sent, so nothing was published. The officer has been asked to send it again."
            : decision === "changes" ? "Sent back with your comment." : "Rejected. The officer has been told why.",
      );
      router.refresh();
    } catch {
      setError(FAILED);
    } finally {
      setBusy("");
    }
  };
  return (
    <section className="erp-panel cp-review" aria-labelledby="own-decide">
      <h2 id="own-decide">Your decision</h2>
      <p className="erp-muted">
        You own this company, so only you can decide. {kind === "drive" ? "Approving publishes the drive to its students." : "Approving applies exactly what is shown above."}
      </p>
      <label className="cp-inline-field">
        Comment (required to reject or ask for changes)
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} rows={3} />
      </label>
      {error && <p className="erp-form-error" role="alert">{error}</p>}
      {done && <p className="cp-success" role="status">{done}</p>}
      <div className="cp-decisions">
        <button type="button" className="erp-primary" disabled={!!busy || !!done} onClick={() => void decide("approve")}>
          <Check size={15} aria-hidden="true" />
          {busy === "approve" ? "Approving…" : kind === "drive" ? "Approve and publish" : "Approve"}
        </button>
        <button type="button" className="erp-secondary" disabled={!!busy || !!done} onClick={() => void decide("changes")}>
          <Undo2 size={15} aria-hidden="true" />
          {busy === "changes" ? "Sending…" : "Ask for changes"}
        </button>
        <button type="button" className="erp-secondary cp-danger" disabled={!!busy || !!done} onClick={() => void decide("reject")}>
          <X size={15} aria-hidden="true" />
          {busy === "reject" ? "Rejecting…" : "Reject"}
        </button>
      </div>
    </section>
  );
}

export function WithdrawApproval({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="own-inline">
      <button
        type="button"
        className="erp-secondary"
        disabled={busy}
        onClick={async () => {
          if (!window.confirm("Withdraw this request? The owner will no longer see it as waiting.")) return;
          setBusy(true);
          setError("");
          try {
            const result = await withdrawApproval(id);
            if (!result.ok) setError(result.error);
            else router.refresh();
          } catch {
            setError(FAILED);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Withdrawing…" : "Withdraw request"}
      </button>
      {error && <p className="erp-form-error" role="alert">{error}</p>}
    </div>
  );
}

/** On a drive page: an unpublished drive of a company someone else owns. */
export function SubmitDriveForApproval({ driveId, owner, pendingId }: { driveId: string; owner: string; pendingId: string | null }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (pendingId)
    return (
      <p className="own-note" role="status">
        Waiting for {owner} to approve. <Link href={`/placement/approvals/${pendingId}`}>See the request</Link>
      </p>
    );
  return (
    <section className="erp-panel own-submit" aria-labelledby="own-submit-title">
      <h2 id="own-submit-title">Needs {owner}&apos;s approval</h2>
      <p className="erp-muted">
        {owner} owns this company, so the drive goes live only when they approve it. They get a notification with its details.
      </p>
      <label className="cp-inline-field">
        Note for {owner} (optional)
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={2} placeholder="How this opportunity came in, anything they should check." />
      </label>
      {error && <p className="erp-form-error" role="alert">{error}</p>}
      <button
        type="button"
        className="erp-primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const result = await submitDrive(driveId, note);
            if (!result.ok) return setError(result.error);
            router.push(`/placement/approvals/${result.data.id}`);
          } catch {
            setError(FAILED);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Send size={15} aria-hidden="true" />
        {busy ? "Sending…" : `Submit for ${owner}'s approval`}
      </button>
    </section>
  );
}

function Handover({ data, officers }: { data: CompanyOwnership; officers: { id: string; name: string }[] }) {
  const router = useRouter();
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const run = async (key: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(key);
    setError("");
    try {
      const result = await fn();
      if (!result.ok) setError(result.error || FAILED);
      else router.refresh();
    } catch {
      setError(FAILED);
    } finally {
      setBusy("");
    }
  };
  const h = data.handover;
  if (h)
    return (
      <div className="own-handover">
        <p>
          <strong>{h.from.name}</strong> offered to hand this company over to <strong>{h.to.name}</strong> on {shortDate(h.createdAt)}.
          {h.note ? ` “${h.note}”` : ""}
        </p>
        {h.mineToAnswer && (
          <div className="cp-decisions">
            <button type="button" className="erp-primary" disabled={!!busy} onClick={() => void run("accept", () => answerHandover(h.id, "accept"))}>
              {busy === "accept" ? "Accepting…" : "Accept the hand-over"}
            </button>
            <button type="button" className="erp-secondary" disabled={!!busy} onClick={() => void run("decline", () => answerHandover(h.id, "decline"))}>
              Decline
            </button>
          </div>
        )}
        {h.mineToCancel && (
          <button type="button" className="erp-secondary" disabled={!!busy} onClick={() => void run("cancel", () => answerHandover(h.id, "cancel"))}>
            {busy === "cancel" ? "Cancelling…" : "Cancel the hand-over"}
          </button>
        )}
        {error && <p className="erp-form-error" role="alert">{error}</p>}
      </div>
    );
  if (!data.mine || !officers.length) return null;
  return (
    <details className="own-handover">
      <summary>Hand this company over</summary>
      <p className="erp-muted">
        Only if you are leaving or moving roles. The other officer must accept. The original acquisition credit stays with{" "}
        {data.leadOwner?.name}.
      </p>
      <label className="cp-inline-field">
        Hand over to
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Choose an officer</option>
          {officers.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
      </label>
      <label className="cp-inline-field">
        Note (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      </label>
      {error && <p className="erp-form-error" role="alert">{error}</p>}
      <button type="button" className="erp-secondary" disabled={!to || !!busy} onClick={() => void run("offer", () => offerHandover(data.companyId, to, note))}>
        {busy === "offer" ? "Sending…" : "Send hand-over request"}
      </button>
    </details>
  );
}

/** Company page: who owns it, since when, its history and open requests. */
export function OwnershipPanel({ data, officers }: { data: CompanyOwnership; officers: { id: string; name: string }[] }) {
  return (
    <section className="erp-panel own-panel" aria-labelledby="own-title">
      <h2 id="own-title">Ownership</h2>
      {data.owned ? (
        <>
          <dl className="own-facts">
            <div>
              <dt>Owner</dt>
              <dd>{data.mine ? `${data.owner?.name} (you)` : data.owner?.name}</dd>
            </div>
            <div>
              <dt>Acquired by</dt>
              <dd>{data.leadOwner?.name}</dd>
            </div>
            <div>
              <dt>Acquired on</dt>
              <dd>{shortDate(data.acquiredOn)}</dd>
            </div>
            <div>
              <dt>Season</dt>
              <dd>{cohortLabel(data.acquiredCohort)}</dd>
            </div>
          </dl>
          <p className="erp-muted">
            {data.mine
              ? "You approve every drive and change for this company. Credit for it stays with the officer who acquired it, in every season."
              : `Drives and changes for this company go live only when ${data.owner?.name} approves them. Save a drive unpublished, then submit it for approval from the drive page.`}
          </p>
          <Handover data={data} officers={officers} />
        </>
      ) : (
        <p className="erp-muted">
          No owner yet. The officer whose outreach first converts this company (marked converted, or its first drive in that season) becomes its
          permanent owner.
        </p>
      )}
      {data.seasons.length > 0 && (
        <>
          <h3>Seasons</h3>
          <ul className="own-seasons">
            {data.seasons.map((s) => (
              <li key={s.academicYear}>
                <strong>{s.academicYear}</strong> · {s.drives} drive{s.drives === 1 ? "" : "s"}
                {s.submitters?.length ? ` · brought by ${s.submitters.join(", ")}` : ""}
              </li>
            ))}
          </ul>
        </>
      )}
      {data.requests.length > 0 && (
        <>
          <h3>Requests</h3>
          <ApprovalItems rows={data.requests} compact />
        </>
      )}
      {data.history.length > 0 && (
        <>
          <h3>History</h3>
          <ol className="pf-history">
            {data.history.map((e) => (
              <li key={e.id}>
                <time dateTime={e.at}>{shortDate(e.at)}</time>
                <span>{eventText(e)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

export function ApprovalItems({ rows, compact = false }: { rows: ApprovalRow[]; compact?: boolean }) {
  return (
    <ul className="cp-request-list">
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`/placement/approvals/${r.id}`}>
            <div>
              {!compact && <span className="cp-request-company">{r.company}</span>}
              <strong>
                {r.kind === "drive_change" ? "Change to: " : ""}
                {r.title || APPROVAL_KIND[r.kind]}
              </strong>
              <span className="erp-muted">
                {[r.brief, `from ${r.requester.name}`, `owner ${r.owner.name}`].filter(Boolean).join(" · ")}
              </span>
            </div>
            <div className="cp-request-meta">
              <span className={`cp-status cp-status-${r.status}`}>{APPROVAL_STATUS[r.status]}</span>
              <small className="erp-muted">
                {r.status === "pending"
                  ? `Sent ${shortDate(r.createdAt)}${r.delayed ? ` · waiting ${Math.floor((r.waitingHours ?? 0) / 24)} days` : ""}`
                  : `Decided ${shortDate(r.decidedAt)}`}
              </small>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
