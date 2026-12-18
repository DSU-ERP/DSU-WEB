"use client";
// The Chief Placement Officer's team pages: every officer's performance,
// the private leaderboard and one officer's drill-down.
import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, LoaderCircle, Plus, Trophy, X } from "lucide-react";
import { saveTarget } from "@/app/placement/team/actions";
import type { OfficerDetail, PeriodKind, RankRow, TargetMeasures, TeamOfficer, TeamState, Target } from "@/features/placement/lib/performance";
import { AddApproach } from "./Outreach";
import { ActivityLog, HiringList, MetricStrip, OutreachTable, TargetBars, UpcomingList, fmtDay, fmtDayYear, ratioDetail, ratioText } from "./PerformanceParts";

const PERIODS: [PeriodKind, string, string][] = [["week", "Week", "last week"], ["month", "Month", "last month"], ["year", "Academic year", "last year"]];
const prevLabel = (k: PeriodKind) => PERIODS.find((p) => p[0] === k)![2];

function shift(kind: PeriodKind, from: string, dir: -1 | 1) {
  const d = new Date(`${from}T00:00:00Z`);
  if (kind === "week") d.setUTCDate(d.getUTCDate() + 7 * dir);
  else if (kind === "month") d.setUTCMonth(d.getUTCMonth() + dir);
  else d.setUTCFullYear(d.getUTCFullYear() + dir);
  return d.toISOString().slice(0, 10);
}

