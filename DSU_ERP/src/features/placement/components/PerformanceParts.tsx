"use client";
// Shared pieces of the outreach log and the Chief's team pages.
import { Fragment, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, LoaderCircle } from "lucide-react";
import { loadOutreach, removeOutreach, updateOutreach } from "@/app/placement/outreach/actions";
import type {
  Achievement, ActivityItem, Channel, HiringItem, Metrics, OutreachEntry, OutreachStatus, Ratio, TargetMeasures, Upcoming,
} from "@/features/placement/lib/performance";

export const STATUS: Record<OutreachStatus, string> = {
  approached: "Approached", responded: "Responded", interested: "Interested", converted: "Converted", rejected: "Not converted",
};
export const isOpen = (s: OutreachStatus) => s === "approached" || s === "responded" || s === "interested";
export const CHANNEL: Record<Channel, string> = { call: "Call", email: "Email", meeting: "Meeting", visit: "Campus visit", message: "Message", other: "Other" };

export const fmtDay = (date: string | null | undefined) =>
  date
    ? new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${date}T00:00:00Z`))
    : "—";
export const fmtDayYear = (date: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T00:00:00Z`));
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

export function StatusChip({ status }: { status: OutreachStatus }) {
  return <span className={`pf-chip pf-chip-${status}`}>{STATUS[status]}</span>;
}

/** "+2 vs last week" in muted text; nothing when there is no change. */
export function Delta({ now, before, label }: { now: number; before: number; label: string }) {
  const d = now - before;
  if (!d) return <span className="pf-delta">same as {label}</span>;
  return <span className="pf-delta">{d > 0 ? `+${d}` : d} vs {label}</span>;
}

export const ratioText = (r: Ratio) => (r ? `${r.value}%` : "—");
export const ratioDetail = (r: Ratio, min: number) =>
  r ? `${r.converted} of ${r.approached} approached${r.ranked ? "" : ` · needs ${min} to rank`}` : "none approached";

/**
 * The pipeline for a period, each step against the period before:
 * approached -> responded -> interested -> converted -> drives -> offers -> placed.
 * Responded and interested count companies approached in the period that got that far.
 */
export function MetricStrip({ m, prev, ratio, prevLabel, minCohort = 3 }: { m: Metrics; prev?: Metrics; ratio: Ratio; prevLabel?: string; minCohort?: number }) {
  const items: [string, Exclude<keyof Metrics, "leadsGiven">][] = [
    ["Approached", "approached"], ["Responded", "responded"], ["Interested", "interested"], ["Converted", "converted"],
    ["Not converted", "rejected"], ["Drives", "drives"], ["Offers", "offers"], ["Students placed", "placed"],
  ];
  const kept = m.followUpsDue - m.followUpsMissed;
  return (
    <>
      <dl className="pf-strip">
        {items.map(([label, key]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{m[key]}</dd>
            {prev && prevLabel ? <Delta now={m[key]} before={prev[key]} label={prevLabel} /> : null}
          </div>
        ))}
        <div>
          <dt>Conversion</dt>
          <dd>{ratioText(ratio)}</dd>
          <span className="pf-delta">{ratioDetail(ratio, minCohort)}</span>
        </div>
        <div>
          <dt>Leads given</dt>
          <dd>{m.leadsGiven ?? 0}</dd>
          {prev && prevLabel ? <Delta now={m.leadsGiven ?? 0} before={prev.leadsGiven ?? 0} label={prevLabel} /> : <span className="pf-delta">drives others ran for your companies</span>}
        </div>
        <div>
          <dt>Open now</dt>
          <dd>{m.pending}</dd>
          <span className="pf-delta">companies still in progress</span>
        </div>
      </dl>
      <p className="pf-small pf-follow">
        Follow-ups: <strong className={m.followUpsOverdue ? "pf-late" : undefined}>{m.followUpsOverdue} overdue</strong> · {m.followUpsPending} pending ·{" "}
        {m.followUpsDue ? `${kept} of ${m.followUpsDue} due in this period completed${m.followUpsMissed ? `, ${m.followUpsMissed} missed` : ""}` : "none fell due in this period"}
      </p>
    </>
  );
}

