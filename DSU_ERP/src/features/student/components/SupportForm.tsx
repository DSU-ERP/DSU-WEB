"use client";
import { useState } from "react";
import { Send } from "lucide-react";
import { sendSupportRequest } from "../lib/support-actions";
import { SUPPORT_MESSAGE_MAX, SUPPORT_MESSAGE_MIN, SUPPORT_TOPICS } from "../lib/support";

/** Help & support: the student describes the problem and it is emailed to the placement team. */
export function SupportForm() {
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  if (done)
    return (
      <div className="st-support-done" role="status">
        <p className="st-success">Your request has been sent to the placement team. They will reply to your email.</p>
        <button type="button" className="st-button st-button-secondary" onClick={() => { setDone(false); setTopic(""); setMessage(""); }}>
          Send another request
        </button>
      </div>
    );

  return (
    <div className="st-support">
      <p className="st-muted">
        Tell the placement team what you need help with, including a correction to your profile details. Your name, USN and email are added
        automatically, and the reply comes to your email.
      </p>
      <label>
        What is it about?
        <select value={topic} required onChange={(e) => setTopic(e.target.value)} disabled={busy}>
          <option value="" disabled>Choose a topic</option>
          {SUPPORT_TOPICS.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label>
        Your query
        <textarea
          value={message}
          required
          rows={6}
          minLength={SUPPORT_MESSAGE_MIN}
          maxLength={SUPPORT_MESSAGE_MAX}
          disabled={busy}
          placeholder="Describe the problem or what you would like changed."
          onChange={(e) => setMessage(e.target.value)}
        />
        <small className="st-muted">At least {SUPPORT_MESSAGE_MIN} characters · {message.trim().length} / {SUPPORT_MESSAGE_MAX}</small>
      </label>
      {error && <p className="st-error" role="alert">{error}</p>}
      <div className="st-form-actions">
        <span />
        <button
          type="button"
          className="st-button"
          // Only disabled while sending; missing input is explained instead.
          disabled={busy}
          onClick={async () => {
            if (!topic) return setError("Choose what your request is about.");
            if (message.trim().length < SUPPORT_MESSAGE_MIN)
              return setError(`Describe what you need in a few words (at least ${SUPPORT_MESSAGE_MIN} characters).`);
            setBusy(true);
            setError("");
            try {
              const result = await sendSupportRequest({ topic, message });
              if (result.ok) setDone(true);
              else setError(result.error);
            } catch {
              setError("Your request could not be sent. Please try again in a few minutes.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Send size={14} aria-hidden="true" />
          {busy ? "Sending…" : "Send"}
        </button>
      </div>
    </div>
  );
}
