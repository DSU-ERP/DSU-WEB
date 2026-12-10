"use client";
// Weekly team reports for the Chief Placement Officer. One is built every
// Monday morning for the week before; the Chief can also build one now.
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { buildReport } from "@/app/placement/team/actions";
import type { Metrics, ReportListItem, ReportOfficer, TeamReport } from "@/features/placement/lib/performance";
import { MetricStrip, STATUS, fmtDay, fmtDayYear, ratioText } from "./PerformanceParts";

const weekTitle = (from: string) => {
  const to = new Date(Date.parse(`${from}T00:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
  return `${fmtDay(from)} – ${fmtDayYear(to)}`;
};

export function TeamReports({ reports, lastWeek, configured, report, thisWeek }: {
  reports: ReportListItem[]; lastWeek: string; configured: boolean; report: TeamReport | null; thisWeek: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const running = reports.some((r) => r.status === "running") || report?.status === "running";

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(id);
  }, [running, router]);

  const build = (weekStart: string) =>
    start(async () => {
      setError("");
      const result = await buildReport(weekStart);
      if (result.error) return setError(result.error);
      if (result.data) router.push(`/placement/team/reports?id=${result.data.id}`, { scroll: false });
      router.refresh();
    });
  const hasLast = reports.some((r) => r.weekStart === lastWeek);

  return (
    <div className="pf-page">
      <div className="po-heading">
        <div>
          <h1>Weekly reports</h1>
          <p className="erp-muted">
            Built every Monday morning for the week before: each officer&apos;s results against earlier weeks, companies converted and lost, missed follow-ups and what is coming up.
          </p>
        </div>
        <div className="po-actions">
          {!hasLast ? (
            <button type="button" className="erp-primary pf-button" disabled={pending || running} onClick={() => build(lastWeek)}>
              {pending ? <LoaderCircle size={14} className="pf-spin" aria-hidden /> : <RefreshCw size={14} aria-hidden />} Build last week&apos;s report
            </button>
          ) : null}
          <button type="button" className="erp-secondary pf-button" disabled={pending || running} onClick={() => build(thisWeek)}>This week so far</button>
        </div>
      </div>
      {error ? <p className="pf-error" role="alert">{error}</p> : null}

      <div className="pf-report-layout">
        <nav className="erp-panel pf-report-list" aria-label="Reports">
          <h2>Reports</h2>
          {!reports.length ? <p className="erp-muted pf-small">No reports yet. The first one is built next Monday, or build one now.</p> : (
            <ul>
              {reports.map((r) => (
                <li key={r.id}>
                  <Link href={`/placement/team/reports?id=${r.id}`} aria-current={report?.id === r.id ? "page" : undefined} scroll={false}>
                    <span>{weekTitle(r.weekStart)}</span>
                    <span className="pf-small erp-muted">{r.status === "running" ? "Building…" : r.status === "failed" ? "Failed" : r.weekStart === thisWeek ? "So far" : r.kind === "manual" ? "Built by you" : "Weekly"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </nav>
        <div className="pf-report-body">
          {report ? <ReportView report={report} onRebuild={() => build(report.weekStart)} busy={pending || running} /> : (
            <section className="erp-panel"><p className="erp-empty">Choose a report.</p></section>
          )}
        </div>
      </div>
    </div>
  );
}

function avg(trend: Metrics[], key: keyof Metrics) {
  if (!trend.length) return 0;
  return Math.round((trend.reduce((s, t) => s + (t[key] ?? 0), 0) / trend.length) * 10) / 10;
}

function ReportView({ report, onRebuild, busy }: { report: TeamReport; onRebuild: () => void; busy: boolean }) {
  if (report.status === "running") return <section className="erp-panel"><p className="pf-small" role="status"><LoaderCircle size={14} className="pf-spin" aria-hidden /> Building the report for {weekTitle(report.weekStart)}…</p></section>;
  if (report.status === "failed" || !report.data)
    return (
      <section className="erp-panel">
        <p className="pf-error">{report.error ?? "The report could not be built."}</p>
        <button type="button" className="erp-secondary" onClick={onRebuild} disabled={busy}>Try again</button>
      </section>
    );
  const d = report.data;
  return (
    <>
      <section className="erp-panel">
        <div className="pf-panel-head">
          <h2>Week of {weekTitle(d.weekStart)}</h2>
          <button type="button" className="pf-link" onClick={onRebuild} disabled={busy}>Rebuild</button>
        </div>
        <p className="pf-small erp-muted">Built {report.finishedAt ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(report.finishedAt)) : ""} from the outreach log and drive records.</p>
        <MetricStrip m={d.department} prev={d.previousDepartment} ratio={d.department.ratio} prevLabel="the week before" minCohort={d.minCohort} />
      </section>
      <OfficersTable officers={d.officers} minCohort={d.minCohort} />
      {d.officers.map((o) => <OfficerSection key={o.id} o={o} />)}
    </>
  );
}

const COLUMNS: [string, keyof Metrics][] = [
  ["Approached", "approached"], ["Responded", "responded"], ["Interested", "interested"], ["Converted", "converted"],
  ["Not converted", "rejected"], ["Drives", "drives"], ["Offers", "offers"], ["Placed", "placed"], ["Missed follow-ups", "followUpsMissed"],
];

/** Every officer's week in one table, each number with its 4-week average beneath. */
function OfficersTable({ officers, minCohort }: { officers: ReportOfficer[]; minCohort: number }) {
  return (
    <section className="erp-panel" aria-labelledby="pf-rep-officers">
      <h2 id="pf-rep-officers">Officers this week</h2>
      <p className="pf-small erp-muted">Each number is this week; the smaller figure beneath is the average of the four weeks before.</p>
      {!officers.length ? <p className="erp-empty">No officers in this report.</p> : (
        <div className="erp-table-scroll" tabIndex={0} role="region" aria-label="Officers this week">
          <table className="erp-table pf-table pf-report-table">
            <thead>
              <tr>
                <th>Officer</th>
                {COLUMNS.map(([label, key]) => <th key={key} className="pf-num">{label}</th>)}
                <th className="pf-num">Conversion</th><th className="pf-num">Year target</th>
              </tr>
            </thead>
            <tbody>
              {officers.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/placement/team/officers/${o.id}`}>{o.name}</Link></td>
                  {COLUMNS.map(([, key]) => (
                    <td key={key} className={`pf-num${key === "followUpsMissed" && o.week[key] ? " pf-late" : ""}`}>
                      {o.week[key] ?? 0}<span className="pf-avg">{avg(o.trend, key)}</span>
                    </td>
                  ))}
                  <td className="pf-num" title={o.ratio ? `${o.ratio.converted} of ${o.ratio.approached} approached` : "none approached"}>
                    {ratioText(o.ratio)}{o.ratio && !o.ratio.ranked ? <span className="pf-avg">n={o.ratio.approached}, needs {minCohort}</span> : null}
                  </td>
                  <td className="pf-num">{o.achievement ? `${o.achievement.percent}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

type Row = { company: string; what: string; date: string | null; detail: string; tone?: "late" | "good" };

/** One officer's companies this week as a single table: what happened, when, and why. */
function OfficerSection({ o }: { o: ReportOfficer }) {
  const rows: Row[] = [
    ...o.converted.map((c) => ({ company: c.company, what: "Converted", date: c.on, detail: "", tone: "good" as const })),
    ...o.approached.map((c) => ({ company: c.company, what: "Approached", date: null, detail: `Now: ${STATUS[c.status]}` })),
    ...o.lost.map((c) => ({ company: c.company, what: "Not converted", date: null, detail: c.reason ?? "No reason recorded" })),
    ...o.missedFollowUps.map((f) => ({ company: f.company, what: "Missed follow-up", date: f.dueOn, detail: "No contact logged before the due date", tone: "late" as const })),
    ...o.stale.map((c) => ({
      company: c.company, what: "Open 3+ weeks", date: c.approachedOn,
      detail: `${STATUS[c.status]} · ${c.lastContactOn ? `last contact ${fmtDay(c.lastContactOn)}` : "no contact logged"}`,
    })),
    ...o.upcoming.followUps.map((f) => ({ company: f.company, what: "Follow-up due", date: f.date, detail: "Next two weeks" })),
    ...o.upcoming.hiring.map((h) => ({ company: h.company, what: "Expected hiring", date: h.date, detail: "Next two weeks" })),
    ...o.upcoming.drives.map((x) => ({ company: x.company, what: "Drive", date: x.date, detail: x.title })),
  ];
  return (
    <section className="erp-panel" aria-label={o.name}>
      <div className="pf-panel-head">
        <h2>{o.name}</h2>
        <Link href={`/placement/team/officers/${o.id}`} className="pf-link">Open</Link>
      </div>
      {!rows.length ? <p className="erp-muted pf-small">No company activity recorded this week, and nothing due in the next two weeks.</p> : (
        <div className="erp-table-scroll" tabIndex={0} role="region" aria-label={`${o.name}: companies this week`}>
          <table className="erp-table pf-table pf-report-table">
            <thead><tr><th>Company</th><th>What happened</th><th>Date</th><th>Details</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td><strong>{r.company}</strong></td>
                  <td className={r.tone === "late" ? "pf-late" : undefined}>{r.what}</td>
                  <td>{r.date ? fmtDay(r.date) : "—"}</td>
                  <td className="pf-wrap">{r.detail || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
