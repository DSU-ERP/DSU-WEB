import type { ReactNode } from "react";
import { Table, type Column } from "./UI";
import { offerPay } from "@/features/placement/lib/drive-columns";
import { label, text, type Row } from "@/features/placement/lib/types";

const student = (r: Row) => `/placement/students/${r.student_id}`;

/**
 * The students a company selected, once a drive has ended. Until then the
 * section stays, empty, and says when the list will appear.
 */
export function SelectedStudents({
  rows,
  empty,
  showRole = false,
  children,
}: {
  rows: Row[];
  empty: string;
  /** On a company's page, each student is listed with the role they were selected for. */
  showRole?: boolean;
  children?: ReactNode;
}) {
  const columns: Column[] = [
    { key: "usn", title: "USN", link: student },
    { key: "name", link: student },
    { key: "department", title: "Branch" },
    { key: "batch" },
    ...(showRole ? [{ key: "title", title: "Job role", link: (r: Row) => `/placement/drives/${r.drive_id}?from=company` }] : []),
    { key: "package_lpa", title: "Package (LPA) or stipend", render: offerPay },
    { key: "offer_status", title: "Offer", render: (r) => (r.offer_status ? label(text(r.offer_status)) : "Not offered yet") },
  ];
  return (
    <section id="selected-students" className="erp-panel po-anchor" aria-labelledby="selected-students-heading">
      <h2 id="selected-students-heading">Selected students</h2>
      {rows.length ? (
        <>
          <Table
            caption="Selected students"
            // A student can be selected in more than one of a company's drives.
            rows={rows.map((r) => ({ ...r, student_id: r.id, id: `${r.id}:${r.drive_id}` }))}
            columns={columns}
          />
          {children}
        </>
      ) : (
        <p className="erp-muted">{empty}</p>
      )}
    </section>
  );
}
