import Link from "next/link";
import { redirect } from "next/navigation";
import { insightsAllowed, officerSession } from "@/features/placement/lib/server";
import { ownershipOverview } from "@/features/placement/lib/ownership";
import { ApprovalItems } from "@/features/placement/components/Ownership";
import { APPROVAL_STATUS, cohortLabel, eventText, shortDate, type ApprovalStatus } from "@/features/placement/lib/ownership-types";
import "../../performance.css";

export const metadata = { title: "Company ownership · DSU Placements" };

// Chief Placement Officer only, and read-only: nobody can override an owner.
export default async function OwnershipPage() {
  await officerSession();
  if (!(await insightsAllowed())) redirect("/placement/approvals");
  const data = await ownershipOverview();
  return (
    <>
      <p className="erp-eyebrow">TEAM</p>
      <h1>Company ownership</h1>
      <p className="erp-muted cp-lede">
        Who acquired each company and who approves for it now. This view is read-only: ownership, credit and approvals cannot be changed or
        bypassed by anyone, including the Chief. A delayed request can only be followed up with its owner.
      </p>
      <section className="erp-panel">
        <h2>Requests</h2>
        <p className="own-meta">
          {(Object.keys(APPROVAL_STATUS) as ApprovalStatus[]).map((s) => (
            <span key={s}>
              {APPROVAL_STATUS[s]}: <strong>{data.counts[s] ?? 0}</strong>
            </span>
          ))}
        </p>
        {data.delayed.length > 0 ? (
          <>
            <h3>Delayed (over 48 hours)</h3>
            <ApprovalItems rows={data.delayed} />
          </>
        ) : (
          <p className="erp-muted">No request has waited more than 48 hours.</p>
        )}
      </section>
      <section className="erp-panel">
        <h2>Officers</h2>
        <table className="erp-table">
          <thead>
            <tr>
              <th scope="col">Officer</th>
              <th scope="col" className="own-num">Acquired</th>
              <th scope="col" className="own-num">Owns now</th>
              <th scope="col" className="own-num">Assisted (approved)</th>
              <th scope="col" className="own-num">To decide</th>
              <th scope="col" className="own-num">Delayed</th>
              <th scope="col" className="own-num">Waiting on others</th>
            </tr>
          </thead>
          <tbody>
            {data.officers.map((o) => (
              <tr key={o.id}>
                <th scope="row">
                  <Link href={`/placement/team/officers/${o.id}`}>{o.name}</Link>
                  {o.active ? "" : " (inactive)"}
                </th>
                <td className="own-num">{o.acquired}</td>
                <td className="own-num">{o.owns}</td>
                <td className="own-num">{o.assisted}</td>
                <td className="own-num">{o.toDecide}</td>
                <td className="own-num">{o.delayed}</td>
                <td className="own-num">{o.sentPending}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="erp-panel">
        <h2>Owned companies</h2>
        {data.owners.length ? (
          <table className="erp-table">
            <thead>
              <tr>
                <th scope="col">Company</th>
                <th scope="col">Owner</th>
                <th scope="col">Acquired by</th>
                <th scope="col">Acquired</th>
                <th scope="col" className="own-num">Seasons</th>
                <th scope="col" className="own-num">Drives</th>
                <th scope="col" className="own-num">Assisted drives</th>
                <th scope="col" className="own-num">Waiting</th>
              </tr>
            </thead>
            <tbody>
              {data.owners.map((o) => (
                <tr key={o.companyId}>
                  <th scope="row">
                    <Link href={`/placement/companies/${o.companyId}`}>{o.company}</Link>
                    {o.active ? "" : " (inactive)"}
                  </th>
                  <td>{o.owner}</td>
                  <td>{o.leadOwner}</td>
                  <td>
                    {shortDate(o.acquiredOn)} · {cohortLabel(o.acquiredCohort)}
                  </td>
                  <td className="own-num">{o.seasons}</td>
                  <td className="own-num">{o.drives}</td>
                  <td className="own-num">{o.assistedDrives}</td>
                  <td className="own-num">{o.pending}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="erp-muted">No company has an owner yet. A company is acquired when an officer&apos;s outreach first converts it.</p>
        )}
      </section>
      <section className="erp-panel">
        <h2>Blocked attempts</h2>
        {data.conflicts.length ? (
          <ol className="pf-history">
            {data.conflicts.map((c, i) => (
              <li key={i}>
                <time dateTime={c.at}>{shortDate(c.at)}</time>
                <span>
                  <Link href={`/placement/companies/${c.companyId}`}>{c.company}</Link>: {eventText({ kind: c.kind, actor: c.officer })}
                  {c.attempted ? ` as “${c.attempted}”` : ""}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="erp-muted">No duplicate registration or unapproved publish has been attempted.</p>
        )}
      </section>
      <section className="erp-panel">
        <h2>Recent activity</h2>
        <ol className="pf-history">
          {data.recent.map((e, i) => (
            <li key={i}>
              <time dateTime={e.at}>{shortDate(e.at)}</time>
              <span>
                <Link href={`/placement/companies/${e.companyId}`}>{e.company}</Link>: {eventText(e)}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
