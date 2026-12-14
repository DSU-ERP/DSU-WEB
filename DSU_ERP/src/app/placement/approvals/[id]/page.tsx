import Link from "next/link";
import { notFound } from "next/navigation";
import { CampusError } from "@/shared/http/errors";
import { approval } from "@/features/placement/lib/ownership";
import { ApprovalDecision, WithdrawApproval } from "@/features/placement/components/Ownership";
import { APPROVAL_KIND, APPROVAL_STATUS, cohortLabel, eventText, shortDate, type ApprovalDetail } from "@/features/placement/lib/ownership-types";

export const metadata = { title: "Approval request · DSU Placements" };

// The drive fields an owner needs to judge a request, in reading order.
const DRIVE_FIELDS: [string, string][] = [
  ["title", "Role"], ["employment_type", "Type"], ["job_category", "Job category"], ["batch", "Batch"], ["academic_year", "Academic year"],
  ["package_lpa", "Package (LPA)"], ["ctc_fixed_lpa", "Fixed (LPA)"], ["ctc_variable_lpa", "Variable (LPA)"], ["stipend_monthly", "Stipend / month"],
  ["internship_months", "Internship (months)"], ["openings", "Openings"], ["drive_date", "Drive date"], ["registration_deadline", "Register by"],
  ["joining_date", "Joining"], ["location", "Location"], ["work_mode", "Work mode"], ["min_cgpa", "Minimum CGPA"], ["max_backlogs", "Maximum backlogs"],
  ["branches", "Branches"], ["rounds", "Rounds"], ["bond_months", "Bond (months)"], ["bond_details", "Bond details"], ["skills", "Skills"],
  ["description", "Description"],
];
const COMPANY_FIELDS: [string, string][] = [
  ["name", "Name"], ["short_name", "Short name"], ["industry", "Industry"], ["website", "Website"], ["headquarters", "Headquarters"],
  ["hr_name", "HR contact"], ["hr_email", "HR email"], ["hr_phone", "HR phone"], ["hiring_roles", "Hiring roles"], ["about", "About"], ["active", "Active"],
];

const show = (value: unknown) => {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

export default async function ApprovalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let r: ApprovalDetail;
  try {
    r = await approval(id);
  } catch (error) {
    if (error instanceof CampusError && error.status === 404) notFound();
    throw error;
  }
  const fields = r.kind === "company_update" ? COMPANY_FIELDS : DRIVE_FIELDS;
  const changed = r.changes ? Object.keys(r.changes) : [];
  return (
    <>
      <Link className="erp-back" href="/placement/approvals">
        ← Approvals
      </Link>
      <p className="erp-eyebrow">{APPROVAL_KIND[r.kind].toUpperCase()}</p>
      <h1>
        {r.kind === "company_update" ? "Company update" : r.title || "Untitled drive"} · <Link href={`/placement/companies/${r.companyId}`}>{r.company}</Link>
      </h1>
      <p className="own-meta">
        <span className={`cp-status cp-status-${r.status}`}>{APPROVAL_STATUS[r.status]}</span>
        <span>
          From <strong>{r.requester.name}</strong> on {shortDate(r.createdAt)}
        </span>
        <span>
          Owner <strong>{r.owner.name}</strong>
          {r.leadOwner.id !== r.owner.id ? ` (acquired by ${r.leadOwner.name})` : ""} since {shortDate(r.acquiredOn)}, {cohortLabel(r.acquiredCohort)}
        </span>
        {r.companyRequestId && <span>Sent by the company through the portal</span>}
      </p>
      {r.status === "pending" && r.delayed && (
        <p className="own-note" role="status">
          Waiting {Math.floor((r.waitingHours ?? 0) / 24)} days. Reminders go to the owner daily; it is never approved automatically.
        </p>
      )}
      {r.note && (
        <section className="erp-panel">
          <h2>Note from {r.requester.name}</h2>
          <p>{r.note}</p>
        </section>
      )}
      {r.comment && (
        <section className="erp-panel">
          <h2>Comment from {r.decidedBy?.name ?? r.owner.name}</h2>
          <p>{r.comment}</p>
        </section>
      )}
      <section className="erp-panel">
        <h2>{r.kind === "drive" ? "The drive" : "What changes"}</h2>
        {r.status === "pending" && r.changedSinceSubmit && (
          <p className="erp-form-error" role="alert">
            The details changed after this was sent. Approving will not publish anything; the officer will be asked to send it again.
          </p>
        )}
        <table className="erp-table own-diff">
          <thead>
            <tr>
              <th scope="col">Field</th>
              {r.kind !== "drive" && <th scope="col">Now</th>}
              <th scope="col">{r.kind === "drive" ? "Value" : "Proposed"}</th>
            </tr>
          </thead>
          <tbody>
            {fields
              .filter(([key]) => (r.kind === "drive" ? r.summary[key] !== undefined && r.summary[key] !== null && r.summary[key] !== "" : changed.includes(key)))
              .map(([key, label]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  {r.kind !== "drive" && <td>{show(r.current?.[key])}</td>}
                  <td>{show(r.kind === "drive" ? r.summary[key] : r.changes?.[key])}</td>
                </tr>
              ))}
          </tbody>
        </table>
        {r.driveId && (
          <p>
            <Link href={`/placement/drives/${r.driveId}`}>Open the drive</Link>
          </p>
        )}
      </section>
      {r.canDecide && <ApprovalDecision id={r.id} revision={r.revision} kind={r.kind} />}
      {r.canWithdraw && <WithdrawApproval id={r.id} />}
      {r.history.length > 0 && (
        <section className="erp-panel">
          <h2>History</h2>
          <ol className="pf-history">
            {r.history.map((e, i) => (
              <li key={i}>
                <time dateTime={e.at}>{shortDate(e.at)}</time>
                <span>
                  {eventText({ kind: e.kind, actor: e.actor })}
                  {e.comment ? `: “${e.comment}”` : ""}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