/** Companies hiring now through these officers' work, with what each drive asks for. */
export function HiringList({ items, names }: { items: HiringItem[]; names?: Map<string, string> }) {
  if (!items.length) return <p className="erp-muted pf-small">No upcoming or ongoing drives for these companies.</p>;
  return (
    <ul className="pf-hiring">
      {items.map((h) => (
        <li key={`${h.driveId}-${h.officerId}`}>
          <div className="pf-hiring-head">
            <strong>{h.company}</strong>
            <span className="erp-muted">{h.title}</span>
            <span className="pf-small">{h.driveDate ? fmtDay(h.driveDate) : "Date not set"}{h.status === "ongoing" ? " · ongoing" : ""}</span>
          </div>
          <p className="pf-small erp-muted">
            {h.packageLpa} LPA · {h.branches.length ? h.branches.join(", ") : "all branches"} · CGPA {h.minCgpa}+ · up to {h.maxBacklogs} backlogs
            {h.registrationDeadline ? ` · register by ${fmtDay(h.registrationDeadline)}` : ""}{names ? ` · ${names.get(h.officerId) ?? "Officer"}` : ""}
          </p>
          {h.requirements ? <p className="pf-small pf-wrap">{h.requirements}</p> : null}
        </li>
      ))}
    </ul>
  );
}

export function TargetBars({
  target, year, achievement, empty = "No target set for this academic year yet.",
}: { target: TargetMeasures | null | undefined; year: Metrics; achievement: Achievement | undefined; empty?: string }) {
  if (!target || (!target.companies && !target.offers && !target.placed))
    return <p className="erp-muted pf-small">{empty}</p>;
  const rows: [string, number, number][] = [
    ["Companies converted", year.converted, target.companies],
    ["Offers", year.offers, target.offers],
    ["Students placed", year.placed, target.placed],
  ];
  return (
    <div className="pf-targets">
      {rows.filter(([, , t]) => t > 0).map(([label, actual, t]) => (
        <div key={label} className="pf-target">
          <div className="pf-target-label"><span>{label}</span><span>{actual} of {t}</span></div>
          <div className="pf-bar" role="img" aria-label={`${label}: ${actual} of ${t}`}>
            <i style={{ width: `${Math.min(100, (actual / t) * 100)}%` }} />
          </div>
        </div>
      ))}
      {achievement ? <p className="pf-small">Target achievement: <strong>{achievement.percent}%</strong>{achievement.raw > achievement.percent ? ` (${achievement.raw}% before capping each target at 100%)` : ""}</p> : null}
    </div>
  );
}

/** Overdue and coming follow-ups, expected hiring dates and drives. */
export function UpcomingList({ upcoming, today, names }: { upcoming: Upcoming; today: string; names?: Map<string, string> }) {
  const rows = [
    ...upcoming.followUps.map((f) => ({ key: `f${f.outreachId}`, date: f.date, what: f.overdue ? "Follow-up overdue" : "Follow-up", company: f.company, officerId: f.officerId, late: f.overdue })),
    ...upcoming.hiring.map((h) => ({ key: `h${h.outreachId}`, date: h.date, what: "Expected hiring", company: h.company, officerId: h.officerId, late: false })),
    ...upcoming.drives.map((d) => ({ key: `d${d.driveId}${d.officerId}`, date: d.date, what: `Drive: ${d.title}`, company: d.company, officerId: d.officerId, late: false })),
  ].sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
  if (!rows.length) return <p className="erp-muted pf-small">Nothing due in the next three weeks.</p>;
  return (
    <ul className="pf-upcoming">
      {rows.map((r) => (
        <li key={r.key} className={r.late ? "pf-late" : undefined}>
          <time>{r.date ? fmtDay(r.date) : "Date not set"}</time>
          <span><strong>{r.company}</strong> · {r.what}{names ? ` · ${names.get(r.officerId) ?? "Officer"}` : ""}</span>
          <span className="pf-small erp-muted">{r.date ? relative(today, r.date) : ""}</span>
        </li>
      ))}
    </ul>
  );
}

function relative(today: string, date: string) {
  const d = daysBetween(today, date);
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d < 0) return `${-d} day${d === -1 ? "" : "s"} late`;
  return `in ${d} days`;
}