function periodTitle(p: TeamState["period"]) {
  if (p.kind === "year") return `Academic year ${p.cohortLabel}`;
  if (p.kind === "month") return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${p.from}T00:00:00Z`));
  return `${fmtDay(p.from)} – ${fmtDayYear(p.to)}`;
}

/** Period tabs and previous / next, kept in the URL. */
function PeriodPicker({ state, base }: { state: TeamState; base: string }) {
  const router = useRouter();
  const go = (kind: PeriodKind, day?: string) => router.push(`${base}?period=${kind}${day ? `&day=${day}` : ""}`, { scroll: false });
  const p = state.period;
  const atNow = state.today >= p.from && state.today <= p.to;
  return (
    <div className="pf-period">
      <div className="pf-filters" role="group" aria-label="Period">
        {PERIODS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={p.kind === k} onClick={() => go(k)}>{label}</button>
        ))}
      </div>
      <div className="pf-period-nav">
        <button type="button" className="pf-icon" aria-label="Previous period" onClick={() => go(p.kind, shift(p.kind, p.from, -1))}><ChevronLeft size={16} aria-hidden /></button>
        <strong>{periodTitle(p)}</strong>
        <button type="button" className="pf-icon" aria-label="Next period" disabled={atNow} onClick={() => go(p.kind, shift(p.kind, p.from, 1))}><ChevronRight size={16} aria-hidden /></button>
      </div>
    </div>
  );
}

export function TeamPerformance({ state }: { state: TeamState }) {
  const names = new Map(state.officers.map((o) => [o.id, o.name]));
  const p = state.period;
  return (
    <div className="pf-page">
      <div className="po-heading">
        <div>
          <h1>Team performance</h1>
          <p className="erp-muted">Every officer&apos;s company acquisition, offers and placements, from the outreach log and drive records. Visible only to you.</p>
        </div>
      </div>
      <PeriodPicker state={state} base="/placement/team" />

      <section className="erp-panel" aria-labelledby="pf-dept">
        <h2 id="pf-dept">Department</h2>
        <p className="pf-small erp-muted">
          {p.kind === "year" ? `Companies approached for ${p.cohortLabel}.` : "Counted by the day each thing happened."} Each company has one officer per academic year, and a student placed through two officers&apos; companies is counted once here.
        </p>
        <MetricStrip m={state.department} prev={state.previousDepartment} ratio={state.department.ratio} prevLabel={prevLabel(p.kind)} minCohort={state.minCohort} />
      </section>

      <section className="erp-panel" aria-labelledby="pf-officers">
        <h2 id="pf-officers">Officers</h2>
        {!state.officers.length ? <p className="erp-empty">No placement officers yet.</p> : (
          <div className="erp-table-scroll" tabIndex={0} role="region" aria-label="Officers">
            <table className="erp-table po-table pf-table">
              <thead>
                <tr>
                  <th>Officer</th><th className="pf-num">Approached</th><th className="pf-num">Responded</th><th className="pf-num">Interested</th>
                  <th className="pf-num">Converted</th><th className="pf-num">Not converted</th>
                  <th className="pf-num">Open</th><th className="pf-num">Conversion</th><th className="pf-num">Drives</th><th className="pf-num">Offers</th><th className="pf-num">Placed</th>
                  <th className="pf-num">Follow-ups overdue</th><th className="pf-num">Missed follow-ups</th><th className="pf-num">Target ({p.cohortLabel})</th><th><span className="sr-only">Target</span></th>
                </tr>
              </thead>
              <tbody>
                {state.officers.map((o) => <OfficerRow key={o.id} o={o} cohort={p.cohort} kind={p.kind} minCohort={state.minCohort} />)}
              </tbody>
            </table>
          </div>
        )}
        <p className="po-note">Conversion = companies approached in the period that have converted, out of all approached in the period. It is ranked only from {state.minCohort} companies approached.</p>
      </section>

      <section className="erp-panel" aria-labelledby="pf-team-hiring">
        <h2 id="pf-team-hiring">Hiring now</h2>
        <HiringList items={state.hiring} names={names} />
      </section>

      <section className="erp-panel" aria-labelledby="pf-team-next">
        <h2 id="pf-team-next">Coming up across the team</h2>
        <UpcomingList upcoming={state.upcoming} today={state.today} names={names} />
      </section>
    </div>
  );
}

function OfficerRow({ o, cohort, kind, minCohort }: { o: TeamOfficer; cohort: number; kind: PeriodKind; minCohort: number }) {
  const m = o.metrics;
  const period = kind === "week" ? "This week" : kind === "month" ? "This month" : null;
  return (
    <>
      <tr>
        <td>
          <Link href={`/placement/team/officers/${o.id}`}>{o.name}</Link>
          <div className="pf-small erp-muted">{o.access === "full" ? "Chief / full access" : "Placement officer"}{o.active ? "" : " · inactive"}</div>
        </td>
        <td className="pf-num">{m.approached}</td>
        <td className="pf-num">{m.responded}</td>
        <td className="pf-num">{m.interested}</td>
        <td className="pf-num">{m.converted}</td>
        <td className="pf-num">{m.rejected}</td>
        <td className="pf-num">{m.pending}</td>
        <td className="pf-num" title={ratioDetail(o.ratio, minCohort)}>{ratioText(o.ratio)}{o.ratio && !o.ratio.ranked ? <span className="pf-small erp-muted"> (n={o.ratio.approached})</span> : null}</td>
        <td className="pf-num">{m.drives}</td>
        <td className="pf-num">{m.offers}</td>
        <td className="pf-num">{m.placed}</td>
        <td className={`pf-num${m.followUpsOverdue ? " pf-late" : ""}`}>{m.followUpsOverdue}</td>
        <td className={`pf-num${m.followUpsMissed ? " pf-late" : ""}`}>{m.followUpsDue ? `${m.followUpsMissed} / ${m.followUpsDue}` : "—"}</td>
        <td className="pf-num">
          {o.achievement ? `${o.achievement.percent}%` : "—"}
          {period && o.periodAchievement ? <div className="pf-small erp-muted">{period}: {o.periodAchievement.percent}%</div> : null}
        </td>
        <td><TargetDialog officerId={o.id} name={o.name} cohort={cohort} target={o.target} /></td>
      </tr>
    </>
  );
}

/** "Set target" opens the targets form in a window in the middle of the screen. */
function TargetDialog({ officerId, name, cohort, target }: { officerId: string; name: string; cohort: number; target: Target }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // A new key each time it opens, so the form starts from the saved numbers.
  const [opened, setOpened] = useState(0);
  const close = () => dialog.current?.close();
  return (
    <>
      <button type="button" className="pf-link" aria-haspopup="dialog" onClick={() => { setOpened((n) => n + 1); dialog.current?.showModal(); }}>
        {target ? "Edit target" : "Set target"}
      </button>
      <dialog ref={dialog} className="po-confirm pf-target-dialog" aria-labelledby={`pf-target-${officerId}`}>
        <div className="pf-target-dialog-head">
          <h2 id={`pf-target-${officerId}`}>Targets for {name}</h2>
          <button type="button" className="pf-icon" aria-label="Close" onClick={close}><X size={18} aria-hidden /></button>
        </div>
        {opened ? <TargetForm key={opened} officerId={officerId} name={name} cohort={cohort} target={target} onDone={close} /> : null}
      </dialog>
    </>
  );
}

type Scope = "year" | "month" | "week";
const SCOPES: [Scope, string, string][] = [
  ["year", "Yearly", "for the whole academic year"],
  ["month", "Monthly", "for every month of the year"],
  ["week", "Weekly", "for every week of the year (Monday to Sunday)"],
];
const ZERO: TargetMeasures = { companies: 0, offers: 0, placed: 0 };
const pick = (t: TargetMeasures | undefined | null): TargetMeasures => ({ companies: t?.companies ?? 0, offers: t?.offers ?? 0, placed: t?.placed ?? 0 });
const setCount = (t: TargetMeasures) => [t.companies, t.offers, t.placed].filter((n) => n > 0).length;

export function TargetForm({ officerId, name, cohort, target, onDone }: { officerId: string; name: string; cohort: number; target: Target; onDone?: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [scope, setScope] = useState<Scope>("year");
  const [t, setT] = useState<Record<Scope, TargetMeasures>>({
    year: pick(target), month: pick(target?.month ?? ZERO), week: pick(target?.week ?? ZERO),
  });
  const label = `${cohort}-${String((cohort + 1) % 100).padStart(2, "0")}`;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setSaved(false);
    start(async () => {
      const result = await saveTarget(officerId, cohort, { ...t.year, month: t.month, week: t.week });
      if (result.error) return setError(result.error);
      setSaved(true);
      router.refresh();
      onDone?.();
    });
  };
  const field = (key: keyof TargetMeasures, text: string) => (
    <label className="pf-field">{text}
      <input
        type="number" min={0} max={key === "companies" ? 10000 : 100000} inputMode="numeric" value={t[scope][key]}
        onChange={(e) => setT({ ...t, [scope]: { ...t[scope], [key]: Number(e.target.value) } })}
      />
    </label>
  );
  const [, , scopeText] = SCOPES.find(([k]) => k === scope)!;
  return (
    <form className="pf-editor" onSubmit={submit} aria-label={`Targets for ${name}`}>
      <div className="pf-filters pf-target-scopes" role="group" aria-label="Target period">
        {SCOPES.map(([k, text]) => (
          <button key={k} type="button" aria-pressed={scope === k} onClick={() => setScope(k)}>
            {text}{setCount(t[k]) ? <span className="pf-small"> · {setCount(t[k])} set</span> : null}
          </button>
        ))}
      </div>
      <p className="pf-small erp-muted">
        {name}&apos;s targets {scopeText}, in {label}. Leave a number at 0 to not track it.
      </p>
      <div className="pf-form">
        {field("companies", "Companies converted")}
        {field("offers", "Offers")}
        {field("placed", "Students placed")}
      </div>
      {error ? <p className="pf-error" role="alert">{error}</p> : null}
      {saved && !onDone ? <p className="pf-small" role="status">Saved.</p> : null}
      <div className="pf-editor-actions">
        <button type="submit" className="erp-primary pf-button" disabled={pending}>{pending ? <LoaderCircle size={14} className="pf-spin" aria-hidden /> : null} Save targets</button>
        {onDone ? <button type="button" className="erp-secondary" onClick={onDone} disabled={pending}>Cancel</button> : null}
      </div>
    </form>
  );
}

function RankList({ title, rows, unit, note }: { title: string; rows: RankRow[]; unit: (v: number) => string; note: string }) {
  return (
    <section className="erp-panel pf-rank" aria-label={title}>
      <h2>{title}</h2>
      <p className="pf-small erp-muted">{note}</p>
      {!rows.length ? <p className="erp-muted pf-small">No one has a result for this period yet.</p> : (
        <ol>
          {rows.map((r) => (
            <li key={r.officerId}>
              <span className="pf-place">{r.rank}</span>
              <Link href={`/placement/team/officers/${r.officerId}`}>{r.name}</Link>
              <span className="pf-value">{unit(r.value)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function TeamLeaderboard({ state }: { state: TeamState }) {
  const lb = state.leaderboard;
  const top = lb.best.filter((r) => r.rank === 1);
  const p = state.period;
  const label = p.kind === "week" ? "of the week" : p.kind === "month" ? "of the month" : "of the year";
  return (
    <div className="pf-page">
      <div className="po-heading">
        <div>
          <h1>Leaderboard</h1>
          <p className="erp-muted">Private to the Chief Placement Officer. Officers never see each other&apos;s results.</p>
        </div>
      </div>
      <PeriodPicker state={state} base="/placement/team/leaderboard" />
      <section className="erp-panel pf-best" aria-labelledby="pf-best">
        <Trophy size={22} aria-hidden />
        <div>
          <h2 id="pf-best">Best performer {label}</h2>
          {top.length ? (
            <p className="pf-best-name">{top.map((r) => r.name).join(" and ")} <span className="erp-muted">· score {top[0].value}</span></p>
          ) : <p className="erp-muted">No activity recorded in this period.</p>}
          <p className="pf-small erp-muted">
            Score out of 100: companies converted (40) and students placed (30), each against the best in the team; conversion ratio (20, only from {state.minCohort} companies approached); follow-ups kept (10). Ties share a place.
          </p>
        </div>
      </section>
      <div className="pf-rank-grid">
        <RankList title="Highest conversion ratio" rows={lb.ratio} unit={(v) => `${v}%`} note={`Companies approached in the period that converted. Officers with fewer than ${state.minCohort} approached are not ranked.`} />
        <RankList title="Most companies converted" rows={lb.converted} unit={(v) => String(v)} note="Unique companies; one officer per company per academic year." />
        <RankList title="Most students placed" rows={lb.placed} unit={(v) => String(v)} note="Each student counted once per officer, from offers made in the period." />
        <RankList title="Highest target achievement" rows={lb.target} unit={(v) => `${v}%`} note={`Academic year ${p.cohortLabel} so far, against the targets you set. Each target is capped at 100%.`} />
        <RankList title="Overall" rows={lb.best} unit={(v) => String(v)} note="The best-performer score above, for everyone with activity." />
      </div>
    </div>
  );
}

export function OfficerDetailView({ detail }: { detail: OfficerDetail }) {
  const router = useRouter();
  const [assigning, setAssigning] = useState(false);
  const d = detail;
  const years = [d.cohort + 1, d.cohort, d.cohort - 1, d.cohort - 2];
  const companyByEntry = new Map(d.entries.map((e) => [e.id, e.company]));
  return (
    <div className="pf-page">
      <Link href="/placement/team" className="pf-back"><ArrowLeft size={14} aria-hidden /> Team performance</Link>
      <div className="po-heading">
        <div>
          <h1>{d.officer.name}</h1>
          <p className="erp-muted">{d.officer.email ?? ""}{d.officer.active ? "" : " · inactive"} · company acquisition for {d.cohortLabel}</p>
        </div>
        <div className="po-actions">
          <label className="pf-field pf-inline">Academic year
            <select value={d.cohort} onChange={(e) => router.push(`/placement/team/officers/${d.officer.id}?cohort=${e.target.value}`, { scroll: false })}>
              {years.map((y) => <option key={y} value={y}>{`${y}-${String((y + 1) % 100).padStart(2, "0")}`}</option>)}
            </select>
          </label>
          {d.officer.active ? (
            <button type="button" className="erp-primary pf-button" onClick={() => setAssigning(true)} disabled={assigning}>
              <Plus size={16} aria-hidden /> Assign a company
            </button>
          ) : null}
        </div>
      </div>
      {assigning ? (
        <AddApproach companies={d.companies} cohort={d.cohort} cohortLabel={d.cohortLabel} today={d.today}
          officerId={d.officer.id} officerName={d.officer.name} onClose={() => setAssigning(false)} />
      ) : null}

      <section className="erp-panel" aria-labelledby="pf-year">
        <h2 id="pf-year">{d.cohortLabel} so far</h2>
        <MetricStrip m={d.year.metrics} ratio={d.year.ratio} />
      </section>

      <div className="pf-columns">
        <section className="erp-panel" aria-labelledby="pf-od-target">
          <h2 id="pf-od-target">Target</h2>
          <TargetBars target={d.target} year={d.year.metrics} achievement={d.achievement} />
          <TargetForm officerId={d.officer.id} name={d.officer.name} cohort={d.cohort} target={d.target} />
        </section>
        <section className="erp-panel" aria-labelledby="pf-od-trend">
          <h2 id="pf-od-trend">Last 8 weeks</h2>
          <table className="erp-table pf-table pf-trend">
            <thead><tr><th>Week of</th><th className="pf-num">Approached</th><th className="pf-num">Converted</th><th className="pf-num">Not converted</th><th className="pf-num">Placed</th></tr></thead>
            <tbody>
              {d.trend.map((w) => (
                <tr key={w.weekStart}>
                  <td>{fmtDay(w.weekStart)}</td>
                  <td className="pf-num">{w.approached}</td>
                  <td className="pf-num">{w.converted}</td>
                  <td className="pf-num">{w.rejected}</td>
                  <td className="pf-num">{w.placed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <section className="erp-panel" aria-labelledby="pf-od-hiring">
        <h2 id="pf-od-hiring">Hiring now</h2>
        <HiringList items={d.hiring} />
      </section>

      <section className="erp-panel" aria-labelledby="pf-od-next">
        <h2 id="pf-od-next">Coming up</h2>
        <UpcomingList upcoming={d.upcoming} today={d.today} />
      </section>

      <section className="erp-panel" aria-labelledby="pf-od-log">
        <h2 id="pf-od-log">Companies</h2>
        <OutreachTable entries={d.entries} today={d.today} officers={d.officers} canDeleteAny />
      </section>

      <section className="erp-panel" aria-labelledby="pf-od-history">
        <h2 id="pf-od-history">Recent activity</h2>
        <ActivityLog items={d.activity.slice(0, 60)} companies={companyByEntry} />
      </section>
    </div>
  );
}
