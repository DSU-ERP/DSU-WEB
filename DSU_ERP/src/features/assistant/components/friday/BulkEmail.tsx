"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Mails, Send, Square, X } from "lucide-react";

/**
 * One bulk email FRIDAY prepared: review a draft and send it, or follow one
 * that is sending and stop it. The recipient list was frozen on the server
 * when FRIDAY prepared it, so the count shown is exactly who receives it.
 * Every step goes through /placement/bulk-email-api (officer session only).
 */
export type Campaign = {
  id: string;
  status: "draft" | "sending" | "completed" | "stopped";
  subject: string;
  body: string;
  mine: boolean;
  expires_at: string | null;
  confirmed_at: string | null;
  matched: number;
  no_email: number;
  duplicates: number;
  notified: number;
  recipients: number;
  pending: number;
  sent: number;
  failed: number;
  skipped: number;
  cancelled: number;
  sample?: { name: string; usn: string; email: string }[];
  groups?: { batch: string; department: string; count: number }[];
};

const POLL_MS = 10000;
const n = (v: number) => v.toLocaleString("en-IN");
const plural = (v: number, one: string, many = one + "s") => `${n(v)} ${v === 1 ? one : many}`;

async function call(init?: { operation: "confirm" | "stop"; id: string }, id?: string): Promise<Campaign> {
  let response: Response;
  try {
    response = init
      ? await fetch("/placement/bulk-email-api", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(init),
          signal: AbortSignal.timeout(30000),
        })
      : await fetch(`/placement/bulk-email-api?id=${encodeURIComponent(id ?? "")}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(20000),
        });
  } catch {
    throw new Error("The request did not complete. Check your connection.");
  }
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("Your session expired. Sign in again.");
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The request failed.");
  return result.data as Campaign;
}

export function BulkEmail({ id, initial }: { id: string; initial?: Campaign }) {
  const [campaign, setCampaign] = useState<Campaign | undefined>(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Sending and stopping both ask once more before acting.
  const [asking, setAsking] = useState<"confirm" | "stop" | null>(null);
  const [closed, setClosed] = useState(false);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const next = await call(undefined, id);
      if (alive.current) {
        // The draft response carries a sample and groups; later reads do not.
        setCampaign((prev) => ({ ...next, sample: next.sample ?? prev?.sample, groups: next.groups ?? prev?.groups }));
        setError("");
      }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : "The bulk email could not be loaded.");
    }
  }, [id]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  // Follow progress while it is sending.
  useEffect(() => {
    if (campaign?.status !== "sending") return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [campaign?.status, load]);

  const act = async (operation: "confirm" | "stop") => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await call({ operation, id });
      if (alive.current) setCampaign((prev) => ({ ...next, sample: prev?.sample, groups: prev?.groups }));
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : "The request failed.");
    } finally {
      if (alive.current) {
        setBusy(false);
        setAsking(null);
      }
    }
  };

  if (closed) return null;
  const c = campaign;
  const done = c ? c.sent + c.failed + c.cancelled : 0;
  const percent = c && c.recipients ? Math.round((done / c.recipients) * 100) : 0;
  const leftOut = c
    ? [
        c.no_email && `${plural(c.no_email, "student")} without an email address`,
        c.duplicates && `${plural(c.duplicates, "student")} sharing an address with another recipient (one email per address)`,
        c.skipped && `${plural(c.skipped, "test address", "test addresses")}`,
      ].filter(Boolean)
    : [];

  return (
    <section className="fr-email fr-bulk" aria-label="Bulk email" aria-busy={busy || !c}>
      <header className="fr-email-head">
        <Mails size={16} aria-hidden="true" />
        <h3>{c?.status === "draft" ? "Bulk email draft" : "Bulk email"}</h3>
        {c && c.status !== "sending" && (
          <button type="button" className="fr-btn fr-btn--small fr-email-close" onClick={() => setClosed(true)} aria-label="Close bulk email">
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </header>

      {!c ? (
        !error && <p className="fr-email-hint">Loading the bulk email…</p>
      ) : (
        <div className="fr-email-review">
          <p className="fr-bulk-count">
            {c.status === "draft" ? (
              <>
                <strong>{plural(c.recipients, "student")}</strong> will each get this email.
              </>
            ) : (
              <>
                <strong>{plural(c.recipients, "student")}</strong> · {c.subject}
              </>
            )}
          </p>

          {c.status === "draft" && (
            <>
              {leftOut.length > 0 && <p className="fr-email-hint">Left out: {leftOut.join("; ")}.</p>}
              {!!c.groups?.length && (
                <p className="fr-bulk-groups">
                  {c.groups.map((g) => `${g.batch ?? "No batch"} ${g.department ?? ""}`.trim() + ` · ${n(g.count)}`).join("   ")}
                </p>
              )}
              <p className="fr-email-subject">{c.subject}</p>
              <p className="fr-email-body">{c.body}</p>
              {/\{(first_name|name|usn)\}/.test(c.subject + c.body) && (
                <p className="fr-email-hint">{"{first_name}, {name} and {usn} are filled in for each student."}</p>
              )}
              {!!c.sample?.length && (
                <details className="fr-bulk-sample">
                  <summary>First recipients</summary>
                  <ul>
                    {c.sample.map((s) => (
                      <li key={s.usn}>
                        {s.name} <span className="fr-profile-link-usn">{s.usn}</span> <span className="fr-email-to">{s.email}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <p className="fr-email-hint">
                Emails go out gradually, at most 700 a day; larger lists continue the next day. Students with an account also get an in-app notice
                as soon as you send.
              </p>
              {c.mine ? (
                <div className="fr-email-actions">
                  {asking === "confirm" ? (
                    <>
                      <button type="button" className="fr-btn fr-btn--primary fr-btn--small" disabled={busy} onClick={() => void act("confirm")}>
                        <Send size={14} aria-hidden="true" />
                        Yes, send {plural(c.recipients, "email")}
                      </button>
                      <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => setAsking(null)}>
                        Not yet
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="fr-btn fr-btn--primary fr-btn--small" disabled={busy} onClick={() => setAsking("confirm")}>
                        <Send size={14} aria-hidden="true" />
                        Send to {plural(c.recipients, "student")}
                      </button>
                      <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => void act("stop")}>
                        Discard
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <p className="fr-email-hint">Another officer prepared this draft; only they can send it.</p>
              )}
            </>
          )}

          {c.status !== "draft" && (
            <>
              <div
                className="fr-bulk-bar"
                role="progressbar"
                aria-label="Emails processed"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <span style={{ width: `${percent}%` }} />
              </div>
              <p className="fr-bulk-stats">
                {n(c.sent)} sent · {n(c.pending)} waiting
                {c.failed ? ` · ${n(c.failed)} failed` : ""}
                {c.cancelled ? ` · ${n(c.cancelled)} not sent (stopped)` : ""}
                {c.notified ? ` · ${plural(c.notified, "in-app notice")}` : ""}
              </p>
              {c.status === "sending" ? (
                <div className="fr-email-actions">
                  {asking === "stop" ? (
                    <>
                      <button type="button" className="fr-btn fr-btn--primary fr-btn--small" disabled={busy} onClick={() => void act("stop")}>
                        <Square size={13} aria-hidden="true" />
                        Yes, stop sending
                      </button>
                      <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => setAsking(null)}>
                        Keep sending
                      </button>
                    </>
                  ) : (
                    <button type="button" className="fr-btn fr-btn--outline fr-btn--small" disabled={busy} onClick={() => setAsking("stop")}>
                      <Square size={13} aria-hidden="true" />
                      Stop
                    </button>
                  )}
                </div>
              ) : (
                <p className="fr-notice" role="status">
                  {c.status === "completed" ? <Check size={15} aria-hidden="true" /> : <CircleAlert size={15} aria-hidden="true" />}
                  {c.status === "completed"
                    ? `Finished: ${plural(c.sent, "email")} handed to the mail provider${c.failed ? `, ${n(c.failed)} could not be delivered` : ""}.`
                    : c.confirmed_at
                      ? `Stopped. ${plural(c.sent, "email")} had been sent.`
                      : "Draft discarded. Nothing was sent."}
                </p>
              )}
            </>
          )}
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
