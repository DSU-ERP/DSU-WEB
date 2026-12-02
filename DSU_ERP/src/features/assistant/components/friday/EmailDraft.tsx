"use client";
import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Mail, PenLine, Send, Sparkles, X } from "lucide-react";
import type { EmailSuggestion, ProfileLink } from "@/features/assistant/lib/protocol";

/**
 * Officer-only email to one student FRIDAY found. The model never sends mail.
 *
 * With a FRIDAY-prepared draft the panel opens ready to approve: the server
 * records the draft against the student's recorded address and shows it; the
 * officer approves (sends), asks FRIDAY to refine it, or edits it by hand.
 * Without a draft the officer writes it. Every step goes through
 * /placement/assistant-api, which requires a placement officer session.
 */
type Proposal = { id: string; to: string; name: string; subject: string; body: string; canSend: boolean };
type Mode = "review" | "edit" | "refine";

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
  onRefine,
}: {
  student: ProfileLink;
  /** Subject and message FRIDAY prepared from the officer's request. */
  draft?: EmailSuggestion;
  onClose: () => void;
  /** Ask FRIDAY to rewrite the draft; the refined draft reopens the panel. */
  onRefine?: (instruction: string, current: { subject: string; body: string }) => void;
}) {
  const [mode, setMode] = useState<Mode>(draft ? "review" : "edit");
  const [subject, setSubject] = useState(draft?.subject ?? "Placement update");
  const [body, setBody] = useState(draft?.body ?? `Dear ${student.name},\n\n`);
  const [instruction, setInstruction] = useState("");
  const [proposal, setProposal] = useState<Proposal>();
  const [busy, setBusy] = useState(!!draft);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const started = useRef(false);
  const root = useRef<HTMLElement>(null);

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
  const propose = (s: string, b: string) =>
    run(async () => {
      const result = await request({ operation: "draft", draft: { student_id: student.id, subject: s, body: b } });
      setProposal(result.proposal);
      setMode("review");
    });
  // Drop a recorded draft that will not be sent (edited, refined or closed).
  const discard = async () => {
    if (!proposal || sent) return;
    const id = proposal.id;
    setProposal(undefined);
    await request({ operation: "cancel", id }).catch(() => {});
  };

  // Bring the panel (and its Approve button) into view when it opens.
  useEffect(() => {
    root.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [proposal, mode]);

  // A FRIDAY draft is recorded straight away, so it can be approved in one click.
  useEffect(() => {
    if (!draft || started.current) return;
    started.current = true;
    void propose(draft.subject, draft.body);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = async () => {
    await discard();
    onClose();
  };

  return (
    <section ref={root} className="fr-email" aria-label={`Email ${student.name}`}>
      <header className="fr-email-head">
        <Mail size={16} aria-hidden="true" />
        <h3>
          Email {student.name} <span className="fr-profile-link-usn">{student.usn}</span>
        </h3>
        <button type="button" className="fr-btn fr-btn--small fr-email-close" onClick={() => void close()} disabled={busy && !sent} aria-label="Close email">
          <X size={15} aria-hidden="true" />
        </button>
      </header>

      {sent ? (
        <p className="fr-notice" role="status">
          <Check size={15} aria-hidden="true" />
          {sent}
        </p>
      ) : mode === "review" ? (
        <div className="fr-email-review" aria-busy={busy}>
          {draft && <p className="fr-email-hint">Written by F.R.I.D.A.Y. from your request. Check it, then approve to send.</p>}
          {proposal ? (
            <>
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
                      setSent(`${result.message || "Email sent."} To: ${proposal.to}`);
                      // The draft is used up: closing the panel must not try to cancel it.
                      setProposal(undefined);
                    })
                  }
                >
                  <Send size={14} aria-hidden="true" />
                  Approve and send
                </button>
                {onRefine && (
                  <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => setMode("refine")}>
                    <Sparkles size={14} aria-hidden="true" />
                    Refine with F.R.I.D.A.Y.
                  </button>
                )}
                <button
                  type="button"
                  className="fr-btn fr-btn--outline fr-btn--small"
                  disabled={busy}
                  onClick={() => {
                    setSubject(proposal.subject);
                    setBody(proposal.body);
                    setMode("edit");
                  }}
                >
                  <PenLine size={14} aria-hidden="true" />
                  Edit myself
                </button>
                <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => void close()}>
                  Cancel
                </button>
              </div>
            </>
          ) : error ? (
            <div className="fr-email-actions">
              <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => setMode("edit")}>
                <PenLine size={14} aria-hidden="true" />
                Edit myself
              </button>
              <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => void close()}>
                Cancel
              </button>
            </div>
          ) : (
            <p className="fr-email-hint">Preparing the email…</p>
          )}
        </div>
      ) : mode === "refine" ? (
        <form
          className="fr-email-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!instruction.trim() || !onRefine) return;
            const current = { subject: proposal?.subject ?? subject, body: proposal?.body ?? body };
            void discard().then(() => onRefine(instruction, current));
          }}
        >
          <label>
            How should F.R.I.D.A.Y. change it?
            <textarea
              required
              autoFocus
              maxLength={300}
              rows={3}
              placeholder="For example: make it more formal, mention the session is at 10 AM in the seminar hall, keep it shorter"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
            />
          </label>
          <div className="fr-email-actions">
            <button className="fr-btn fr-btn--primary fr-btn--small" disabled={busy || !instruction.trim()}>
              <Sparkles size={14} aria-hidden="true" />
              Refine
            </button>
            <button type="button" className="fr-btn fr-btn--outline fr-btn--small" onClick={() => setMode("review")} disabled={busy}>
              Back
            </button>
          </div>
        </form>
      ) : (
        <form
          className="fr-email-form"
          onSubmit={(e) => {
            e.preventDefault();
            void discard().then(() => propose(subject, body));
          }}
        >
          <label>
            Subject
            <input required maxLength={180} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <label>
            Message
            <textarea required maxLength={10000} rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          <div className="fr-email-actions">
            <button className="fr-btn fr-btn--primary fr-btn--small" disabled={busy || !subject.trim() || !body.trim()}>
              Review draft
            </button>
            <button type="button" className="fr-btn fr-btn--outline fr-btn--small" onClick={() => void close()} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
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
