import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { officerSession, placementRead } from "@/features/placement/lib/server";
import { text, type Report, type Row } from "@/features/placement/lib/types";
import { DeleteRecord } from "@/features/placement/components/Controls";
import { CompanyEditorForm } from "@/features/placement/components/CompanyEditorForm";
import { Metrics, Table } from "@/features/placement/components/UI";
import { CompanyAccessPanel } from "@/features/placement/components/CompanyRequests";
import { companyAccess } from "@/features/placement/lib/company";
import { companyOwnership, handoverOfficers } from "@/features/placement/lib/ownership";
import { OwnershipPanel } from "@/features/placement/components/Ownership";
import { RecordHeader, RecordStatus } from "@/features/placement/components/RecordHeader";
export default async function CompanyEditor({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await officerSession();
  const { id } = await params;
  // Companies are added by creating a drive for them (type the new name there).
  if (id === "new") redirect("/placement/drives/new");
  const newRecord = false;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  // A new company has no record to carry the campus options, so read them from the list.
  const company = newRecord ? {} : await placementRead<Row>("company", { id });
  const options = (newRecord
    ? (await placementRead<Report>("companies", { limit: "1" })).options
    : (company as Row & { options?: Report["options"] }).options) as Report["options"] | undefined;
  const departments = Array.isArray(options?.departments) ? options.departments : [];
  // Who already has company-portal access (invitations are made from Companies → Invite a company).
  const [drives, access, ownership, officers] = newRecord
    ? [null, null, null, []]
    : await Promise.all([
        placementRead<Report>("drives", { company: id, limit: "100" }),
        companyAccess(id).catch(() => null),
        // Ownership is shown when available; an older backend just omits the panel.
        companyOwnership(id).catch(() => null),
        handoverOfficers().catch(() => []),
      ]);
  const rows = drives?.rows || [];
  const website = typeof company.website === "string" && /^https?:\/\//i.test(company.website) ? company.website : null;
  const totals: Row = {
    drives: rows.length,
    openings: rows.reduce((sum, r) => sum + (Number(r.openings) || 0), 0),
    registered: rows.reduce((sum, r) => sum + (Number(r.registered) || 0), 0),
    selected: rows.reduce((sum, r) => sum + (Number(r.selected) || 0), 0),
    rounds: rows.reduce((sum, r) => sum + (Array.isArray(r.rounds) ? r.rounds.length : 0), 0),
  };
  return (
    <>
      <Link className="erp-back" href="/placement/companies">
        ← Companies
      </Link>
      {newRecord ? (
        <h1>Add a recruiting company</h1>
      ) : (
        <RecordHeader
          company={text(company.name)}
          meta={[
            ...(company.active === false ? [<RecordStatus key="status">Inactive</RecordStatus>] : []),
            ...(company.industry ? [text(company.industry)] : []),
            ...(company.headquarters ? [text(company.headquarters)] : []),
            ...(website ? [<a key="web" href={website} target="_blank" rel="noopener noreferrer">{website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</a>] : []),
          ]}
        />
      )}
      {!newRecord && (
        <>
          <Metrics data={totals} keys={["drives", "openings", "registered", "selected", "rounds"]} links={{ drives: "#company-drives" }} />
          <section id="company-drives" className="erp-panel po-anchor">
            <h2>Drives by this company</h2>
            {rows.length ? (
              <Table
                caption="Company drives"
                rows={rows}
                columns={[
                  { key: "title", title: "Role", link: (r) => `/placement/drives/${r.id}?from=company` },
                  { key: "job_category", title: "Job category" },
                  { key: "batch" },
                  { key: "package_lpa", title: "Package (LPA)", numeric: true },
                  { key: "category" },
                  { key: "status" },
                  {
                    key: "rounds",
                    title: "Rounds",
                    render: (r) => (Array.isArray(r.rounds) ? r.rounds.length : 0),
                  },
                  { key: "openings", numeric: true },
                  { key: "registered", numeric: true },
                  { key: "selected", numeric: true },
                ]}
              />
            ) : (
              <p className="erp-muted">No drives yet for this company.</p>
            )}
            <Link className="erp-secondary" href={`/placement/drives/new?company=${id}`}>
              Schedule a drive for this company
            </Link>
          </section>
          {ownership && <OwnershipPanel data={ownership} officers={officers} />}
          {access && (access.members.length > 0 || access.invites.length > 0) && (
            <CompanyAccessPanel
              companyId={id}
              companyName={text(company.name)}
              access={access}
              canInvite={false}
            />
          )}
        </>
      )}
      <CompanyEditorForm company={company} newRecord={newRecord} departments={departments} />
      {!newRecord && (
        <DeleteRecord
          kind="company"
          record={company}
          back="/placement/companies"
        />
      )}
    </>
  );
}
