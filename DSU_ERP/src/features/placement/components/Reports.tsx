import Link from "next/link";
import { DeleteRowButton } from "./DeleteRowButton";
import { ArrivalBadge, DriveStatusBadge } from "./DriveStatusBadge";
import {
  Facts,
  Filters,
  Metrics,
  Pagination,
  Table,
  offerColumns,
  offerListColumns,
  type Column,
  type Filter,
} from "./UI";
import {
  href,
  label,
  number,
  text,
  OFFER_CATEGORIES,
  PACKAGES,
  type Query,
  type Report,
  type Row,
  type Section,
} from "@/features/placement/lib/types";
import {
  directoryHref,
  formatCgpa,
  formatCount,
  formatPercent,
  isCategory,
} from "@/features/placement/lib/intelligence";
import { andMore, driveMonths, range } from "@/features/placement/lib/drive-columns";
import { DRIVE_STATUSES, DRIVE_STATUS_LABELS } from "@/features/placement/lib/drive-status";
const rows = (value: unknown): Row[] =>
  Array.isArray(value) ? (value as Row[]) : [];
const numeric = (keys: string[]): Column[] =>
  keys.map((key) => ({ key, numeric: true }));
export function ReportFilters({
  section,
  data,
  query,
}: {
  section: Section;
  data: Report;
  query: Query;
}) {
  const fields: Filter[] = [{ key: "search" }];
  if (section !== "companies")
    fields.push({
      key: "batch",
      title: "Passing-out batch",
      options: data.options.batches,
    });
  if (!["companies", "drives", "company-reports"].includes(section))
    fields.push({
      key: "department",
      title: "Branch",
      options: data.options.departments,
    });
  if (section === "companies")
    fields.push(
      { key: "industry", options: data.options.industries },
      { key: "active", title: "Status", options: ["true", "false"], optionLabels: { true: "Active", false: "Inactive" } },
    );
  if (section === "drives")
    fields.push(
      // The list opens on current drives; past ones are one choice away.
      { key: "status", options: [...DRIVE_STATUSES, "all"], blankLabel: "Current (in progress and on hold)", optionLabels: { ...DRIVE_STATUS_LABELS, all: "All drives" } },
      { key: "package", title: "Package category", options: PACKAGES },
    );
  if (["offers", "departments"].includes(section))
    fields.push(
      {
        key: "status",
        title: "Offer status",
        options: ["offered", "accepted", "declined", "revoked"],
      },
      { key: "package", title: "Package category", options: OFFER_CATEGORIES },
      {
        key: "inactive",
        title: "Include inactive offers",
        options: ["true", "false"],
        optionLabels: { true: "Yes", false: "No" },
        defaultValue: section === "offers" ? "true" : "false",
      },
    );
  if (section === "multiple-offers")
    fields.push({ key: "package", title: "Offer category", options: OFFER_CATEGORIES });
  if (section === "tests")
    fields.push(
      { key: "classification", options: ["Basic", "Medium", "Advanced"] },
      {
        key: "violation",
        title: "Review indicators",
        options: ["flagged", "auto-submitted", "clean"],
      },
    );
  return <Filters path={section} query={query} fields={fields} />;
}
/** Internships apart from salaries: offers and monthly stipends, by branch. */
export function InternshipSection({ data, query }: { data: Report; query: Query }) {
  const branches = rows((data.internships as Row | undefined)?.departments);
  const stipend = (key: string, title: string): Column => ({ key, title, render: (r) => range(r[key], r[key], 0, "₹") });
  return (
    <section className="erp-panel" aria-labelledby="internships-heading">
      <h2 id="internships-heading">Internships</h2>
      {branches.length ? (
        <Table
          caption="Internships by branch"
          rows={branches}
          columns={[
            {
              key: "department",
              title: "Branch",
              link: (r) => href("offers", query, { department: typeof r.department === "string" ? r.department : "__missing__", package: "internship", page: undefined }),
            },
            ...numeric(["offers", "students"]),
            stipend("average", "Average stipend"),
            stipend("median", "Median stipend"),
            stipend("highest", "Highest stipend"),
          ]}
        />
      ) : (
        <p className="erp-muted">No internship offers match these filters.</p>
      )}
      <p className="po-note">Active internship offers only, with stipends per month. Internships that lead to a job offer (PPO) have a salary, so they count in the package figures instead.</p>
    </section>
  );
}
export function ReportBody({
  section,
  data,
  query,
}: {
  section: Section;
  data: Report;
  query: Query;
}) {
  const list = data.rows || [];
  if (section === "companies")
    return (
      <section className="erp-panel po-dense">
        <Table
          caption="Recruiting companies"
          rows={list}
          columns={[
            {
              key: "name",
              title: "Company name",
              render: (r) => (
                <span className="po-company-cell">
                  <Link href={`/placement/companies/${r.id}`}>{text(r.name)} ↗</Link>
                  <ArrivalBadge value={r.arrival} />
                  {r.active === false && <span className="po-status">Inactive</span>}
                </span>
              ),
            },
            // One row per company: its latest drive, then how many others differ.
            { key: "role", title: "Job role", render: (r) => andMore(r.role, r.more_roles) },
            { key: "stipend", title: "Stipend (per month)", render: (r) => range(r.stipend_min, r.stipend_max, 0, "₹") },
            { key: "package", title: "CTC (LPA)", render: (r) => range(r.package_min, r.package_max) },
            { key: "location", render: (r) => andMore(r.location, r.more_locations) },
            {
              key: "selected",
              title: "Selects",
              // Once a drive has ended, the number opens the students selected.
              render: (r) =>
                Number(r.selected) > 0 && Number(r.drives_ended) > 0 ? (
                  <Link href={`/placement/companies/${r.id}#selected-students`} aria-label={`${number(r.selected)} students selected by ${text(r.name)}. Show the list`}>
                    {number(r.selected)} ↗
                  </Link>
                ) : (
                  number(r.selected ?? 0)
                ),
            },
            { key: "industry" },
            { key: "owner", title: "Ownership", render: (r) => (r.owner ? String(r.owner) : "Unowned") },
            {
              key: "delete",
              title: "Actions",
              // The company's owner, or the Chief, may delete it.
              render: (r) =>
                r.can_delete ? (
                  <DeleteRowButton kind="company" id={String(r.id)} name={String(r.name ?? "")} drives={Number(r.drive_total ?? 0)} students={Number(r.student_total ?? 0)} />
                ) : null,
            },
          ]}
        />
        <Pagination report={data} path={section} query={query} />
      </section>
    );
  if (section === "drives")
    return (
      <section className="erp-panel">
        <Table
          caption="Placement drives"
          rows={list}
          columns={[
            { key: "company", title: "Company name" },
            {
              key: "title",
              title: "Role",
              link: (r) => `/placement/drives/${r.id}`,
            },
            {
              key: "employment_type",
              title: "Type",
              render: (r) => label(String(r.employment_type || "")) || "—",
            },
            { key: "package_lpa", title: "Package (CTC, LPA)", numeric: true },
            { key: "batch" },
            { key: "category", title: "Offer category" },
            { key: "status", render: (r) => <DriveStatusBadge value={r} /> },
            { key: "owner", title: "Owner", render: (r) => (r.owner ? String(r.owner) : "Unowned") },
            { key: "posted_by", title: "Posted by", render: (r) => (r.posted_by ? String(r.posted_by) : "Imported") },
            {
              key: "delete",
              title: "Actions",
              // The officer who posted the drive, or the Chief, may delete it.
              render: (r) =>
                r.can_delete ? (
                  <DeleteRowButton kind="drive" id={String(r.id)} name={String(r.title ?? "")} students={Number(r.registered ?? 0)} />
                ) : null,
            },
          ]}
        />
        <Pagination report={data} path={section} query={query} />
      </section>
    );
  if (section === "offers")
    return (
      <>
        <Metrics
          data={{
            // Totals over every matching offer; the rows below are one page.
            offers: data.pagination?.total ?? list.length,
            ...data.summary,
          }}
          keys={["offers", "accepted", "active"]}
        />
        <section className="erp-panel po-dense">
          <Table
            caption="Placement offers"
            rows={list}
            columns={offerListColumns}
          />
          <p className="po-note">
            Open a student to see their full details, record a decision or correct an
            offer. Declined and revoked offers stay in the history and no longer count
            toward a student&apos;s placement category.
          </p>
          <Pagination report={data} path={section} query={query} />
        </section>
      </>
    );
  if (section === "departments") {
    const departments = rows(data.departments);
    return (
      <>
        <div className="po-card-grid">
          {["placement_percentage", "average", "median", "highest"].map(
            (metric) => {
              const leader = departments
                .filter((d) => d[metric] !== null && d[metric] !== undefined)
                .sort(
                  (a, b) =>
                    Number(b[metric]) - Number(a[metric]) ||
                    text(a.department).localeCompare(text(b.department)),
                )[0];
              return (
                <article key={metric} className="po-card">
                  <p className="erp-muted">Leading {label(metric)}</p>
                  <h2>{text(leader?.department)}</h2>
                  <strong>
                    {number(leader?.[metric], 2)}
                    {leader && (metric === "placement_percentage" ? "%" : " LPA")}
                  </strong>
                </article>
              );
            },
          )}
        </div>
        <section className="erp-panel">
          <Table
            caption="Department placement intelligence"
            rows={departments}
            columns={[
              {
                key: "department",
                title: "Branch",
                render: (r) => (
                  <Link
                    href={href("offers", query, {
                      department:
                        typeof r.department === "string" ? r.department : "__missing__",
                      page: undefined,
                    })}
                  >
                    {text(r.department)} ↗
                  </Link>
                ),
              },
              ...numeric([
                "total",
                "eligible",
                "placed",
                "eligible_placed",
                "placement_percentage",
                "offers",
                "accepted",
                "offers_per_student",
                "acceptance_percentage",
                "minimum",
                "highest",
                "average",
                "median",
                "p75",
                "p90",
                "dream_and_above",
                "dream_share",
              ]),
              { key: "leading_company" },
            ]}
          />
          <p className="po-note">
            Packages are per recorded offer, in LPA. Internships count as offers and
            placements, but they pay a stipend, so they are left out of the package
            figures and shown below. Select a branch to open its individual offer
            records. Filters also apply to the leaders above.
          </p>
        </section>
        <InternshipSection data={data} query={query} />
      </>
    );
  }
  if (section === "multiple-offers")
    return (
      <>
        <Metrics
          data={data.summary}
          keys={["students", "maximum_offers", "average_offers"]}
        />
        <section className="erp-panel">
          <Table
            caption="Students with multiple offers"
            rows={list}
            columns={[
              {
                key: "usn",
                title: "USN",
                link: (r) => `/placement/students/${r.student_id}`,
              },
              { key: "name" },
              { key: "department", title: "Branch" },
              ...numeric(["offers", "highest"]),
              { key: "current_category" },
            ]}
            details={(r) => (
              <Table
                caption="All offer history"
                rows={rows(r.history)}
                columns={offerColumns.filter(
                  (c) => !["usn", "name", "department"].includes(c.key),
                )}
              />
            )}
          />
          <p className="po-note">
            History includes declined and revoked offers, so not every offer
            listed is currently active or accepted.
          </p>
          <Pagination report={data} path={section} query={query} />
        </section>
      </>
    );
  if (section === "company-reports") {
    const companies = rows(data.companies).filter(r => !query.search || String(r.name).toLowerCase().includes(query.search.toLowerCase()));
    const summary: Row = {companies: companies.filter(r => Number(r.drives)>0).length};
    for (const metric of ["drives","selected","accepted"]) summary[metric] = companies.reduce((total,r)=>total+Number(r[metric]||0),0);
    return (
      <>
        <Metrics
          data={summary}
          keys={["companies", "drives", "selected", "accepted"]}
        />
        <section className="erp-panel">
          <Table
            caption="Company recruitment performance"
            rows={companies}
            columns={[
              {
                key: "name",
                // The company's page lists every drive and who was selected.
                link: (r) => `/placement/companies/${r.id}`,
              },
              { key: "industry", title: "Industry / Sector", render: (r) => (r.industry ? String(r.industry) : "—") },
              { key: "drive_months", title: "Drive month", render: (r) => driveMonths(r.drive_months) },
              { key: "stipend", title: "Stipend (per month)", render: (r) => range(r.stipend_min, r.stipend_max, 0, "₹") },
              { key: "package", title: "Package (CTC, LPA)", render: (r) => range(r.package_min, r.package_max) },
              ...numeric([
                "drives",
                "registered",
                "selected",
                "accepted",
                "regular",
                "dream",
                "super_dream",
                "mega",
              ]),
              // Owner and poster always come last.
              { key: "owner", title: "Owner", render: (r) => (r.owner ? String(r.owner) : "Unowned") },
              {
                key: "posted_by",
                title: "Posted by",
                render: (r) => (r.posted_by ? String(r.posted_by) : Number(r.drives) > 0 ? "Imported" : "—"),
              },
            ]}
          />
        </section>
      </>
    );
  }
  if (section === "batch")
    return (
      <>
        <Metrics
          data={data.summary}
          keys={["students", "valid", "unclassified", "average", "eligible"]}
        />
        <div className="po-card-grid">
          {rows(data.categories).map((c) => {
            const count = Number(c.count) || 0,
              eligible = Number(c.eligible) || 0;
            return (
              <article key={text(c.id)} className="po-card po-category-card">
                <h2>{text(c.name)}</h2>
                <p className="erp-muted">CGPA {text(c.conditionLabel)}</p>
                <strong>
                  {formatCount(count)} <small>students</small>
                </strong>
                <dl className="po-facts">
                  <div>
                    <dt>Share of cohort</dt>
                    <dd>{formatPercent(c.percentage ?? 0, 1)}</dd>
                  </div>
                  <div>
                    <dt>Average CGPA</dt>
                    <dd>{count ? formatCgpa(c.average) : "No students"}</dd>
                  </div>
                  <div>
                    <dt>Placement eligible</dt>
                    <dd>{formatCount(eligible)}</dd>
                  </div>
                  <div>
                    <dt>Eligibility rate</dt>
                    <dd>
                      {count ? formatPercent((100 * eligible) / count, 1) : "No students"}
                    </dd>
                  </div>
                </dl>
                <div className="po-card-actions">
                  {isCategory(c.id) && (
                    <Link
                      className="erp-primary"
                      href={directoryHref(c.id, {
                        batch: query.batch,
                        department: query.department,
                      })}
                    >
                      View ranked students
                    </Link>
                  )}
                  <a
                    className="erp-secondary"
                    download
                    href={href("export/students", query, {
                      category: String(c.id),
                      page: undefined,
                    })}
                  >
                    Export CSV ↓
                  </a>
                </div>
              </article>
            );
          })}
        </div>
        <p className="po-note">
          Baseline eligible: {data.options.policy.label}. Missing or invalid
          CGPA is unclassified.
        </p>
        <section className="erp-panel">
          <h2>Branch breakdown</h2>
          <Table
            caption="Batch academic summary"
            rows={list}
            columns={[
              { key: "department", title: "Branch", link: row => href("batch", query, { department: String(row.department ?? "__missing__"), page: undefined }) },
              ...numeric([
                "total",
                "male",
                "female",
                "other_gender",
                "dsat",
                "cet",
                "comedk",
                "unigauge",
                "dcet",
                "management",
                "other_quota",
                "at_least_six",
                "below_six",
                "eligible",
                "not_eligible",
                "unclassified",
                "average",
              ]),
            ]}
          />
        </section>
        <section className="erp-panel">
          <h2>CGPA distribution</h2>
          <Table
            caption="CGPA statistical bands"
            rows={rows(data.distribution)}
            columns={[{ key: "band" }, ...numeric(["total"])]}
          />
        </section>
      </>
    );
  if (section === "tests")
    return (
      <>
        <Metrics
          data={data.summary}
          keys={[
            "participants",
            "average_score",
            "average_percentage",
            "flagged",
            "auto_submitted",
          ]}
        />
        <p className="po-note">
          Scores use the latest completed attempt per tier, ordered by
          completion time. Recorded security indicators identify attempts for
          review; they do not establish misconduct. Test classifications are
          separate from academic CGPA categories.
        </p>
        <section className="erp-panel">
          <Table
            caption="Completed placement assessments"
            rows={list}
            columns={[
              { key: "rank", numeric: true },
              {
                key: "usn",
                title: "USN",
                link: (r) => `/placement/students/${r.id}`,
              },
              { key: "name" },
              { key: "department" },
              ...numeric([
                "combined_score",
                "maximum_score",
                "percentage",
                "time_seconds",
              ]),
              { key: "qualified_tier2", title: "Tier 2 qualified" },
              { key: "classification" },
              { key: "flagged", title: "Flagged for review" },
              { key: "auto_submitted" },
            ]}
            details={(r) => (
              <>
                {rows(r.attempts).map((a) => (
                  <section key={text(a.id)}>
                    <h3>
                      {text(a.assessment_name)} · Tier {text(a.tier)}
                    </h3>
                    <Facts
                      data={{
                        score: a.score,
                        max_score: a.max_score,
                        time_seconds: a.time_seconds,
                        completed_at: a.completed_at,
                        ...(a.indicators as Row),
                      }}
                    />
                  </section>
                ))}
              </>
            )}
          />
          <Pagination report={data} path={section} query={query} />
        </section>
      </>
    );
  return null;
}
