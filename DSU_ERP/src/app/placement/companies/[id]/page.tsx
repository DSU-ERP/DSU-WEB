import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { officerSession, placementRead, placementRecord } from "@/features/placement/lib/server";
import { text, type Report, type Row } from "@/features/placement/lib/types";
import { DeleteRecord } from "@/features/placement/components/Controls";
import { CompanyEditorForm } from "@/features/placement/components/CompanyEditorForm";
import { Metrics, Pagination, Table } from "@/features/placement/components/UI";
import { SelectedStudents } from "@/features/placement/components/SelectedStudents";
import { ArrivalBadge, DriveStatusBadge } from "@/features/placement/components/DriveStatusBadge";
import { CompanyAccessPanel } from "@/features/placement/components/CompanyRequests";
import { companyAccess } from "@/features/placement/lib/company";
import { companyOwnership, handoverOfficers } from "@/features/placement/lib/ownership";
import { OwnershipPanel } from "@/features/placement/components/Ownership";
import { RecordHeader, RecordStatus } from "@/features/placement/components/RecordHeader";
export default async function CompanyEditor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await officerSession();
  const { id } = await params;
  // Companies are added by creating a drive for them (type the new name there).
  if (id === "new") redirect("/placement/drives/new");
  const newRecord = false;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  // A new company has no record to carry the campus options, so read them from the list.
  const company = newRecord ? {} : await placementRecord<Row>("company", { id });
  const options = (newRecord
    ? (await placementRead<Report>("companies", { limit: "1" })).options
    : (company as Row & { options?: Report["options"] }).options) as Report["options"] | undefined;
  // Pages of the selected-students list.
  const page = String((await searchParams).page ?? "");
  const query: Record<string, string> = /^[1-9]\d{0,4}$/.test(page) ? { page } : {};
  const departments = Array.isArray(options?.departments) ? options.departments : [];
  // Who already has company-portal access (invitations are made from Companies → Invite a company).
  const [drives, access, ownership, officers, selected] = newRecord
    ? [null, null, null, [], null]
    : await Promise.all([
        placementRead<Report>("drives", { company: id, limit: "100" }),
        companyAccess(id).catch(() => null),
        // Ownership is shown when available; an older backend just omits the panel.
        companyOwnership(id).catch(() => null),
        handoverOfficers().catch(() => []),
        placementRead<Report>("selected-students", { company: id, limit: "100", ...query }),
      ]);
  const rows = drives?.rows || [];
  const website = typeof company.website === "string" && /^https?:\/\//i.test(company.website) ? company.website : null;
  const totals: Row = {
    drives: rows.length,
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
            <ArrivalBadge key="arrival" value={company.arrival} />,
            ...(company.active === false ? [<RecordStatus key="status">Inactive</RecordStatus>] : []),
            ...(company.industry ? [text(company.industry)] : []),
            ...(company.headquarters ? [text(company.headquarters)] : []),
            ...(website ? [<a key="web" href={website} target="_blank" rel="noopener noreferrer">{website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</a>] : []),
          ]}
        />
      )}
      {!newRecord && (
        <>
          <Metrics data={totals} keys={["drives", "selected", "rounds"]} links={{ drives: "#company-drives", selected: "#selected-students" }} />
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
                  { key: "status", render: (r) => <DriveStatusBadge value={r} /> },
                  {
                    key: "rounds",
                    title: "Rounds",
                    render: (r) => (Array.isArray(r.rounds) ? r.rounds.length : 0),
                  },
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
          <SelectedStudents
            rows={selected?.rows ?? []}
            showRole
            empty="The students selected by this company are listed here once a drive is completed."
          >
            {selected && <Pagination report={selected} path={`companies/${id}`} query={query} />}
          </SelectedStudents>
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
      {/* The company's owner, or the Chief, may delete it. */}
      {!newRecord && Boolean(company.can_delete) && (
        <DeleteRecord
          kind="company"
          record={company}
          back="/placement/companies"
          students={Number(company.student_total ?? 0)}
        />
      )}
    </>
  );
}
