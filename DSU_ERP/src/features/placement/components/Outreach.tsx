"use client";
// My outreach: the officer's own company acquisition log, numbers, target and
// what is coming up. Only this officer's records are ever shown here.
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus, X } from "lucide-react";
import { addOutreach } from "@/app/placement/outreach/actions";
import type { Channel, CompanyChoice, OutreachState } from "@/features/placement/lib/performance";
import { CHANNEL, HiringList, MetricStrip, OutreachTable, RecruiterFields, TargetBars, UpcomingList } from "./PerformanceParts";

type PeriodKey = "week" | "month" | "year";
const PERIOD: Record<PeriodKey, [string, string]> = { week: ["This week", "last week"], month: ["This month", "last month"], year: ["This academic year", "last year"] };

export function PlacementOutreach({ state }: { state: OutreachState }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [period, setPeriod] = useState<PeriodKey>("week");
  const { summary } = state;
  const current = summary[period];
  const years = useMemo(() => {
    const y = summary.cohort;
    return [y + 1, y, y - 1, y - 2];
  }, [summary.cohort]);

  return (
    <div className="pf-page">
      <div className="po-heading">
        <div>
          <h1>My outreach</h1>
          <p className="erp-muted">
            Companies you have approached for placements, where each one stands, and your follow-ups. Only you and the Chief Placement Officer can see these numbers.
          </p>
        </div>
        <div className="po-actions">
          <label className="pf-field pf-inline">Academic year
            <select value={state.cohort} onChange={(e) => router.push(`/placement/outreach?cohort=${e.target.value}`, { scroll: false })}>
              {years.map((y) => <option key={y} value={y}>{`${y}-${String((y + 1) % 100).padStart(2, "0")}`}</option>)}
            </select>
          </label>
          <button type="button" className="erp-primary pf-button" onClick={() => setAdding(true)} disabled={adding}>
            <Plus size={16} aria-hidden /> Log an approach
          </button>
        </div>
      </div>

      {adding ? <AddApproach companies={state.companies} cohort={state.cohort} cohortLabel={state.cohortLabel} today={state.today} onClose={() => setAdding(false)} /> : null}

      <section className="erp-panel" aria-labelledby="pf-mine">
        <div className="pf-panel-head">
          <h2 id="pf-mine">My numbers</h2>
          <div className="pf-filters" role="group" aria-label="Period">
            {(Object.keys(PERIOD) as PeriodKey[]).map((k) => (
              <button key={k} type="button" aria-pressed={period === k} onClick={() => setPeriod(k)}>{PERIOD[k][0]}</button>
            ))}
          </div>
        </div>
        <p className="pf-small erp-muted">{period === "year" ? `Companies approached for ${summary.cohortLabel}.` : `${current.from} to ${current.to}.`} Conversion counts only companies approached in the same period.</p>
        <MetricStrip m={current.metrics} prev={current.previous} ratio={current.ratio} prevLabel={PERIOD[period][1]} />
      </section>

      <div className="pf-columns">
        <section className="erp-panel" aria-labelledby="pf-target">
          <h2 id="pf-target">My target for {summary.cohortLabel}</h2>
          <TargetBars target={summary.target} year={summary.year.metrics} achievement={summary.achievement} />
          {summary.target?.month ? (
            <>
              <h3 className="pf-target-period">This month</h3>
              <TargetBars target={summary.target.month} year={summary.month.metrics} achievement={summary.month.achievement} empty="No monthly target set." />
            </>
          ) : null}
          {summary.target?.week ? (
            <>
              <h3 className="pf-target-period">This week</h3>
              <TargetBars target={summary.target.week} year={summary.week.metrics} achievement={summary.week.achievement} empty="No weekly target set." />
            </>
          ) : null}
        </section>
        <section className="erp-panel" aria-labelledby="pf-next">
          <h2 id="pf-next">Coming up</h2>
          <UpcomingList upcoming={state.upcoming} today={state.today} />
        </section>
      </div>

      <section className="erp-panel" aria-labelledby="pf-hiring">
        <h2 id="pf-hiring">Hiring now</h2>
        <p className="pf-small erp-muted">Your converted companies with an upcoming or ongoing drive, and what each one needs.</p>
        <HiringList items={state.hiring} />
      </section>

      <section className="erp-panel" aria-labelledby="pf-log">
        <h2 id="pf-log">Companies · {state.cohortLabel}</h2>
        <OutreachTable entries={state.entries} today={state.today} />
      </section>
    </div>
  );
}

