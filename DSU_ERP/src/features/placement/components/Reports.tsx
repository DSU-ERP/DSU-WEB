import Link from "next/link";
import { DeleteRowButton } from "./DeleteRowButton";
import { ChangeForm } from "./Controls";
import { offerDecisions } from "@/features/placement/lib/registration-actions";
import {
  Facts,
  Filters,
  Metrics,
  Pagination,
  Table,
  offerColumns,
  type Column,
  type Filter,
} from "./UI";
import {
  href,
  label,
  number,
  text,
  PACKAGES,
  STATUSES,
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
import { driveMonth, driveMonths, range, selectedCtc } from "@/features/placement/lib/drive-columns";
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
      { key: "active", options: ["true", "false"] },
    );
  if (section === "drives")
    fields.push(
      // The list opens on current drives; past ones are one choice away.
      { key: "status", options: [...STATUSES, "all"], blankLabel: "Current (upcoming and ongoing)", optionLabels: { all: "All drives" } },
      { key: "package", title: "Package category", options: PACKAGES },
    );
  if (["offers", "departments"].includes(section))
    fields.push(
      {
        key: "status",
        title: "Offer status",
        options: ["offered", "accepted", "declined", "revoked"],
      },
      { key: "package", title: "Package category", options: PACKAGES },
      {
        key: "inactive",
        title: "Include inactive offers",
        options: ["true", "false"],
        defaultValue: section === "offers" ? "true" : "false",
      },
    );
  if (section === "multiple-offers")
    fields.push({ key: "package", title: "Offer category", options: PACKAGES });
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
      <section className="erp-panel">
        <Table
          caption="Recruiting companies"
          rows={list}
          columns={[
            { key: "name", link: (r) => `/placement/companies/${r.id}` },
            // Contact and profile details stay on each company's page.
            {
              key: "active",
              render: (r) => (r.active ? "Active" : "Inactive"),
            },
            ...numeric(["drives", "openings", "selected", "offers"]),
            {
              key: "delete",
              title: "Actions",
              render: (r) => <DeleteRowButton kind="company" id={String(r.id)} name={String(r.name ?? "")} />,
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
            {
              key: "title",
              title: "Role",
              link: (r) => `/placement/drives/${r.id}`,
            },
            { key: "company", title: "Company name" },
            { key: "industry", title: "Industry / Sector" },
            { key: "job_category", title: "Job category" },
            {
              key: "employment_type",
              title: "Type",
              render: (r) => label(String(r.employment_type || "")) || "—",
            },
            { key: "batch" },
            { key: "drive_date", title: "Drive month", render: (r) => driveMonth(r.drive_date) },
            { key: "status" },
            {
              key: "stipend_monthly",
              title: "Stipend (per month)",
              render: (r) => (r.stipend_monthly == null || r.stipend_monthly === "" ? "—" : `₹${number(r.stipend_monthly, 0)}`),
            },
            { key: "package_lpa", title: "Package (CTC, LPA)", numeric: true },
            { key: "registered", title: "Students applied", numeric: true },
            { key: "selected", title: "Students selected", numeric: true },
            { key: "selected_ctc", title: "Selected CTC (LPA)", render: selectedCtc },
            { key: "category", title: "Offer category" },
            { key: "owner", title: "Owner", render: (r) => (r.owner ? String(r.owner) : "Unowned") },
            { key: "posted_by", title: "Posted by", render: (r) => (r.posted_by ? String(r.posted_by) : "Imported") },
            {
              key: "delete",
              title: "Actions",
              // Only the officer who posted the drive, or the Chief, may delete it.
              render: (r) => (r.can_delete ? <DeleteRowButton kind="drive" id={String(r.id)} name={String(r.title ?? "")} /> : null),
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
            offers: data.pagination?.total ?? list.length,
            accepted: list.filter((r) => r.status === "accepted").length,
            active: list.filter((r) => ["offered", "accepted"].includes(String(r.status))).length,
          }}
          keys={["offers", "accepted", "active"]}
        />
        <section className="erp-panel">
          <Table
            caption="Placement offers"
            rows={list}
            columns={offerColumns}
            details={(r) => <OfferControls offer={r} />}
          />
          <p className="po-note">
            Accepted and offered offers are active. Declined and revoked offers
            stay in the history and no longer count toward a student&apos;s
            placement category.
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
                  <strong>{number(leader?.[metric], 2)}</strong>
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
            Packages are per recorded offer, in LPA. Select a branch to open its
            individual offer records. Filters also apply to the leaders above.
          </p>
        </section>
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
    for (const metric of ["drives","offers","accepted"]) summary[metric] = companies.reduce((total,r)=>total+Number(r[metric]||0),0);
    return (
      <>
        <Metrics
          data={summary}
          keys={["companies", "drives", "offers", "accepted"]}
        />
        <section className="erp-panel">
          <Table
            caption="Company recruitment performance"
            rows={companies}
            columns={[
              {
                key: "name",
                link: (r) =>
                  href("drives", query, {
                    company: String(r.id),
                    search: undefined,
                  }),
              },
              { key: "industry", title: "Industry / Sector", render: (r) => (r.industry ? String(r.industry) : "—") },
              { key: "drive_months", title: "Drive month", render: (r) => driveMonths(r.drive_months) },
              { key: "stipend", title: "Stipend (per month)", render: (r) => range(r.stipend_min, r.stipend_max, 0, "₹") },
              { key: "package", title: "Package (CTC, LPA)", render: (r) => range(r.package_min, r.package_max) },
              ...numeric([
                "drives",
                "registered",
                "selected",
                "offers",
                "hired",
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

/** What an officer can do with one offer: record a decision, or correct a mistake. */
function OfferControls({ offer: r }: { offer: Row }) {
  const decisions = offerDecisions(r.status);
  const reason = (
    <label>
      Reason for the correction
      <textarea name="reason" required minLength={5} maxLength={500} />
    </label>
  );
  return (
    <>
      {decisions.length > 0 && (
        <ChangeForm
          action="offer.decide"
          base={{ id: r.id, revision: r.revision }}
          submit="Record decision"
          confirm={{
            title: "Record this decision for the student?",
            body: "You are deciding on the student's behalf. Recording Accepted releases the student's lower offers and ends those applications; any decision notifies the student.",
            yes: "Record decision",
          }}
        >
          <label>
            Decision
            <select name="status">
              {decisions.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </ChangeForm>
      )}
      {r.status === "offered" && (
        <ChangeForm
          action="correct.package"
          base={{ id: r.id, revision: r.revision }}
          submit="Correct the package"
          confirm={{
            title: "Correct the package?",
            body: "The offer keeps its reply-by date. The student is told the corrected package in their dashboard and by email.",
            yes: "Correct and notify",
          }}
        >
          <label>
            Correct package (LPA)
            <input name="package_lpa" type="number" min="0" max="10000" step="any" defaultValue={String(r.package_lpa ?? "")} required />
          </label>
          {reason}
        </ChangeForm>
      )}
      {r.status === "released" && (
        <ChangeForm
          action="correct.offer"
          base={{ id: r.id, revision: r.revision }}
          submit="Restore this offer"
          confirm={{
            title: "Restore this released offer?",
            body: "The offer becomes open again with a 7-day reply-by date and its application is restored. The student is notified in their dashboard and by email.",
            yes: "Restore and notify",
          }}
        >
          <p className="po-note">
            This offer was released when the student accepted a higher one. Restore it only if that was a mistake.
          </p>
          {reason}
        </ChangeForm>
      )}
      {!decisions.length && r.status !== "released" && <p>This offer is kept as inactive history.</p>}
    </>
  );
}
