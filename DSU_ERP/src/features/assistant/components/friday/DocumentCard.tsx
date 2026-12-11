"use client";

import { Download, FileSpreadsheet, FileText, Presentation, ShieldAlert } from "lucide-react";
import type { DocumentLink } from "../../lib/protocol";

const KIND = {
  pdf: { label: "PDF", Icon: FileText },
  pptx: { label: "PowerPoint", Icon: Presentation },
  xlsx: { label: "Excel", Icon: FileSpreadsheet },
} as const;

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A file FRIDAY generated. The href is the officer-only download route. */
export function DocumentCard({ doc }: { doc: DocumentLink }) {
  const { label, Icon } = KIND[doc.format];
  return (
    <div className="fr-doc">
      <span className={`fr-doc-icon fr-doc-icon--${doc.format}`} aria-hidden="true">
        <Icon size={18} strokeWidth={1.75} />
      </span>
      <div className="fr-doc-text">
        <p className="fr-doc-title">{doc.title}</p>
        <p className="fr-doc-meta">
          {label} · {fileSize(doc.size)} · {doc.filename}
        </p>
        {doc.contacts && (
          <p className="fr-doc-warn">
            <ShieldAlert size={13} aria-hidden="true" /> Contains student contact details. Share only inside the placement cell.
          </p>
        )}
      </div>
      <a className="fr-btn fr-btn--primary fr-btn--small fr-doc-download" href={doc.url} download={doc.filename}>
        <Download size={14} aria-hidden="true" /> Download
      </a>
    </div>
  );
}
