"use client";
// Weekly team reports for the Chief Placement Officer. One is built every
// Monday morning for the week before; the Chief can also build one now.
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { buildReport } from "@/app/placement/team/actions";
import type { Metrics, OutreachStatus, ReportListItem, ReportOfficer, TeamReport } from "@/features/placement/lib/performance";
import { MetricStrip, StatusChip, fmtDay, fmtDayYear, ratioText } from "./PerformanceParts";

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
            Built every Monday morning for the week before: each officer&apos;s results against earlier weeks, companies converted and lost, missed follow-ups and what is coming up{configured ? ", with an AI analysis that uses only these records" : ""}.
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
  const ai = report.analysis;
  const aiFor = new Map((ai?.officers ?? []).map((o) => [o.officerId, o]));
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

      <section className="erp-panel" aria-labelledby="pf-ai">
        <h2 id="pf-ai">Analysis</h2>
        {ai ? (
          <>
            <p className="pf-prose">{ai.overview}</p>
            {ai.teamRecommendations.length ? (<><h3>For the team</h3><ul className="pf-recs">{ai.teamRecommendations.map((r, i) => <li key={i}>{r}</li>)}</ul></>) : null}
            <p className="po-note">Written by an AI model from this report&apos;s numbers and lists only. Check anything important against the records below.</p>
          </>
        ) : <p className="erp-muted pf-small">{report.analysisError ?? "No analysis for this report."}</p>}
      </section>

      {d.officers.map((o) => <OfficerSection key={o.id} o={o} ai={aiFor.get(o.id)} minCohort={d.minCohort} />)}
    </>
  );
}

function OfficerSection({ o, ai, minCohort }: { o: ReportOfficer; ai?: { assessment: string; recommendations: string[] }; minCohort: number }) {
  const rows: [string, keyof Metrics][] = [["Approached", "approached"], ["Responded", "responded"], ["Interested", "interested"], ["Converted", "converted"], ["Not converted", "rejected"], ["Drives", "drives"], ["Offers", "offers"], ["Students placed", "placed"], ["Follow-ups missed", "followUpsMissed"]];
  return (
    <section className="erp-panel pf-officer-report" aria-label={o.name}>
      <div className="pf-panel-head">
        <h2>{o.name}</h2>
        <Link href={`/placement/team/officers/${o.id}`} className="pf-link">Open</Link>
      </div>
      <div className="pf-columns">
        <div className="erp-table-scroll" tabIndex={0} role="region" aria-label={`${o.name}: this week against earlier weeks`}>
          <table className="erp-table po-table pf-table">
            <thead><tr><th>This week</th><th className="pf-num">Count</th><th className="pf-num">4-week average</th>{o.trend.map((t) => <th key={t.weekStart} className="pf-num">{fmtDay(t.weekStart)}</th>)}</tr></thead>
            <tbody>
              {rows.map(([label, key]) => (
                <tr key={key}><td>{label}</td><td className="pf-num"><strong>{o.week[key]}</strong></td><td className="pf-num">{avg(o.trend, key)}</td>{o.trend.map((t) => <td key={t.weekStart} className="pf-num">{t[key]}</td>)}</tr>
              ))}
              <tr><td>Conversion</td><td className="pf-num"><strong>{ratioText(o.ratio)}</strong></td><td colSpan={1 + o.trend.length} className="pf-small erp-muted">{o.ratio ? `${o.ratio.converted} of ${o.ratio.approached} approached this week${o.ratio.ranked ? "" : `; too few to judge (needs ${minCohort})`}` : "none approached"}</td></tr>
            </tbody>
          </table>
          {o.achievement ? <p className="pf-small">Year target achievement: <strong>{o.achievement.percent}%</strong></p> : null}
        </div>
        <div>
          {ai ? (
            <>
              <p className="pf-prose">{ai.assessment}</p>
              {ai.recommendations.length ? <ul className="pf-recs">{ai.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ul> : null}
            </>
          ) : null}
        </div>
      </div>
      <div className="pf-report-lists">
        <List title="Converted" items={o.converted.map((c) => `${c.company} · ${fmtDay(c.on)}`)} />
        <List title="Approached" items={o.approached.map((c) => c.company)} chips={o.approached.map((c) => c.status)} />
        <List title="Not converted, and why" items={o.lost.map((c) => `${c.company}: ${c.reason ?? "no reason recorded"}`)} />
        <List title="Open for 3+ weeks" items={o.stale.map((c) => `${c.company} · approached ${fmtDay(c.approachedOn)}${c.lastContactOn ? `, last contact ${fmtDay(c.lastContactOn)}` : ", no contact logged"}`)} />
        <List title="Missed follow-ups" items={o.missedFollowUps.map((f) => `${f.company} · due ${fmtDay(f.dueOn)}`)} />
        <List title="Next two weeks" items={[
          ...o.upcoming.followUps.map((f) => `${fmtDay(f.date)} · follow up with ${f.company}`),
          ...o.upcoming.hiring.map((h) => `${fmtDay(h.date)} · ${h.company} expected to hire`),
          ...o.upcoming.drives.map((x) => `${x.date ? fmtDay(x.date) : "Date not set"} · drive: ${x.title}`),
        ]} />
      </div>
    </section>
  );
}

function List({ title, items, chips }: { title: string; items: string[]; chips?: OutreachStatus[] }) {
  return (
    <div className="pf-report-list-block">
      <h3>{title} <span className="erp-muted">{items.length}</span></h3>
      {items.length ? (
        <ul>{items.slice(0, 25).map((t, i) => <li key={i}>{t}{chips?.[i] ? <> <StatusChip status={chips[i]} /></> : null}</li>)}</ul>
      ) : <p className="erp-muted pf-small">None.</p>}
    </div>
  );
}
