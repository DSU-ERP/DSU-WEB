import Link from "next/link";
import type { ReactNode } from "react";

/** Up to two initials: "EY" stays "EY", "Tata Consultancy Services" becomes "TC". */
export function initials(name: string) {
  const [first = "", second = ""] = name.replace(/\(.*?\)/g, "").match(/[\p{L}\p{N}]+/gu) || [];
  if (!first) return "—";
  if (second) return (first.charAt(0) + second.charAt(0)).toUpperCase();
  return (first === first.toUpperCase() ? first.slice(0, 2) : first.charAt(0)).toUpperCase();
}

/** A drive or company status, set apart from the facts around it. */
export function RecordStatus({ children }: { children: ReactNode }) {
  return <span className="po-status">{children}</span>;
}

/**
 * Company first, then what this page is about: the header of a drive or a
 * company record. `meta` items are joined with dots.
 */
export function RecordHeader({
  company,
  companyHref,
  role,
  meta,
}: {
  company: string;
  companyHref?: string;
  role?: string;
  meta: ReactNode[];
}) {
  return (
    <header className="po-record">
      <div className="po-record-head">
        <span className="po-monogram" aria-hidden="true">
          {initials(company)}
        </span>
        <h1>
          <span className="po-record-company">
            {companyHref ? <Link href={companyHref}>{company}</Link> : company}
          </span>
          {role && <span className="po-record-role">{role}</span>}
        </h1>
      </div>
      {meta.length > 0 && (
        <p className="po-record-meta">
          {meta.map((item, i) => (
            <span key={i} className="po-record-fact">
              {item}
            </span>
          ))}
        </p>
      )}
    </header>
  );
}
