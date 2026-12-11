"use client";
import { useRef, useState } from "react";
import { FileText, X } from "lucide-react";
import type { DriveImportResult } from "../lib/driveImport";

const LIMIT = 10 * 1024 * 1024;

/**
 * Choose a recruiter PDF and read it (rule-based, no AI). Used by the company
 * editor and the new-drive form. Clearing the file also clears the result.
 */
export function RecruiterPdfPicker({ onResult, onClear }: {
  onResult: (result: DriveImportResult) => void;
  onClear?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  const clear = () => {
    if (input.current) input.current.value = "";
    setFile(null);
    setError("");
    onClear?.();
  };

  const read = async () => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) || !file.size || file.size > LIMIT) {
      setError("Choose a PDF of 10 MB or less.");
      return;
    }
    setBusy(true);
    setError("");
    onClear?.();
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = () => reject(new Error("This file could not be read."));
        reader.readAsDataURL(file);
      });
      const response = await fetch("/placement/company-import-api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, data }),
        cache: "no-store",
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.data) throw new Error(body?.error || "The PDF could not be read. Fill in the form manually.");
      onResult(body.data as DriveImportResult);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="po-import-row">
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          aria-label="Recruiter PDF"
          disabled={busy}
          onChange={(e) => {
            setFile(e.target.files?.[0] || null);
            setError("");
            onClear?.();
          }}
        />
        {file && !busy ? (
          <button type="button" className="po-import-clear" onClick={clear} aria-label={`Remove ${file.name}`} title="Remove this PDF">
            <X size={14} aria-hidden="true" />
          </button>
        ) : null}
        <button type="button" className="erp-secondary" disabled={!file || busy} aria-busy={busy} onClick={() => void read()}>
          <FileText size={14} aria-hidden="true" />
          {busy ? "Reading the PDF…" : "Read PDF"}
        </button>
      </div>
      <p role="status" aria-live="polite" className={error ? "erp-form-error" : "erp-muted"}>
        {error || (busy ? "Reading the PDF. This takes a few seconds." : "")}
      </p>
    </>
  );
}
