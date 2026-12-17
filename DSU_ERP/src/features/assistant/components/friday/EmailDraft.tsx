"use client";
import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Mail, PenLine, Send, Sparkles, X } from "lucide-react";
import type { EmailSuggestion, ProfileLink } from "@/features/assistant/lib/protocol";
import { confirmFailure } from "@/features/assistant/lib/email-draft";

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

/** `status` is 0 when no response arrived (timeout or dropped connection). */
class RequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request(body: Record<string, unknown>, keepalive = false) {
  let response: Response;
  try {
    response = await fetch("/placement/assistant-api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, requestId: crypto.randomUUID() }),
      signal: keepalive ? undefined : AbortSignal.timeout(60000),
      keepalive,
    });
  } catch {
    throw new RequestError("The request did not complete. Check your connection.", 0);
  }
  // An HTML page is the sign-in redirect (or, if not OK, a gateway error that
  // may have arrived after the server acted, so its real status is kept).
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new RequestError("Your session expired. Sign in again.", response.ok ? 401 : response.status);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(result.error || "The request failed.", response.status);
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
  // The draft could not be confirmed and may already have been sent.
  const [spent, setSpent] = useState(false);
  const started = useRef(false);
  const root = useRef<HTMLElement>(null);
  // The recorded draft this panel still owns (not sent, not being sent), so
  // it can be cancelled on the server if the panel goes away without sending.
  const owned = useRef<string | null>(null);
  const confirming = useRef(false);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      const id = owned.current;
      owned.current = null;
      // Unmounted without sending (another answer's panel, a new or opened
      // conversation): drop the recorded draft. keepalive lets it finish even
      // if the page is navigating away.
      if (id) void request({ operation: "cancel", id }, true).catch(() => {});
    };
  }, []);

  const switchMode = (next: Mode) => {
    setError("");
    setMode(next);
  };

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
      const id: unknown = result.proposal?.id;
      // The panel closed while the draft was being recorded: drop it.
      if (gone.current) {
        if (typeof id === "string") void request({ operation: "cancel", id }, true).catch(() => {});
        return;
      }
      owned.current = typeof id === "string" ? id : null;
      setSpent(false);
      setProposal(result.proposal);
      setMode("review");
    });
  // Drop a recorded draft that will not be sent (edited, refined or closed).
  const discard = async () => {
    setProposal(undefined);
    const id = owned.current;
    owned.current = null;
    if (!id || sent) return;
    await request({ operation: "cancel", id }).catch(() => {});
  };
  const confirm = (target: Proposal) => {
    if (confirming.current || spent) return;
    confirming.current = true;
    // From here the server may consume the draft; it is no longer ours to cancel.
    owned.current = null;
    return run(async () => {
      try {
        const result = await request({ operation: "confirm", id: target.id });
        setSent(`${result.message || "Email sent."} To: ${target.to}`);
        // The draft is used up: closing the panel must not try to cancel it.
        setProposal(undefined);
      } catch (e) {
        const status = e instanceof RequestError ? e.status : 0;
        if (confirmFailure(status) === "retry") owned.current = target.id;
        else setSpent(true);
        throw e;
      } finally {
        confirming.current = false;
      }
    });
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
              {spent && (
                <p className="fr-notice">
                  <CircleAlert size={15} aria-hidden="true" />
                  This draft cannot be approved again. Check your sent mail; to send anything else, use Edit myself to make a new draft.
                </p>
              )}
              <div className="fr-email-actions">
                <button
                  type="button"
                  className="fr-btn fr-btn--primary fr-btn--small"
                  disabled={busy || spent || !proposal.canSend}
                  onClick={() => void confirm(proposal)}
                >
                  <Send size={14} aria-hidden="true" />
                  Approve and send
                </button>
                {onRefine && (
                  <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => switchMode("refine")}>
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
                    switchMode("edit");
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
              <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => switchMode("edit")}>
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
            <button type="button" className="fr-btn fr-btn--outline fr-btn--small" onClick={() => switchMode("review")} disabled={busy}>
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