const ACTIVITY: Record<ActivityItem["kind"], (a: ActivityItem) => string> = {
  created: (a) => `Logged as ${STATUS[(a.toStatus as OutreachStatus) ?? "approached"].toLowerCase()}`,
  status: (a) => `Status: ${STATUS[a.fromStatus as OutreachStatus] ?? a.fromStatus} → ${STATUS[a.toStatus as OutreachStatus] ?? a.toStatus}`,
  contact: (a) => `Contacted the company${a.channel ? ` (${CHANNEL[a.channel].toLowerCase()})` : ""}`,
  recruiter: () => "Recruiter details changed",
  requirements: () => "Requirements changed",
  follow_up: (a) => (a.dueOn ? `Follow-up set for ${fmtDay(a.dueOn)}` : "Follow-up cleared"),
  hiring_date: (a) => (a.dueOn ? `Expected hiring date set to ${fmtDay(a.dueOn)}` : "Expected hiring date cleared"),
  note: () => "Notes changed",
  reassigned: () => "Moved to another officer",
};

export function ActivityLog({ items, companies }: { items: ActivityItem[]; companies?: Map<string, string> }) {
  if (!items.length) return <p className="erp-muted pf-small">No history yet.</p>;
  return (
    <ol className="pf-history">
      {items.map((a) => (
        <li key={a.id}>
          <time>{fmtDay(a.onDate)}</time>
          <span>{companies ? <strong>{companies.get(a.outreachId) ?? "Company"}: </strong> : null}{ACTIVITY[a.kind]?.(a) ?? a.kind}{a.note && a.kind !== "note" && a.kind !== "requirements" ? `: ${a.note}` : ""}</span>
        </li>
      ))}
    </ol>
  );
}

type Filter = "open" | "all" | OutreachStatus;

/**
 * The outreach log as a table. Each row opens an editor: log contact, plan the
 * next follow-up, change status (a reason is needed when a company does not
 * convert), expected hiring date, notes, history. The Chief can also move a
 * company to another officer.
 */
