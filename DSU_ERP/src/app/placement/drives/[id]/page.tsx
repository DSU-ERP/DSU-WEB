import Link from "next/link";
import { notFound } from "next/navigation";
import { insightsAllowed, officerSession, placementRead } from "@/features/placement/lib/server";
import { label, queryFrom, text, type Report, type Row } from "@/features/placement/lib/types";
import { RecordHeader, RecordStatus } from "@/features/placement/components/RecordHeader";
import { companyOwnership } from "@/features/placement/lib/ownership";
import { SubmitDriveForApproval } from "@/features/placement/components/Ownership";
import { DriveCreator } from "@/features/placement/components/DriveImport";
import { DriveCandidates } from "@/features/placement/components/DriveCandidates";
import { DeleteRecord } from "@/features/placement/components/Controls";
import { Metrics, Filters, Pagination } from "@/features/placement/components/UI";
import { DriveDetails } from "@/features/placement/components/DriveDetails";
import { DriveAudiencePanel } from "@/features/placement/components/CompanyRequests";
import { driveAudience, driveRounds } from "@/features/placement/lib/company";
import { RoundSchedulePanel } from "@/features/placement/components/RoundSchedule";
export default async function DrivePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await officerSession();
  const { id } = await params;
  if (id !== "new" && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const raw = await searchParams;
  const query = queryFrom(raw);
  const preselected = typeof raw.company === "string" && /^[0-9a-f-]{36}$/i.test(raw.company) ? raw.company : undefined;
  const companies = await placementRead<Report>("companies", {
    active: "true",
    limit: "100",
  });
  for (
    let page = 2;
    page <= Math.ceil(companies.pagination.total / 100);
    page++
  ) {
    const more = await placementRead<Report>("companies", {
      active: "true",
      limit: "100",
      page: String(page),
    });
    companies.rows.push(...more.rows);
  }
  if (id === "new")
    return (
      <>
        <Link className="erp-back" href="/placement/drives">
          ← Drives
        </Link>
        <h1>Create a placement drive</h1>
        {companies.rows.length ? (
          <DriveCreator
            companies={companies.rows}
            options={companies.options}
            defaultCompany={preselected}
          />
        ) : (
          <p>
            Add an active recruiting company before creating a drive.{" "}
            <Link href="/placement/companies/new">Add a company</Link>
          </p>
        )}
      </>
    );
  const [report, audience, rounds] = await Promise.all([
    placementRead<Report>("drive", { ...query, id }),
    // Older backends have no audience endpoint; the drive page still works.
    driveAudience(id).catch(() => null),
    driveRounds(id).catch(() => null),
  ]);
  const drive = report.drive as Row;
  // Permanent ownership: an older backend has no endpoint, and the page still works.
  const ownership = typeof drive.company_id === "string" ? await companyOwnership(drive.company_id).catch(() => null) : null;
  const driveRequests = ownership?.requests.filter((r) => r.driveId === id) ?? [];
  const pending = driveRequests.find((r) => r.status === "pending") ?? null;
  const approvedBy = driveRequests.find((r) => r.status === "approved" && r.kind === "drive") ?? null;
  const needsOwner = !!ownership?.owned && !ownership.mine && drive.published !== true && drive.status !== "cancelled";
  if (!companies.rows.some((c) => c.id === drive.company_id))
    companies.rows.unshift({
      id: drive.company_id,
      name: `${report.company} (inactive)`,
    });
  // Opened from a company's page: go back there rather than to all drives.
  const fromCompany = raw.from === "company" && typeof drive.company_id === "string";
  return (
    <>
      {fromCompany ? (
        <Link className="erp-back" href={`/placement/companies/${drive.company_id}`}>
          ← {text(report.company)}
        </Link>
      ) : (
        <Link className="erp-back" href="/placement/drives">
          ← Drives
        </Link>
      )}
      <RecordHeader
        company={text(report.company)}
        companyHref={typeof drive.company_id === "string" ? `/placement/companies/${drive.company_id}` : undefined}
        role={text(drive.title)}
        meta={[
          `Batch ${text(drive.batch)}`,
          `${text(drive.package_lpa)} LPA`,
          ...(drive.status ? [<RecordStatus key="status">{label(String(drive.status))}</RecordStatus>] : []),
          ...(drive.job_category ? [text(drive.job_category)] : []),
          ...(drive.employment_type
            ? [drive.employment_type === "internship-ppo" ? "Internship + PPO" : label(String(drive.employment_type))]
            : []),
        ]}
      />
      {ownership?.owned && (
        <p className="own-meta">
          <span>
            Lead given by <strong>{ownership.leadOwner?.name}</strong>
          </span>
          {approvedBy && (
            <span>
              Brought by <strong>{approvedBy.requester.name}</strong> · approved by <strong>{approvedBy.decidedBy?.name}</strong>
            </span>
          )}
          {!ownership.mine && ownership.owner && <span>Owner: {ownership.owner.name}</span>}
        </p>
      )}
      {needsOwner && ownership?.owner && (
        <SubmitDriveForApproval driveId={id} owner={ownership.owner.name} pendingId={pending?.id ?? null} />
      )}
      {drive.published !== true && drive.status !== "cancelled" && !pending && (
        <p className="po-draft-note" role="note">
          <strong>Draft.</strong> Students cannot see this drive and nobody has been notified. Choose Edit under Role details,
          tick &ldquo;Publish to students&rdquo; and save to notify every eligible student.
        </p>
      )}
      <DriveDetails
        drive={drive}
        company={report.company}
        editor={{
          companies: companies.rows,
          options: report.options,
          note: audience?.audienceMode
            ? "This drive has a chosen audience. The CGPA, backlog and branch fields are shown to students for reference; who can apply is decided by the audience."
            : undefined,
        }}
      />
      {(() => {
        const counts = report.counts as Row;
        const openings = Number(counts.openings) || 0;
        const hired = Number(counts.placed) || 0;
        const rounds = Array.isArray(drive.rounds) ? drive.rounds.length : 0;
        return (
          <section className="erp-panel po-hiring">
            <h2>Hiring progress</h2>
            <p className="erp-muted">
              {openings
                ? `${hired} of ${openings} openings filled`
                : `${hired} placed · no opening count recorded`}
              {` · ${Number(counts.rounds_conducted) || 0} of ${rounds} rounds conducted`}
              {` · ${Number(counts.selected) || 0} selected · ${Number(counts.active_offers) || 0} active offers`}
            </p>
            {openings > 0 && (
              <progress max={openings} value={Math.min(hired, openings)} aria-label="Openings filled" />
            )}
          </section>
        );
      })()}
      <Metrics
        data={report.counts as Row}
        keys={[
          "eligible",
          "notified",
          "invited",
          "interested",
          "not-interested",
          "registered",
          "selected",
          "placed",
          "openings",
        ]}
      />
      {audience && <DriveAudiencePanel driveId={id} state={audience} />}
      {rounds && rounds.length > 0 && (
        <RoundSchedulePanel
          driveId={id}
          rounds={rounds}
          closed={drive.status === "cancelled" || drive.status === "completed"}
        />
      )}
      <Filters
        path={`drives/${id}`}
        query={query}
        fields={[
          { key: "search" },
          {
            key: "pool",
            title: "Student pool",
            options: [
              "eligible",
              "invited",
              "interested",
              "not-interested",
              "registered",
              "selected",
              "blocked",
            ],
          },
          {
            key: "round",
            title: "Current round",
            options: (drive.rounds as string[]).map((_, i) => String(i + 1)),
          },
        ]}
      />
      <section className="erp-panel">
        <DriveCandidates
          key={JSON.stringify(report.rows)}
          drive={drive}
          rows={report.rows}
        />
        <Pagination report={report} path={`drives/${id}`} query={query} />
      </section>
      {/* Only the officer who posted the drive, or the Chief, may delete it (the database enforces this too). */}
      {(drive.submitted_by ? drive.submitted_by === session.id : false) || (await insightsAllowed()) ? (
        <DeleteRecord kind="drive" record={drive} back="/placement/drives" />
      ) : null}
    </>
  );
}
