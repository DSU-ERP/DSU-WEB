"use client";
// Reports & files: the daily and weekly placement updates (shared with every
// officer) and the PDF, PowerPoint and Excel files FRIDAY made for this officer.
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, FileText, Presentation, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import { deleteDocument } from "@/app/placement/documents/actions";
import type { DocumentItem } from "@/features/placement/lib/documents";
import { formatDateTime } from "@/shared/dates/format";

const FORMAT = {
  pdf: { label: "PDF", Icon: FileText },
  pptx: { label: "PowerPoint", Icon: Presentation },
  xlsx: { label: "Excel", Icon: FileSpreadsheet },
} as const;

const size = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
const when = (iso: string) => formatDateTime(iso);

/** Scheduled files come in sets (one period, several formats): one row per set. */
function groupScheduled(items: DocumentItem[]) {
  const sets = new Map<string, { key: string; kind: string; title: string; createdAt: string; files: DocumentItem[] }>();
  for (const d of items) {
    const key = `${d.kind}:${d.periodStart}`;
    const set = sets.get(key) ?? { key, kind: d.kind, title: d.title, createdAt: d.createdAt, files: [] };
    set.files.push(d);
    sets.set(key, set);
  }
  const order = { pdf: 0, pptx: 1, xlsx: 2 };
  return [...sets.values()].map((s) => ({ ...s, files: s.files.sort((a, b) => order[a.format] - order[b.format]) }));
}

function FileLink({ d, label }: { d: DocumentItem; label?: string }) {
  const { label: name, Icon } = FORMAT[d.format];
  return (
    <a className="dc-file" href={`/placement/documents/${d.id}/download`} download={d.filename} title={`${d.filename} · ${size(d.size)}`}>
      <Icon size={14} aria-hidden /> {label ?? name}
      <span className="dc-size">{size(d.size)}</span>
    </a>
  );
}

export function Documents({ items }: { items: DocumentItem[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const scheduled = groupScheduled(items.filter((d) => !d.mine));
  const mine = items.filter((d) => d.mine);

  const remove = (d: DocumentItem) =>
    start(async () => {
      if (!window.confirm(`Delete “${d.title}” (${FORMAT[d.format].label})? This cannot be undone.`)) return;
      setBusy(d.id);
      setError("");
      const result = await deleteDocument(d.id);
      setBusy(null);
      if (result.error) {
        setError(result.error);
        // A failed delete refreshes nothing by itself; the file may already be gone.
        router.refresh();
      }
    });

  return (
    <div className="pf-page dc-page">
      <div className="po-heading">
        <div>
          <h1>Reports &amp; files</h1>
          <p className="erp-muted">
            Daily and weekly placement updates are made automatically each morning. Ask FRIDAY for any other report as a PDF, PowerPoint or Excel file. Files are kept for 90 days.
          </p>
        </div>
        <div className="po-actions">
          <Link href="/placement/assistants/friday" className="erp-primary pf-button">
            <Sparkles size={14} aria-hidden /> Ask FRIDAY for a report
          </Link>
        </div>
      </div>
      {error ? <p className="pf-error" role="alert">{error}</p> : null}

      <section className="erp-panel dc-section" aria-labelledby="dc-scheduled">
        <h2 id="dc-scheduled">Daily and weekly updates</h2>
        {scheduled.length === 0 ? (
          <p className="erp-muted dc-empty">
            The first daily update arrives tomorrow after 8 AM, and the weekly update every Monday after 8 AM. You will get a bell notification when each is ready.
          </p>
        ) : (
          <ul className="dc-list">
            {scheduled.map((s) => (
              <li key={s.key} className="dc-row">
                <span className={`dc-kind dc-kind--${s.kind}`}>{s.kind === "weekly" ? "Weekly" : "Daily"}</span>
                <div className="dc-main">
                  <p className="dc-title">{s.title}</p>
                  <p className="dc-meta">Made {when(s.createdAt)}</p>
                </div>
                <div className="dc-files">
                  {s.files.map((d) => <FileLink key={d.id} d={d} />)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="erp-panel dc-section" aria-labelledby="dc-mine">
        <h2 id="dc-mine">Made for you by FRIDAY</h2>
        {mine.length === 0 ? (
          <p className="erp-muted dc-empty">
            Nothing yet. Try asking FRIDAY: “Make a PPT of the 2026 placement status by branch” or “Excel of eligible CSE students not yet placed”.
          </p>
        ) : (
          <ul className="dc-list">
            {mine.map((d) => {
              const { label, Icon } = FORMAT[d.format];
              return (
                <li key={d.id} className="dc-row">
                  <span className="dc-icon" aria-hidden><Icon size={16} /></span>
                  <div className="dc-main">
                    <p className="dc-title">{d.title}</p>
                    <p className="dc-meta">
                      {label} · {size(d.size)} · {when(d.createdAt)}
                      {d.includesContacts ? (
                        <span className="dc-contacts"><ShieldAlert size={12} aria-hidden /> Contains contact details</span>
                      ) : null}
                    </p>
                  </div>
                  <div className="dc-files">
                    <a className="erp-secondary pf-button dc-download" href={`/placement/documents/${d.id}/download`} download={d.filename}>
                      <Download size={14} aria-hidden /> Download
                    </a>
                    <button
                      type="button"
                      className="dc-delete"
                      aria-label={`Delete ${d.title}`}
                      disabled={pending && busy === d.id}
                      aria-busy={pending && busy === d.id}
                      onClick={() => remove(d)}
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