export function OutreachTable({ entries, today, officers, canDeleteAny = false }: {
  entries: OutreachEntry[]; today: string; officers?: { id: string; name: string }[]; canDeleteAny?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("open");
  const [openId, setOpenId] = useState<string | null>(null);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: entries.length, open: 0, approached: 0, responded: 0, interested: 0, converted: 0, rejected: 0 };
    for (const e of entries) { c[e.status]++; if (isOpen(e.status)) c.open++; }
    return c;
  }, [entries]);
  const shown = entries.filter((e) => filter === "all" || (filter === "open" ? isOpen(e.status) : e.status === filter));
  const tabs: [Filter, string][] = [["open", "Open"], ["converted", "Converted"], ["rejected", "Not converted"], ["all", "All"]];

  return (
    <>
      <div className="pf-filters" role="group" aria-label="Show">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label} <span>{counts[key]}</span>
          </button>
        ))}
      </div>
      {!shown.length ? (
        <p className="erp-empty">{entries.length ? "Nothing here." : "No companies logged for this academic year yet."}</p>
      ) : (
        <div className="erp-table-scroll" tabIndex={0} role="region" aria-label="Outreach log">
          <table className="erp-table po-table pf-table">
            <thead>
              <tr>
                <th>Company</th><th>Status</th><th>Approached</th><th>Next follow-up</th><th>Expected hiring</th><th>Last contact</th><th><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => {
                const overdue = e.followUpOn && e.followUpOn < today && isOpen(e.status);
                const open = openId === e.id;
                return (
                  <Fragment key={e.id}>
                    <tr>
                      <td><strong>{e.company}</strong>{e.recruiterName ? <div className="pf-small erp-muted">{e.recruiterName}{e.recruiterRole ? `, ${e.recruiterRole}` : ""}</div> : null}{e.status === "rejected" && e.rejectionReason ? <div className="pf-small erp-muted pf-wrap">{e.rejectionReason}</div> : null}</td>
                      <td><StatusChip status={e.status} />{e.firstDriveOn && e.recordedStatus !== "converted" ? <div className="pf-small erp-muted">drive added {fmtDay(e.firstDriveOn)}</div> : null}</td>
                      <td>{fmtDay(e.approachedOn)}</td>
                      <td className={overdue ? "pf-late" : undefined}>{fmtDay(e.followUpOn)}{overdue ? " · overdue" : ""}</td>
                      <td>{fmtDay(e.expectedHiringOn)}</td>
                      <td>{fmtDay(e.lastContactOn)}</td>
                      <td>
                        <button type="button" className="pf-link" aria-expanded={open} onClick={() => setOpenId(open ? null : e.id)}>
                          {open ? <>Close <ChevronUp size={14} aria-hidden /></> : <>Update <ChevronDown size={14} aria-hidden /></>}
                        </button>
                      </td>
                    </tr>
                    {open ? (
                      <tr className="pf-editor-row">
                        <td colSpan={7}>
                          <OutreachEditor entry={e} today={today} officers={officers} canDelete={canDeleteAny || e.approachedOn === today} onDone={() => setOpenId(null)} />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function OutreachEditor({ entry, today, officers, canDelete, onDone }: {
  entry: OutreachEntry; today: string; officers?: { id: string; name: string }[]; canDelete: boolean; onDone: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState<OutreachStatus>(entry.recordedStatus);
  const [reason, setReason] = useState(entry.rejectionReason ?? "");
  const [contacted, setContacted] = useState(false);
  const [contactNote, setContactNote] = useState("");
  const [followUp, setFollowUp] = useState(entry.followUpOn ?? "");
  const [hiring, setHiring] = useState(entry.expectedHiringOn ?? "");
  const [notes, setNotes] = useState(entry.notes ?? "");
  const [owner, setOwner] = useState(entry.officerId);
  const [history, setHistory] = useState<ActivityItem[] | null>(null);
  const open = isOpen(status);
  const [channel, setChannel] = useState<Channel>("call");
  const [rec, setRec] = useState({
    recruiterName: entry.recruiterName ?? "", recruiterRole: entry.recruiterRole ?? "",
    recruiterEmail: entry.recruiterEmail ?? "", recruiterPhone: entry.recruiterPhone ?? "", requirements: entry.requirements ?? "",
  });

  const save = () => {
    setError("");
    if (status === "rejected" && !reason.trim()) return setError("Say why the company did not convert.");
    start(async () => {
      const result = await updateOutreach(entry.id, {
        revision: entry.revision,
        ...(status !== entry.recordedStatus ? { status } : {}),
        ...(status === "rejected" ? { rejectionReason: reason } : {}),
        ...(open && followUp !== (entry.followUpOn ?? "") ? { followUpOn: followUp || null } : {}),
        ...(hiring !== (entry.expectedHiringOn ?? "") ? { expectedHiringOn: hiring || null } : {}),
        ...(notes !== (entry.notes ?? "") ? { notes: notes || null } : {}),
        ...(contacted ? { contacted: true, contactNote, channel } : {}),
        ...rec,
        ...(owner !== entry.officerId ? { officerId: owner } : {}),
      });
      if (result.error) return setError(result.error);
      onDone();
      router.refresh();
    });
  };
  const remove = () => {
    if (!window.confirm(`Remove ${entry.company} from the outreach log?`)) return;
    start(async () => {
      const result = await removeOutreach(entry.id);
      if (result.error) return setError(result.error);
      onDone();
      router.refresh();
    });
  };
  const showHistory = () =>
    start(async () => {
      const result = await loadOutreach(entry.id);
      if (result.error) return setError(result.error);
      setHistory(result.data?.activity ?? []);
    });

  return (
    <div className="pf-editor">
      <div className="pf-form">
        <label className="pf-check pf-wide">
          <input type="checkbox" checked={contacted} onChange={(e) => setContacted(e.target.checked)} />
          I contacted {entry.company} today
        </label>
        {contacted ? (
          <label className="pf-field">How
            <select value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
              {(Object.keys(CHANNEL) as Channel[]).map((c) => <option key={c} value={c}>{CHANNEL[c]}</option>)}
            </select>
          </label>
        ) : null}
        {contacted ? (
          <label className="pf-field pf-wide">What happened (optional)
            <input value={contactNote} maxLength={2000} onChange={(e) => setContactNote(e.target.value)} placeholder="Spoke to HR; they want the batch list by Friday" />
          </label>
        ) : null}
        <label className="pf-field">Status
          <select value={status} onChange={(e) => setStatus(e.target.value as OutreachStatus)}>
            {(Object.keys(STATUS) as OutreachStatus[]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
          </select>
        </label>
        {open ? (
          <label className="pf-field">Next follow-up
            <input type="date" min={today} value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
          </label>
        ) : null}
        <label className="pf-field">Expected hiring date
          <input type="date" value={hiring} onChange={(e) => setHiring(e.target.value)} />
        </label>
        {officers?.length ? (
          <label className="pf-field">Officer
            <select value={owner} onChange={(e) => setOwner(e.target.value)}>
              {officers.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
        ) : null}
        {status === "rejected" ? (
          <label className="pf-field pf-wide">Why it did not convert
            <input value={reason} maxLength={500} required onChange={(e) => setReason(e.target.value)} placeholder="Hiring freeze this year; package below their band" />
          </label>
        ) : null}
        <RecruiterFields value={rec} onChange={setRec} hr={entry} />
        <label className="pf-field pf-wide">Notes
          <textarea rows={2} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
      {status === "converted" && entry.recordedStatus !== "converted" ? (
        <p className="po-note">A company also counts as converted on its own once a drive for it is added this academic year.</p>
      ) : null}
      {error ? <p className="pf-error" role="alert">{error}</p> : null}
      <div className="pf-editor-actions">
        <button type="button" className="erp-primary" onClick={save} disabled={pending}>
          {pending ? <LoaderCircle size={14} className="pf-spin" aria-hidden /> : null} Save
        </button>
        <button type="button" className="erp-secondary" onClick={onDone} disabled={pending}>Cancel</button>
        {history === null ? <button type="button" className="pf-link" onClick={showHistory} disabled={pending}>Show history</button> : null}
        {canDelete ? <button type="button" className="pf-link pf-danger-link" onClick={remove} disabled={pending}>Remove</button> : null}
      </div>
      {history ? <ActivityLog items={history} /> : null}
    </div>
  );
}

type RecruiterValue = { recruiterName: string; recruiterRole: string; recruiterEmail: string; recruiterPhone: string; requirements: string };

/** The company's recruiter contact for this outreach and what it is hiring for. */
export function RecruiterFields({ value, onChange, hr }: {
  value: RecruiterValue; onChange: (v: RecruiterValue) => void;
  hr?: { companyHrName: string | null; companyHrEmail: string | null; companyHrPhone: string | null } | null;
}) {
  const set = (k: keyof RecruiterValue) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [k]: e.target.value });
  const directory = hr && (hr.companyHrName || hr.companyHrEmail || hr.companyHrPhone)
    ? [hr.companyHrName, hr.companyHrEmail, hr.companyHrPhone].filter(Boolean).join(" · ") : null;
  return (
    <>
      <label className="pf-field">Recruiter name
        <input value={value.recruiterName} maxLength={200} autoComplete="off" onChange={set("recruiterName")} />
      </label>
      <label className="pf-field">Designation
        <input value={value.recruiterRole} maxLength={200} autoComplete="off" onChange={set("recruiterRole")} placeholder="Talent acquisition lead" />
      </label>
      <label className="pf-field">Recruiter email
        <input type="email" value={value.recruiterEmail} maxLength={320} autoComplete="off" onChange={set("recruiterEmail")} />
      </label>
      <label className="pf-field">Recruiter phone
        <input type="tel" value={value.recruiterPhone} maxLength={40} autoComplete="off" onChange={set("recruiterPhone")} />
      </label>
      {directory ? <p className="pf-small erp-muted pf-wide">HR contact in the company directory: {directory}</p> : null}
      <label className="pf-field pf-wide">Recruitment requirements
        <textarea rows={2} value={value.requirements} maxLength={2000} onChange={set("requirements")} placeholder="Roles, openings, package, eligibility, timeline" />
      </label>
    </>
  );
}
