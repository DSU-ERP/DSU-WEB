import { LiveFilterForm } from "./LiveFilterForm";
import { ExpandableRow } from "./ExpandableRow";
import Link from "next/link";
import { DriveStatusBadge } from "./DriveStatusBadge";
import type { Query, Row, Report } from "@/features/placement/lib/types";
import { label, number, text, href } from "@/features/placement/lib/types";
import { offerPay } from "@/features/placement/lib/drive-columns";
import { formatDate, formatDateTime } from "@/shared/dates/format";
/** A cell or fact value as text; dates (yyyy-mm-dd or timestamps) as dd/mm/yyyy. */
export function shown(value: unknown) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value)) return formatDateTime(value);
  return text(value);
}
export type Column = {
  key: string;
  title?: string;
  numeric?: boolean;
  precision?: number;
  link?: (row: Row) => string;
  render?: (row: Row) => React.ReactNode;
};
export function Table({
  rows,
  columns,
  caption,
  details,
}: {
  rows: Row[];
  columns: Column[];
  caption: string;
  details?: (row: Row) => React.ReactNode;
}) {
  if (!rows.length)
    return (
      <p className="erp-empty">No recorded data matches this selection.</p>
    );
  return (
    <div
      className="erp-table-scroll"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className="erp-table po-table">
        <caption className="erp-visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col">
                {c.title || label(c.key)}
              </th>
            ))}
            {details && <th scope="col"><span className="erp-visually-hidden">Details</span></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const key = text(r.id || r.student_id || r.department || i);
            const cells = columns.map((c) => (
              <td key={c.key}>
                {c.render ? (
                  c.render(r)
                ) : c.link ? (
                  <Link href={c.link(r)}>{text(r[c.key])} ↗</Link>
                ) : c.numeric ? (
                  number(r[c.key], c.precision ?? 2)
                ) : (
                  shown(r[c.key])
                )}
              </td>
            ));
            // Details open in a full-width row under this one.
            return details ? (
              <ExpandableRow key={key} cells={cells} detail={details(r)} span={columns.length + 1} />
            ) : (
              <tr key={key}>{cells}</tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
/**
 * Figures as tiles. A tile with an entry in `links` opens the list behind
 * that figure; the others are plain figures.
 */
export function Metrics({
  data,
  keys,
  links = {},
  titles = {},
}: {
  data?: Row;
  keys: string[];
  links?: Partial<Record<string, string>>;
  titles?: Partial<Record<string, string>>;
}) {
  return (
    <div className="po-metrics">
      {keys.map((key) => {
        const body = (
          <>
            <span>{titles[key] ?? label(key)}</span>
            <strong>
              {number(data?.[key], 2)}
              {key.endsWith("percentage") && data?.[key] !== null ? "%" : ""}
            </strong>
          </>
        );
        const to = links[key];
        return (
          <article key={key} className={to ? "po-metric-link" : undefined}>
            {to ? (
              <Link href={to} aria-label={`${titles[key] ?? label(key)}: ${number(data?.[key], 2)}. Show the list`}>
                {body}
                <small aria-hidden="true">View list →</small>
              </Link>
            ) : (
              body
            )}
          </article>
        );
      })}
    </div>
  );
}
export function Facts({ data }: { data: Row }) {
  return (
    <dl className="po-facts">
      {Object.entries(data).map(([key, value]) => (
        <div key={key}>
          <dt>{label(key)}</dt>
          <dd>
            {Array.isArray(value)
              ? value
                  .map((v) =>
                    typeof v === "object" ? JSON.stringify(v) : String(v),
                  )
                  .join(", ") || "—"
              : shown(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function Pagination({
  report,
  path,
  query,
}: {
  report: Report;
  path: string;
  query: Query;
}) {
  const { total, page, limit } = report.pagination,
    pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="erp-pagination">
      <span>
        {number(total)} records · Page {page} of {pages}
      </span>
      <div>
        {page > 1 && (
          <Link href={href(path, query, { page: String(page - 1) })}>
            ← Previous
          </Link>
        )}
        {page < pages && (
          <Link href={href(path, query, { page: String(page + 1) })}>
            Next →
          </Link>
        )}
      </div>
    </div>
  );
}
export type Filter = {
  key: string;
  title?: string;
  options?: string[];
  /** The choice used when the address names none; the list then has no "All". */
  defaultValue?: string;
  /** Text of the blank choice (default "All"). */
  blankLabel?: string;
  /** Display text for particular option values. */
  optionLabels?: Record<string, string>;
};
export function Filters({
  path,
  query,
  fields,
  hidden = {},
}: {
  path: string;
  query: Query;
  fields: Filter[];
  hidden?: Query;
}) {
  return (
    <LiveFilterForm action={`/placement/${path}`}>
      {Object.entries({
        ...Object.fromEntries(
          Object.entries(query).filter(
            ([key]) => !["page", ...fields.map((f) => f.key)].includes(key),
          ),
        ),
        ...hidden,
      }).map(([key, v]) => (
        <input type="hidden" key={key} name={key} value={v} />
      ))}
      {fields.map((f) => (
        <label key={f.key}>
          {f.title || label(f.key)}
          {f.options ? (
            <select
              aria-label={f.title || label(f.key)}
              name={f.key}
              defaultValue={query[f.key] ?? f.defaultValue ?? ""}
              data-default={f.defaultValue}
            >
              {f.defaultValue === undefined && <option value="">{f.blankLabel ?? "All"}</option>}
              {f.options.map((v) => (
                <option key={v} value={v}>
                  {f.optionLabels?.[v] ?? label(v)}
                </option>
              ))}
            </select>
          ) : (
            <input
              name={f.key}
              defaultValue={query[f.key] || ""}
              placeholder={
                f.key === "search" ? "Search name or USN…" : undefined
              }
              maxLength={100}
            />
          )}
        </label>
      ))}
      <Link className="erp-secondary" href={href(path, hidden)}>
        Clear
      </Link>
    </LiveFilterForm>
  );
}
export const studentColumns: Column[] = [
  {
    key: "usn",
    title: "USN",
    link: (r) => `/placement/students/${r.id || r.student_id}`,
  },
  { key: "name", link: (r) => `/placement/students/${r.id || r.student_id}` },
  { key: "department", title: "Branch" },
  { key: "batch" },
  { key: "cgpa", title: "CGPA", numeric: true },
  { key: "sgpa", title: "SGPA", numeric: true },
  { key: "backlogs", numeric: true },
  { key: "attendance", title: "Attendance %", numeric: true },
  {
    key: "eligible",
    title: "Baseline eligibility",
    render: (r) =>
      r.eligible === null
        ? "Unclassified"
        : r.eligible
          ? "Eligible"
          : "Not Eligible",
  },
];
export const offerColumns: Column[] = [
  {
    key: "usn",
    title: "USN",
    link: (r) => `/placement/students/${r.student_id}`,
  },
  { key: "name" },
  { key: "department", title: "Branch" },
  { key: "company" },
  { key: "title", title: "Role" },
  { key: "package_lpa", title: "Package (LPA) or stipend", render: offerPay },
  { key: "category" },
  { key: "status" },
  {
    key: "active",
    render: (r) => (r.active ? "Active" : "Previous / inactive"),
  },
];
/** Offers as listed for officers: the drive's status and the offer's own status side by side. */
export const offerListColumns: Column[] = [
  ...offerColumns
    .filter((c) => !["status", "active"].includes(c.key))
    .map((c) => (c.key === "name" ? { ...c, link: (r: Row) => `/placement/students/${r.student_id}` } : c)),
  { key: "drive_status", title: "Drive status", render: (r) => <DriveStatusBadge value={r.drive_status} /> },
  { key: "status", title: "Offer status", render: (r) => label(text(r.status)) },
];
