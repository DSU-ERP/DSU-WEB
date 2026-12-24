"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Upload } from "lucide-react";
import { studentFetch } from "../lib/client";
import { readBase64 } from "../lib/files";
import { formatDate } from "@/shared/dates/format";

export type OfferLetterState = { file_id: string | null; filename: string | null; uploaded_at: string | null; due: boolean };

/** Upload, open or replace the offer letter (PDF) of one offer. */
export function OfferLetter({ offerId, company, letter }: { offerId: string; company: string; letter: OfferLetterState }) {
  const router = useRouter();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const upload = async (file: File | undefined) => {
    if (!file || busy) return;
    setError("");
    setSaved("");
    if (!/\.pdf$/i.test(file.name)) return setError("Choose the offer letter as a PDF.");
    if (file.size > 10 * 1024 * 1024) return setError("Choose a PDF of 10 MB or less.");
    setBusy(true);
    try {
      const result = await studentFetch<{ filename: string }>(`offers/${offerId}/letter`, {
        method: "POST",
        body: { filename: file.name, data: await readBase64(file) },
      });
      setSaved(`${result.filename} is uploaded. The placement office can now see it.`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message || "The letter could not be uploaded. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const open = async () => {
    setError("");
    try {
      const { url } = await studentFetch<{ url: string }>(`files/${letter.file_id}/link`);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="st-letter" data-due={(letter.due && !saved) || undefined}>
      <span className="st-letter-text">
        <strong>Offer letter</strong>
        {saved || letter.file_id ? (
          <small>{saved || `${letter.filename} · uploaded ${formatDate(letter.uploaded_at)}`}</small>
        ) : (
          <small>{letter.due ? `Required. Upload the letter ${company} gave you (PDF, up to 10 MB).` : "Optional for this offer (PDF, up to 10 MB)."}</small>
        )}
      </span>
      <span className="st-letter-actions">
        {letter.file_id && (
          <button type="button" className="st-button st-button-secondary" onClick={() => void open()}>
            <FileText size={14} aria-hidden="true" /> Open
          </button>
        )}
        <label htmlFor={id} className={`st-button${letter.due && !saved ? "" : " st-button-secondary"}`} data-busy={busy || undefined}>
          <Upload size={14} aria-hidden="true" /> {busy ? "Uploading…" : letter.file_id || saved ? "Replace" : "Upload offer letter"}
          <input
            id={id}
            type="file"
            className="st-visually-hidden"
            accept="application/pdf,.pdf"
            aria-label={`Offer letter from ${company}`}
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Cleared so the same file can be chosen again after an error.
              e.target.value = "";
              void upload(file);
            }}
          />
        </label>
      </span>
      {error && <p className="st-offer-error" role="alert">{error}</p>}
    </div>
  );
}

export type LetterDue = { offerId: string; company: string; title: string };

/** On the dashboard at every visit until each required letter is uploaded. */
export function OfferLetterReminder({ due }: { due: LetterDue[] }) {
  if (!due.length) return null;
  return (
    <section className="st-letters-due" aria-labelledby="letters-due-title">
      <h2 id="letters-due-title">{due.length === 1 ? "Upload your offer letter" : `Upload ${due.length} offer letters`}</h2>
      <p>The placement office needs the letter for every offer you receive. This reminder stays until it is uploaded.</p>
      <ul>
        {due.map((item) => (
          <li key={item.offerId}>
            <span><strong>{item.company}</strong> · {item.title}</span>
            <OfferLetter offerId={item.offerId} company={item.company} letter={{ file_id: null, filename: null, uploaded_at: null, due: true }} />
          </li>
        ))}
      </ul>
    </section>
  );
}
