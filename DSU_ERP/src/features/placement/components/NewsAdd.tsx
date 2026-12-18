"use client";
import { useState } from "react";
import { Check, LoaderCircle, Plus, Sparkles, X } from "lucide-react";
import { addNewsOpening, readNewsText } from "@/app/placement/news/actions";
import type { NewsDraft } from "@/features/placement/lib/server";
import { DateField } from "@/shared/dates/DateField";

const CATEGORIES: [string, string][] = [
  ["job", "Job"], ["internship", "Internship"], ["hackathon", "Hackathon"], ["coding_contest", "Coding contest"],
  ["fellowship", "Fellowship"], ["scholarship", "Scholarship"], ["program", "Program"], ["other", "Other"],
];
const MODES: [string, string][] = [["unknown", "Not stated"], ["online", "Online"], ["onsite", "On site"], ["hybrid", "Hybrid"]];
const blank = (): NewsDraft => ({
  title: "", organizer: null, category: "job", location: null, mode: "unknown", deadline: null, eligibility: null, summary: "", url: null,
});
const LINK_ONLY = /^\s*https?:\/\/\S+\s*$/i;

/**
 * Add an opening: paste a link, an email or a message and FRIDAY's model
 * fills in the details, or type them in. Every draft is checked by the
 * officer before it is saved.
 */
export function NewsAdd({ inbox, onClose, onSaved }: {
  inbox: { address: string; lastRunAt: string | null; lastError: string | null } | null | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [input, setInput] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<{ key: number; draft: NewsDraft; saved: boolean }[]>([]);
  const [nextKey, setNextKey] = useState(1);

  const addDrafts = (list: NewsDraft[]) => {
    setDrafts((d) => [...d, ...list.map((draft, i) => ({ key: nextKey + i, draft, saved: false }))]);
    setNextKey((k) => k + list.length);
  };

  const read = async () => {
    const value = input.trim();
    if (!value || reading) return;
    setReading(true);
    setError("");
    const result = await readNewsText(LINK_ONLY.test(value) ? { url: value } : { text: value }).catch(() => ({ error: "The request did not complete. Try again." } as const));
    setReading(false);
    if (result.error) return setError(result.error);
    const items = "data" in result ? result.data?.items ?? [] : [];
    if (!items.length) return setError("No opportunity was found in that. Check the text, or fill the details in by hand.");
    addDrafts(items);
    setInput("");
  };

  return (
    <section className="po-news-add" aria-label="Add an opening">
      <div className="po-news-add-head">
        <h2>Add an opening</h2>
        <button type="button" className="po-news-icon" onClick={onClose} aria-label="Close">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <p className="erp-muted">
        Paste a link, a company email or a WhatsApp/LinkedIn message. The details are filled in for you to check before saving.
      </p>
      <label className="sr-only" htmlFor="po-news-paste">Link or text</label>
      <textarea
        id="po-news-paste"
        value={input}
        onChange={(e) => setInput(e.currentTarget.value)}
        rows={5}
        maxLength={20000}
        placeholder="https://… or the text of the announcement"
      />
      <div className="po-news-add-actions">
        <button type="button" className="erp-primary po-news-refresh" onClick={() => void read()} disabled={reading || !input.trim()}>
          {reading ? <LoaderCircle size={15} aria-hidden="true" className="po-news-spin" /> : <Sparkles size={15} aria-hidden="true" />}
          {reading ? "Reading…" : "Read it"}
        </button>
        <button type="button" className="po-news-text-button" onClick={() => addDrafts([blank()])}>
          <Plus size={14} aria-hidden="true" /> Fill in by hand
        </button>
      </div>
      {error && <p className="po-news-error" role="alert">{error}</p>}
      {inbox && (
        <p className="erp-muted po-news-inbox">
          Company emails forwarded to <strong>{inbox.address}</strong> are read every 15 minutes and wait under “To review”.
          {inbox.lastError ? <span className="po-news-error"> Last check failed: {inbox.lastError}</span> : null}
        </p>
      )}

      {drafts.map(({ key, draft, saved }) =>
        saved ? (
          <p key={key} className="po-news-saved" role="status">
            <Check size={15} aria-hidden="true" /> Saved: {draft.title}
          </p>
        ) : (
          <DraftForm
            key={key}
            initial={draft}
            onCancel={() => setDrafts((d) => d.filter((x) => x.key !== key))}
            onSaved={(final) => {
              setDrafts((d) => d.map((x) => (x.key === key ? { ...x, draft: final, saved: true } : x)));
              onSaved();
            }}
          />
        ),
      )}
    </section>
  );
}

function DraftForm({ initial, onCancel, onSaved }: { initial: NewsDraft; onCancel: () => void; onSaved: (d: NewsDraft) => void }) {
  const [d, setD] = useState<NewsDraft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof NewsDraft>(k: K, v: NewsDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const text = (k: "organizer" | "location" | "eligibility" | "url" | "deadline", v: string) => set(k, v.trim() ? v : null);

  const save = async () => {
    if (d.title.trim().length < 2) return setError("Give the opening a title.");
    setBusy(true);
    setError("");
    const result = await addNewsOpening({ ...d, title: d.title.trim() }).catch(() => ({ error: "The opening could not be saved. Try again." }));
    setBusy(false);
    if (result.error) return setError(result.error);
    onSaved(d);
  };

  return (
    <form className="po-news-draft" onSubmit={(e) => (e.preventDefault(), void save())}>
      <label className="po-news-field po-news-wide">
        <span>Title</span>
        <input value={d.title} onChange={(e) => set("title", e.currentTarget.value)} maxLength={200} required />
      </label>
      <label className="po-news-field">
        <span>Company or organiser</span>
        <input value={d.organizer ?? ""} onChange={(e) => text("organizer", e.currentTarget.value)} maxLength={120} />
      </label>
      <label className="po-news-field">
        <span>Type</span>
        <select value={d.category} onChange={(e) => set("category", e.currentTarget.value)}>
          {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="po-news-field">
        <span>Deadline</span>
        <DateField value={d.deadline ?? ""} onValueChange={(v) => text("deadline", v)} />
      </label>
      <label className="po-news-field">
        <span>Mode</span>
        <select value={d.mode} onChange={(e) => set("mode", e.currentTarget.value as NewsDraft["mode"])}>
          {MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="po-news-field">
        <span>Location</span>
        <input value={d.location ?? ""} onChange={(e) => text("location", e.currentTarget.value)} maxLength={120} />
      </label>
      <label className="po-news-field">
        <span>Eligibility</span>
        <input value={d.eligibility ?? ""} onChange={(e) => text("eligibility", e.currentTarget.value)} maxLength={200} />
      </label>
      <label className="po-news-field po-news-wide">
        <span>Link (optional)</span>
        <input type="url" value={d.url ?? ""} onChange={(e) => text("url", e.currentTarget.value)} maxLength={500} placeholder="https://" />
      </label>
      <label className="po-news-field po-news-wide">
        <span>Summary</span>
        <textarea value={d.summary} onChange={(e) => set("summary", e.currentTarget.value)} maxLength={400} rows={2} />
      </label>
      {error && <p className="po-news-error po-news-wide" role="alert">{error}</p>}
      <div className="po-news-add-actions po-news-wide">
        <button type="submit" className="erp-primary po-news-refresh" disabled={busy}>
          {busy ? <LoaderCircle size={15} aria-hidden="true" className="po-news-spin" /> : <Check size={15} aria-hidden="true" />}
          Save opening
        </button>
        <button type="button" className="po-news-text-button" onClick={onCancel} disabled={busy}>Discard</button>
      </div>
    </form>
  );
}