type Stage = "approached" | "responded" | "interested";

/** Logs an approach; the Chief can pass officerId to assign the company to an officer. */
export function AddApproach({ companies, cohort, cohortLabel, today, onClose, officerId, officerName }: {
  companies: CompanyChoice[]; cohort: number; cohortLabel: string; today: string; onClose: () => void; officerId?: string; officerName?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [status, setStatus] = useState<Stage>("approached");
  const [channel, setChannel] = useState<Channel>("email");
  const [rec, setRec] = useState({ recruiterName: "", recruiterRole: "", recruiterEmail: "", recruiterPhone: "", requirements: "" });
  const [approachedOn, setApproachedOn] = useState(today);
  const [followUpOn, setFollowUpOn] = useState("");
  const [hiring, setHiring] = useState("");
  const [notes, setNotes] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companies.filter((c) => !q || c.name.toLowerCase().includes(q)).slice(0, 200);
  }, [query, companies]);
  const chosen = companies.find((c) => c.id === companyId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!chosen) return setError("Pick a company from the list.");
    start(async () => {
      const result = await addOutreach({ companyId, status, channel, approachedOn, followUpOn, expectedHiringOn: hiring, notes, cohortYear: cohort, officerId, ...rec });
      if (result.error) return setError(result.error);
      onClose();
      router.refresh();
    });
  };

  return (
    <form className="erp-panel pf-add" onSubmit={submit} aria-labelledby="pf-add-title">
      <div className="pf-panel-head">
        <h2 id="pf-add-title">{officerName ? `Assign a company to ${officerName}` : "Log an approach"} · {cohortLabel}</h2>
        <button type="button" className="pf-icon" onClick={onClose} aria-label="Close"><X size={16} aria-hidden /></button>
      </div>
      <p className="pf-small erp-muted">
        One officer handles each company per academic year, so a company already being handled cannot be logged again. Companies missing from the list can be added in Companies → Directory.
      </p>
      <div className="pf-form">
        <label className="pf-field">Find a company
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a name" />
        </label>
        <label className="pf-field">Company
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} required size={1}>
            <option value="">{matches.length ? `Choose (${matches.length})` : "No match"}</option>
            {matches.map((c) => (
              <option key={c.id} value={c.id} disabled={c.taken || c.hasDrive}>
                {c.name}{c.mine ? (officerId ? " · already theirs" : " · already yours") : c.owned && !c.ownedByMe ? " · owned by another officer" : c.taken ? " · handled by another officer" : c.hasDrive ? " · already has a drive" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="pf-field">Stage
          <select value={status} onChange={(e) => setStatus(e.target.value as Stage)}>
            <option value="approached">Approached</option>
            <option value="responded">Responded</option>
            <option value="interested">Interested</option>
          </select>
        </label>
        <label className="pf-field">First contact by
          <select value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
            {(Object.keys(CHANNEL) as Channel[]).map((c) => <option key={c} value={c}>{CHANNEL[c]}</option>)}
          </select>
        </label>
        <label className="pf-field">Approached on
          <input type="date" value={approachedOn} max={today} onChange={(e) => setApproachedOn(e.target.value)} required />
        </label>
        <label className="pf-field">Next follow-up
          <input type="date" value={followUpOn} min={today} onChange={(e) => setFollowUpOn(e.target.value)} />
        </label>
        <label className="pf-field">Expected hiring date
          <input type="date" value={hiring} onChange={(e) => setHiring(e.target.value)} />
        </label>
        <RecruiterFields value={rec} onChange={setRec} />
        <label className="pf-field pf-wide">Notes
          <textarea rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Who you spoke to, roles discussed, what they need from us" />
        </label>
      </div>
      {error ? <p className="pf-error" role="alert">{error}</p> : null}
      <div className="pf-editor-actions">
        <button type="submit" className="erp-primary pf-button" disabled={pending}>
          {pending ? <LoaderCircle size={14} className="pf-spin" aria-hidden /> : null} Save
        </button>
        <button type="button" className="erp-secondary" onClick={onClose} disabled={pending}>Cancel</button>
      </div>
    </form>
  );
}
