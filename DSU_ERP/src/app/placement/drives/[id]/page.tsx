import Link from "next/link";
import { formatDate } from "@/shared/dates/format";
import { notFound } from "next/navigation";
import { activeCompanies, insightsAllowed, officerSession, placementRecord } from "@/features/placement/lib/server";
import { label, number, queryFrom, text, type Report, type Row } from "@/features/placement/lib/types";
import { RecordHeader, RecordStatus } from "@/features/placement/components/RecordHeader";
import { companyOwnership } from "@/features/placement/lib/ownership";
import { SubmitDriveForApproval } from "@/features/placement/components/Ownership";
import { DriveCreator } from "@/features/placement/components/DriveImport";
import { DriveCandidates } from "@/features/placement/components/DriveCandidates";
import { DeleteRecord } from "@/features/placement/components/Controls";
import { Metrics, Filters, Pagination } from "@/features/placement/components/UI";
import { DriveDetails } from "@/features/placement/components/DriveDetails";
import { DriveWalkthrough, type WalkthroughStep } from "@/features/placement/components/DriveWalkthrough";
import { AddDriveStudent } from "@/features/placement/components/AddDriveStudent";
import { driveAudience, driveRounds } from "@/features/placement/lib/company";
import { RoundSchedulePanel } from "@/features/placement/components/RoundSchedule";
import { StudentsList } from "@/features/placement/components/StudentsList";
import { SelectedStudents } from "@/features/placement/components/SelectedStudents";
import { DriveHold } from "@/features/placement/components/DriveHold";
import { driveStatus, driveStatusLabel } from "@/features/placement/lib/drive-status";
/** The students-list filter behind each drive figure. */
const TILE_POOLS: Record<string, string> = {
  eligible: "all-eligible",
  notified: "notified",
  registered: "registered",
  selected: "selected",
  placed: "placed",
};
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
  if (id === "new") {
    const companies = await activeCompanies();
    return (
      <>
        <Link className="erp-back" href="/placement/drives">
          ← Drives
        </Link>
        <h1>Create a placement drive</h1>
        <DriveCreator companies={companies.rows} options={companies.options} defaultCompany={preselected} />
      </>
    );
  }
  const [report, audience, rounds, selected] = await Promise.all([
    placementRecord<Report>("drive", { ...query, id }),
    // Older backends have no audience endpoint; the drive page still works.
    driveAudience(id).catch(() => null),
    driveRounds(id).catch(() => null),
    // Empty until the drive is completed.
    placementRecord<Report>("selected-students", { id, limit: "100" }),
  ]);
  const drive = report.drive as Row;
  // Permanent ownership: an older backend has no endpoint, and the page still works.
  const ownership = typeof drive.company_id === "string" ? await companyOwnership(drive.company_id).catch(() => null) : null;
  const driveRequests = ownership?.requests.filter((r) => r.driveId === id) ?? [];
  const pending = driveRequests.find((r) => r.status === "pending") ?? null;
  const approvedBy = driveRequests.find((r) => r.status === "approved" && r.kind === "drive") ?? null;
  const needsOwner = !!ownership?.owned && !ownership.mine && drive.published !== true && drive.status !== "cancelled";
  // The walkthrough's steps, each from the drive's live figures.
  const counts = report.counts as Row;
  const count = (key: string) => Number(counts[key]) || 0;
  const roundNames = Array.isArray(drive.rounds) ? (drive.rounds as unknown[]).map(String) : [];
  const day = (value: unknown) => (typeof value === "string" && value ? formatDate(value.slice(0, 10)) : null);
  const steps: WalkthroughStep[] = [
    {
      key: "role",
      title: "Role details",
      about: "The role, package, batch, dates, rounds and eligibility students see.",
      status: [day(drive.drive_date) ? `Drive on ${day(drive.drive_date)}` : "No drive date yet",
        day(drive.registration_deadline) ? `register by ${day(drive.registration_deadline)}` : "no registration deadline"].join(" · "),
      done: Boolean(drive.title && drive.batch && (drive.drive_date || drive.registration_deadline)),
      action: { label: "Edit drive", href: "#edit-drive" },
    },
    {
      key: "publish",
      title: "Publish",
      about: "Publishing shows the drive to students and notifies every eligible student.",
      status: drive.published === true
        ? `Published · ${count("eligible")} eligible student${count("eligible") === 1 ? "" : "s"}`
        : pending ? "Waiting for the company owner to approve publishing." : "Draft: students cannot see this drive yet.",
      done: drive.published === true,
      action: drive.published === true ? { label: "View role details", href: "#role-details" } : { label: "Publish to students", href: "#edit-drive" },
    },
    {
      key: "candidates",
      title: "Candidates",
      about: "Register students, one at a time or in bulk from the students list.",
      status: `${count("registered")} registered · ${count("eligible")} eligible`,
      done: count("registered") > 0,
      action: { label: "Add or register students", href: "#add-student" },
    },
    {
      key: "rounds",
      title: "Rounds",
      about: "Schedule each selection round, upload the company's shortlist and record results.",
      status: roundNames.length
        ? `${count("rounds_conducted")} of ${roundNames.length} rounds conducted (${roundNames.join(", ")})`
        : "No selection rounds yet.",
      done: roundNames.length > 0 && count("rounds_conducted") >= roundNames.length,
      action: roundNames.length && rounds && rounds.length ? { label: "Schedule rounds and shortlists", href: "#rounds" } : { label: "Add selection rounds", href: "#edit-drive" },
    },
    {
      key: "offers",
      title: "Offers",
      about: "Create offers for students who cleared every round.",
      status: `${count("selected")} selected · ${count("active_offers")} active offer${count("active_offers") === 1 ? "" : "s"}`,
      done: count("active_offers") > 0,
      action: { label: "Create offers", href: "#students-list" },
    },
  ];
  // Opened from a company's page: go back there rather than to all drives.
  const fromCompany = raw.from === "company" && typeof drive.company_id === "string";
  const chief = await insightsAllowed();
  const running = ["in-progress", "on-hold"].includes(driveStatus(drive) ?? "");
  // The company's owner or the Chief may pause a drive; anyone may when nobody owns the company.
  const canHold = running && drive.published === true && (!ownership?.owned || ownership.mine || chief);
  const canDelete = (drive.submitted_by ? drive.submitted_by === session.id : false) || chief;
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
          ...(drive.status ? [<RecordStatus key="status">{driveStatusLabel(drive)}</RecordStatus>] : []),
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
      {running && <DriveHold drive={drive} hold={(report.hold as Row | null) ?? null} canChange={canHold} />}
      <DriveWalkthrough steps={steps} />
      <DriveDetails
        drive={drive}
        company={report.company}
        editor={{
          options: report.options,
          note: audience?.audienceMode
            ? "This drive has a chosen audience. The CGPA, backlog and branch fields are shown to students for reference; who can apply is decided by the audience."
            : undefined,
        }}
      />
      <section className="erp-panel po-hiring">
        <h2>Hiring progress</h2>
        <p className="erp-muted">
          {`${count("placed")} placed · ${count("rounds_conducted")} of ${roundNames.length} rounds conducted · ${count("selected")} selected · ${count("active_offers")} active offers`}
        </p>
      </section>
      <Metrics
        data={report.counts as Row}
        // Each figure opens the students list filtered to exactly those students.
        links={Object.fromEntries(
          Object.entries(TILE_POOLS).map(([key, pool]) => [key, `/placement/drives/${id}?pool=${pool}#students-list`]),
        )}
        keys={[
          "eligible",
          "notified",
          "registered",
          "selected",
          "placed",
        ]}
      />
      <SelectedStudents
        rows={selected.rows}
        empty={drive.status === "completed" ? "No students were selected in this drive." : "The students selected are listed here once the drive is completed."}
      >
        {selected.pagination.total > selected.rows.length && (
          <p className="po-note">
            Showing the first {selected.rows.length} of {number(selected.pagination.total)}.{" "}
            <Link href={`/placement/drives/${id}?pool=selected#students-list`}>See all in the students list</Link>
          </p>
        )}
      </SelectedStudents>
      {rounds && rounds.length > 0 && (
        <div id="rounds" className="po-anchor">
        <RoundSchedulePanel
          driveId={id}
          rounds={rounds}
          closed={drive.status === "cancelled" || drive.status === "completed" || Boolean(drive.held_at)}
        />
        </div>
      )}
      <section id="add-student" className="erp-panel po-anchor" aria-label="Add a student">
        {drive.held_at ? (
          <>
            <h2>Add a student</h2>
            <p className="po-note" role="note">This drive is on hold. Resume it before adding students.</p>
          </>
        ) : drive.published ? (
          <AddDriveStudent driveId={id} />
        ) : (
          <>
            <h2>Add a student</h2>
            <p className="po-note" role="note">
              This drive is a draft, so students cannot open it. Publish it (Edit drive → tick “Publish to students” → Save)
              before adding students.
            </p>
          </>
        )}
      </section>
      {/* The full list sits last, closed until opened (or while a search, filter or page is chosen). */}
      <StudentsList
        id="students-list"
        open={["search", "pool", "round", "page"].some((key) => Boolean(query[key]))}
        total={Number(report.pagination?.total) || 0}
      >
        <Filters
          path={`drives/${id}`}
          query={query}
          fields={[
            { key: "search" },
            {
              key: "pool",
              title: "Student pool",
              options: [
                "all-eligible",
                "eligible",
                "notified",
                "registered",
                "selected",
                "placed",
                "blocked",
              ],
              optionLabels: {
                "all-eligible": "Eligible (all)",
                eligible: "Eligible, not registered",
                notified: "Notified",
                placed: "Placed",
                blocked: "Not eligible",
              },
            },
            {
              key: "round",
              title: "Current round",
              options: (drive.rounds as string[]).map((_, i) => String(i + 1)),
            },
          ]}
        />
        <DriveCandidates
          key={JSON.stringify(report.rows)}
          drive={drive}
          rows={report.rows}
          pagination={<Pagination report={report} path={`drives/${id}`} query={query} />}
          canRemove={canDelete}
        />
      </StudentsList>
      {/* Last on the page. Only the officer who posted the drive, or the Chief, may delete it (the database enforces this too). */}
      {canDelete ? <DeleteRecord kind="drive" record={drive} back="/placement/drives" students={count("registered")} /> : null}
    </>
  );
}
