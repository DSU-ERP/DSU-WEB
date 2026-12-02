"use client";
import { useState } from "react";
import { Check, CircleAlert, Mail, Send, X } from "lucide-react";
import type { EmailSuggestion, ProfileLink } from "@/features/assistant/lib/protocol";

/**
 * Officer-only email to one student FRIDAY found. The model never sends mail:
 * the officer writes the message, the server records a draft against the
 * student's recorded address, and nothing is sent until the officer confirms
 * that exact draft. All three steps go through /placement/assistant-api, which
 * requires a placement officer session (students cannot reach it).
 */
type Proposal = { id: string; to: string; name: string; subject: string; body: string; canSend: boolean };

async function request(body: Record<string, unknown>) {
  const response = await fetch("/placement/assistant-api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, requestId: crypto.randomUUID() }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error("Your session expired. Sign in again.");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The request failed.");
  return result;
}

export function EmailDraft({
  student,
  draft,
  onClose,
}: {
  student: ProfileLink;
  /** Subject and message FRIDAY prepared; the officer can still edit both. */
  draft?: EmailSuggestion;
  onClose: () => void;
}) {
  const [subject, setSubject] = useState(draft?.subject ?? "Placement update");
  const [body, setBody] = useState(draft?.body ?? `Dear ${student.name},\n\n`);
  const [proposal, setProposal] = useState<Proposal>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  };
  const cancel = () =>
    proposal
      ? run(async () => {
          await request({ operation: "cancel", id: proposal.id });
          onClose();
        })
      : onClose();

  return (
    <section className="fr-email" aria-label={`Email ${student.name}`}>
      <header className="fr-email-head">
        <Mail size={16} aria-hidden="true" />
        <h3>
          Email {student.name} <span className="fr-profile-link-usn">{student.usn}</span>
        </h3>
        <button type="button" className="fr-btn fr-btn--small fr-email-close" onClick={cancel} disabled={busy} aria-label="Close email">
          <X size={15} aria-hidden="true" />
        </button>
      </header>

      {draft && !proposal && !sent && (
        <p className="fr-email-hint">
          Prepared by F.R.I.D.A.Y. from your request. Edit anything, then review. Nothing is sent until you confirm.
        </p>
      )}
      {sent ? (
        <p className="fr-notice" role="status">
          <Check size={15} aria-hidden="true" />
          {sent}
        </p>
      ) : !proposal ? (
        <form
          className="fr-email-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const result = await request({ operation: "draft", draft: { student_id: student.id, subject, body } });
              setProposal(result.proposal);
            });
          }}
        >
          <label>
            Subject
            <input required maxLength={180} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <label>
            Message
            <textarea required maxLength={10000} rows={7} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          <div className="fr-email-actions">
            <button className="fr-btn fr-btn--primary fr-btn--small" disabled={busy || !subject.trim() || !body.trim()}>
              Review draft
            </button>
            <button type="button" className="fr-btn fr-btn--outline fr-btn--small" onClick={onClose} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="fr-email-review">
          <p className="fr-email-to">
            To: {proposal.name} &lt;{proposal.to}&gt;
          </p>
          <p className="fr-email-subject">{proposal.subject}</p>
          <p className="fr-email-body">{proposal.body}</p>
          {!proposal.canSend && (
            <p className="fr-notice">
              <CircleAlert size={15} aria-hidden="true" />
              Email delivery is not configured on this server. Copy the draft instead.
            </p>
          )}
          <div className="fr-email-actions">
            <button
              type="button"
              className="fr-btn fr-btn--primary fr-btn--small"
              disabled={busy || !proposal.canSend}
              onClick={() =>
                run(async () => {
                  const result = await request({ operation: "confirm", id: proposal.id });
                  setSent(result.message || "Email sent.");
                })
              }
            >
              <Send size={14} aria-hidden="true" />
              Confirm and send
            </button>
            <button type="button" className="fr-btn fr-btn--outline fr-btn--small" onClick={cancel} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="fr-notice fr-notice--error" role="alert">
          <CircleAlert size={15} aria-hidden="true" />
          {error}
        </p>
      )}
    </section>
  );
}
