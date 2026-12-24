"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BriefcaseBusiness, CalendarClock, CalendarDays, CircleCheck, ClipboardList, FileText, Search, X } from "lucide-react";
import { studentFetch } from "../lib/client";
import { readBase64 } from "../lib/files";
import { PageTitle, Metric, Empty, ErrorNote } from "./UI";
import { applicationStage, deadlineLabel, statusText } from "../lib/progress";
import { formatDate } from "@/shared/dates/format";
type Filter = "all" | "eligible" | "open" | "applied" | "closing" | "selected";
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["eligible", "Eligible for me"],
  ["open", "Open for registration"],
  ["closing", "Closing within 7 days"],
  ["applied", "My applications"],
  ["selected", "Selected or placed"],
];
/** A filter named in the address (?view=), as dashboard figures link to it. */
const filterFrom = (view?: string): Filter =>
  FILTERS.some(([value]) => value === view) ? (view as Filter) : "all";
const closingSoon = (drive: Opportunity) => {
  const deadline = deadlineLabel(drive.registration_deadline);
  return !drive.held_at && deadline.open && deadline.tone !== "neutral";
};
const openForMe = (drive: Opportunity) =>
  !drive.application && drive.eligibility.eligible && deadlineLabel(drive.registration_deadline).open;
export type Opportunity = {
  id: string;
  company: string;
  title: string;
  description: string;
  status: string;
  /** Set while the placement office has the drive on hold: visible, but closed to applications. */
  held_at?: string | null;
  package_lpa: string | number;
  location: string | null;
  drive_date: string | null;
  registration_deadline: string | null;
  min_cgpa: string;
  max_backlogs: number;
  min_attendance?: string | number | null;
  branches: string[];
  rounds: string[];
  skills: string;
  required_documents: string;
  original_pdf_url: string | null;
  origin?: "officer" | "company";
  audience_mode?: boolean;
  employment_type?: string | null;
  job_category?: string | null;
  openings?: number | null;
  ctc_fixed_lpa?: string | number | null;
  ctc_variable_lpa?: string | number | null;
  stipend_monthly?: string | number | null;
  internship_months?: number | null;
  bond_months?: number | null;
  bond_details?: string | null;
  work_mode?: string | null;
  joining_date?: string | null;
  company_industry?: string | null;
  company_website?: string | null;
  company_about?: string | null;
  company_headquarters?: string | null;
  jd_file?: { id: string; filename: string; size: number } | null;
  eligibility: { eligible: boolean; gaps: string[]; basis: string };
  /** shared: false when the placement office registered the student and they have not confirmed sharing yet. */
  application: { status: string; current_round: number; shared?: boolean } | null;
  // Only on the drive detail. Venue, link and instructions only for the round you are awaiting.
  schedules?: RoundSlot[];
};
type RoundSlot = {
  round: number;
  text: string;
  mode: "on-campus" | "online";
  venue: string | null;
  meeting_link: string | null;
  instructions: string | null;
  yours: boolean;
};
type ResumeFile = { id: string; filename: string; size: number; created_at: string };
const EMPLOYMENT: Record<string, string> = {
  "full-time": "Full-time",
  internship: "Internship",
  "internship-ppo": "Internship with pre-placement offer",
  contract: "Contract",
};
const WORK_MODE: Record<string, string> = { onsite: "On-site", hybrid: "Hybrid", remote: "Remote" };
const rupees = (value: string | number) => `₹${Number(value).toLocaleString("en-IN")}`;
/** Up to two initials for a company's mark: "EY" stays "EY", "Tata Consultancy Services" gives "TC". */
const companyInitials = (name: string) => {
  const [first = "", second = ""] = name.replace(/\(.*?\)/g, "").match(/[\p{L}\p{N}]+/gu) || [];
  if (!first) return "?";
  if (second) return (first.charAt(0) + second.charAt(0)).toUpperCase();
  return (first === first.toUpperCase() ? first.slice(0, 2) : first.charAt(0)).toUpperCase();
};
/** "2026-12-18" as "18/12/2026", read as a calendar date (no time zone shift). */
const shortDate = (value: string) => formatDate(String(value).slice(0, 10));
// The fields a student shares by applying, shown before they confirm.
export const SHARED_FIELDS =
  "your name, USN, branch, batch, CGPA, current backlogs, application status, college email and phone number";
export async function openFile(id: string) {
  const { url } = await studentFetch<{ url: string }>(`files/${id}/link`);
  window.open(url, "_blank", "noopener,noreferrer");
}
export type OpportunityList = {
  rows: Opportunity[];
  total: number;
  page: number;
  limit: number;
};
function offerFacts(drive: Opportunity): [string, string | null | undefined][] {
  const facts: [string, string | null | undefined][] = [
    ["Role type", drive.employment_type ? EMPLOYMENT[drive.employment_type] || drive.employment_type : null],
    ["Job category", drive.job_category],
    ["Openings", drive.openings ? String(drive.openings) : null],
    ["Total CTC", `${drive.package_lpa} LPA`],
  ];
  if (drive.ctc_fixed_lpa !== null && drive.ctc_fixed_lpa !== undefined) facts.push(["Fixed pay", `${drive.ctc_fixed_lpa} LPA`]);
  if (drive.ctc_variable_lpa !== null && drive.ctc_variable_lpa !== undefined) facts.push(["Variable pay", `${drive.ctc_variable_lpa} LPA`]);
  if (drive.stipend_monthly !== null && drive.stipend_monthly !== undefined)
    facts.push([
      "Internship stipend",
      `${rupees(drive.stipend_monthly)} per month${drive.internship_months ? ` for ${drive.internship_months} month${drive.internship_months === 1 ? "" : "s"}` : ""}`,
    ]);
  facts.push(["Work mode", drive.work_mode ? WORK_MODE[drive.work_mode] || drive.work_mode : null]);
  facts.push(["Joining", drive.joining_date ? formatDate(drive.joining_date.slice(0, 10)) : null]);
  facts.push([
    "Service agreement",
    drive.bond_months === null || drive.bond_months === undefined
      ? drive.bond_details || null
      : drive.bond_months === 0
        ? "No bond"
        : `${drive.bond_months} month${drive.bond_months === 1 ? "" : "s"}${drive.bond_details ? `. ${drive.bond_details}` : ""}`,
  ]);
  return facts;
}
export function PlacementBoard({
  initial,
  driveId,
  view,
}: {
  initial: OpportunityList;
  driveId?: string;
  /** The list to start on, for example "applied" from the dashboard. */
  view?: string;
}) {
  const [data, setData] = useState(initial),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState<Opportunity | null>(null),
    [error, setError] = useState(""),
    // The drive list and the dialog's apply/withdraw are independent.
    [loading, setLoading] = useState(false),
    [acting, setActing] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [confirmWithdraw, setConfirmWithdraw] = useState(false),
    [resumes, setResumes] = useState<{ rows: ResumeFile[]; storage: boolean } | null>(null),
    [resumeId, setResumeId] = useState(""),
    [uploading, setUploading] = useState(false),
    [filter, setFilter] = useState<Filter>(() => filterFrom(view));
  const matches = (drive: Opportunity, value: Filter) =>
    value === "eligible"
      ? openForMe(drive)
      : value === "applied"
        ? !!drive.application
        : value === "closing"
          ? closingSoon(drive)
          : value === "open"
            ? !drive.held_at && deadlineLabel(drive.registration_deadline).open
            : value === "selected"
              ? ["selected", "placed"].includes(String(drive.application?.status))
              : true;
  // A figure shows its list: choose the filter and bring the list into view.
  const show = (value: Filter) => {
    setFilter(value);
    requestAnimationFrame(() => document.getElementById("drives")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const visible = data.rows.filter((drive) => matches(drive, filter));
  const dialog = useRef<HTMLDialogElement>(null);
  // A synchronous lock: state updates land on the next render, so a quick
  // second click could otherwise send a second apply or withdraw.
  const inFlight = useRef(false);
  // Bumped by every open: a slower response for an earlier drive (or its
  // resume list) must not replace the drive opened last.
  const openSeq = useRef(0);
  const open = async (id: string) => {
    const token = ++openSeq.current;
    setError("");
    setConfirmed(false);
    setConfirmWithdraw(false);
    if (selected?.id !== id) {
      setResumes(null);
      setResumeId("");
    }
    try {
      const drive = await studentFetch<Opportunity>(`opportunities/${id}`);
      if (token !== openSeq.current) return;
      setSelected(drive);
      if (!dialog.current?.open) dialog.current?.showModal();
      // Resumes are needed to apply, to apply again after withdrawing, or to confirm sharing.
      if (!drive.application || drive.application.status === "withdrawn" || drive.application.shared === false)
        await loadResumes(undefined, token);
    } catch (e) {
      if (token === openSeq.current) setError((e as Error).message);
    }
  };
  useEffect(() => {
    if (driveId) void open(driveId);
  }, [driveId]);
  const load = async (page = 1) => {
    setLoading(true);
    setError("");
    try {
      setData(
        await studentFetch<OpportunityList>(
          "opportunities?" +
            new URLSearchParams({ search, page: String(page) }),
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  const loadResumes = async (select?: string, token = openSeq.current) => {
    try {
      const list = await studentFetch<{ rows?: ResumeFile[]; storage?: boolean }>("resumes");
      if (token !== openSeq.current) return;
      const rows = Array.isArray(list?.rows) ? list.rows : [];
      setResumes({ rows, storage: list?.storage === true });
      setResumeId(select || rows[0]?.id || "");
    } catch {
      if (token === openSeq.current) setResumes({ rows: [], storage: false });
    }
  };
  const uploadResume = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name)) return setError("Choose a PDF resume.");
    if (file.size > 10 * 1024 * 1024) return setError("Choose a PDF of 10 MB or less.");
    const token = openSeq.current;
    setUploading(true);
    setError("");
    try {
      const saved = await studentFetch<{ file?: { id: string } }>("documents", {
        method: "POST",
        body: { filename: file.name, kind: "resume", data: await readBase64(file) },
      });
      await loadResumes(saved.file?.id, token);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };
  const resumeRequired = selected?.origin === "company";
  // A student who withdrew may apply again while registration is open.
  const canRegister =
    !!selected && (!selected.application || selected.application.status === "withdrawn") && selected.eligibility.eligible;
  const withdrawable = !!selected?.application && ["registered", "in-progress", "selected"].includes(selected.application.status);
  // Registered by the placement office: the student confirms sharing their profile with the company.
  const needsConsent =
    !!selected?.application &&
    selected.application.shared === false &&
    ["registered", "in-progress", "selected", "placed"].includes(selected.application.status);
  const sharing = canRegister || needsConsent;
  const withdrawYes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmWithdraw) withdrawYes.current?.focus();
  }, [confirmWithdraw]);
  const apply = async (withdraw = false) => {
    // Registering needs the review box; withdrawing needs the red confirmation.
    if (!selected || (withdraw ? !confirmWithdraw : !confirmed)) return;
    if (inFlight.current || acting || (!withdraw && resumeRequired && !resumeId)) return;
    inFlight.current = true;
    setActing(true);
    setError("");
    try {
      await studentFetch(
        `opportunities/${selected.id}/${withdraw ? "withdraw" : needsConsent ? "share" : "apply"}`,
        {
          method: "POST",
          body: withdraw
            ? { confirmed: true }
            : needsConsent
              ? { consent: true, resumeFileId: resumeId || null }
              : { confirmed: true, consent: true, resumeFileId: resumeId || null },
        },
      );
      // Refresh the drive and the list together after the change is saved.
      await Promise.all([open(selected.id), load(data.page)]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inFlight.current = false;
      setActing(false);
    }
  };
  return (
    <>
      <PageTitle
        eyebrow="DSU / PLACEMENT"
        title="Placement drives"
        description="Published campus drives, your eligibility for each one and where your applications stand."
      />
      <dl className="st-dash-kpis" aria-label="Placement drives at a glance">
        {[
          { label: "Published drives", value: data.total, note: "Shared by the placement office", Icon: BriefcaseBusiness, list: "all" as Filter },
          { label: "Open & eligible for you", value: data.rows.filter(openForMe).length, note: data.total > data.rows.length ? "On this page" : "Ready to register", Icon: CircleCheck, list: "eligible" as Filter },
          { label: "Closing within 7 days", value: data.rows.filter(closingSoon).length, note: "Register before they close", Icon: CalendarClock, list: "closing" as Filter },
          { label: "Your applications", value: data.rows.filter((item) => item.application).length, note: data.total > data.rows.length ? "On this page" : "Drives you registered for", Icon: ClipboardList, list: "applied" as Filter },
        ].map(({ label, value, note, Icon, list }) => (
          <div key={label} className="st-dash-card st-kpi-link">
            <dt>{label}</dt>
            <dd>{value}</dd>
            <dd className="st-dash-kpi-note">{note}</dd>
            <span className="st-dash-kpi-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.8} /></span>
            <button type="button" className="st-kpi-hit" onClick={() => show(list)} aria-pressed={filter === list}>
              <span className="st-visually-hidden">Show {label.toLowerCase()}</span>
            </button>
          </div>
        ))}
      </dl>
      <div id="drives" className="st-dash-card st-pl-toolbar">
        <form
          className="st-pl-search"
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <label className="st-pl-search-field">
            <Search size={16} aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              maxLength={100}
              placeholder="Search companies, roles or job descriptions…"
              aria-label="Search opportunities"
            />
          </label>
          <button className="st-button" disabled={loading}>
            {loading ? "Searching…" : "Search opportunities"}
          </button>
        </form>
        <div className="st-filter-row" role="group" aria-label="Filter opportunities">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
              <span>{data.rows.filter((drive) => matches(drive, value)).length}</span>
            </button>
          ))}
        </div>
      </div>
      <ErrorNote message={error} />
      {visible.length ? (
        <div className="st-pl-grid">
          {visible.map((drive) => {
            const deadline = deadlineLabel(drive.registration_deadline);
            const role = drive.employment_type ? EMPLOYMENT[drive.employment_type] || drive.employment_type : null;
            const mode = drive.work_mode ? WORK_MODE[drive.work_mode] || drive.work_mode : null;
            const internship = drive.employment_type === "internship";
            const stage = drive.application ? applicationStage(drive.application, drive.rounds)?.label : null;
            const gaps = drive.eligibility.gaps.length;
            const [state, status] = drive.held_at
              ? ["blocked", drive.application ? `On hold · ${stage || "Applied"}` : "On hold"]
              : drive.application
              ? ["applied", stage || "Applied"]
              : drive.eligibility.eligible && deadline.open
                ? ["open", "Eligible"]
                : drive.eligibility.eligible
                  ? ["closed", "Registration closed"]
                  : ["blocked", gaps ? `${gaps} requirement${gaps === 1 ? "" : "s"} not met` : "Not open"];
            const about = [drive.company_industry, drive.job_category].filter(Boolean).join(" · ");
            return (
              <article className="st-co-card" key={drive.id} data-state={state}>
                <header className="st-co-head">
                  <span className="st-co-mark" aria-hidden="true">{companyInitials(drive.company)}</span>
                  <div className="st-co-name">
                    <h2>
                      {/* The whole card opens the drive; this button carries its name. */}
                      <button
                        type="button"
                        className="st-co-open"
                        aria-label={`View opportunity: ${drive.title} at ${drive.company}`}
                        onClick={() => void open(drive.id)}
                      >
                        {drive.company}
                      </button>
                    </h2>
                    {about && <p>{about}</p>}
                  </div>
                  <span className="st-co-status" data-state={state}>{status}</span>
                </header>
                <p className="st-co-role">{drive.title}</p>
                {/* Not eligible: say why on the card itself, not only inside the drive. */}
                {drive.held_at && <p className="st-co-reason">The placement office has paused this drive.</p>}
                {state === "blocked" && gaps > 0 && !drive.held_at && (
                  <p className="st-co-reason">
                    {drive.eligibility.gaps[0]}
                    {gaps > 1 ? ` (and ${gaps - 1} more reason${gaps === 2 ? "" : "s"})` : ""}
                  </p>
                )}
                <dl className="st-co-figures">
                  <div>
                    <dt>{internship && drive.stipend_monthly ? "Stipend" : "Package"}</dt>
                    <dd>
                      {internship && drive.stipend_monthly
                        ? <>{rupees(drive.stipend_monthly)}<small>/month</small></>
                        : <>{drive.package_lpa}<small> LPA</small></>}
                    </dd>
                  </div>
                  <div>
                    <dt>Type</dt>
                    <dd>{role || "Not specified"}</dd>
                  </div>
                  <div>
                    <dt>Location</dt>
                    <dd>{drive.location ? `${drive.location}${mode ? ` · ${mode}` : ""}` : mode || "Not specified"}</dd>
                  </div>
                </dl>
                <footer className="st-co-foot">
                  <span className="st-co-deadline" data-tone={deadline.tone}>
                    <CalendarDays size={14} aria-hidden="true" />
                    {drive.registration_deadline
                      ? `${deadline.text} · ${shortDate(drive.registration_deadline)}`
                      : deadline.text}
                  </span>
                  <span className="st-co-cta" aria-hidden="true">
                    View details <ArrowUpRight size={14} />
                  </span>
                </footer>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="st-dash-card st-pl-empty">
          <span aria-hidden="true"><BriefcaseBusiness size={20} strokeWidth={1.7} /></span>
          <Empty
            title={
              filter !== "all" && data.rows.length
                ? "Nothing here with this filter."
                : search
                  ? "No opportunities match this search."
                  : "Your next opportunity is on its way."
            }
          >
            {filter !== "all" && data.rows.length
              ? "Switch to All to see every published opportunity on this page."
              : search
              ? "Try a company name, role or a broader term."
              : "Drives the placement office shares with you will appear here."}
          </Empty>
        </div>
      )}
      <div className="st-pl-pager">
        <span className="st-muted">
          Page {data.page} · {data.total} {data.total === 1 ? "opportunity" : "opportunities"}
        </span>
        <div className="st-actions">
          <button
            className="st-button st-button-secondary"
            disabled={data.page <= 1 || loading}
            onClick={() => void load(data.page - 1)}
          >
            ← Previous
          </button>
          <button
            className="st-button st-button-secondary"
            disabled={data.page * data.limit >= data.total || loading}
            onClick={() => void load(data.page + 1)}
          >
            Next →
          </button>
        </div>
      </div>
      <dialog
        className="st-dialog"
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
        aria-label="Placement opportunity"
      >
        {selected && (
          <>
            <div className="st-dialog-header">
              <div>
                <p className="st-eyebrow">{selected.company}</p>
                <h2>{selected.title}</h2>
              </div>
              <button
                className="st-icon-button"
                onClick={() => dialog.current?.close()}
                aria-label="Close opportunity"
              >
                <X size={20} />
              </button>
            </div>
            <div className="st-dialog-body">
              <div className="st-metrics">
                <Metric label="Package" value={`${selected.package_lpa} LPA`} />
                <Metric
                  label="Current stage"
                  value={
                    <span style={{ fontSize: 18 }}>
                      {selected.held_at && !selected.application ? "On hold" : statusText(selected.application?.status || selected.status)}
                    </span>
                  }
                />
              </div>
              {selected.held_at && (
                <p className="st-hold-note" role="note">
                  <strong>This drive is on hold.</strong>{" "}
                  {selected.application
                    ? "Your application is kept. You will be told when the drive resumes."
                    : "You can apply once the placement office resumes it."}
                </p>
              )}
              {selected.application && (() => {
                const stage = applicationStage(selected.application, selected.rounds);
                return stage ? (
                  <section className="st-stage" aria-label="Application progress">
                    <strong>{stage.label}</strong>
                    <ol>
                      {selected.rounds.map((round, index) => (
                        <li
                          key={index}
                          className={
                            index + 1 < stage.step || (stage.finished && stage.label !== "Withdrawn" && !stage.label.startsWith("Not selected"))
                              ? "is-done"
                              : index + 1 === stage.step && !stage.finished
                                ? "is-current"
                                : ""
                          }
                        >
                          {round}
                        </li>
                      ))}
                    </ol>
                    {(() => {
                      const next = selected.schedules?.find((slot) => slot.yours);
                      if (!next) return null;
                      return (
                        <div className="st-next-round" role="note">
                          <CalendarClock size={16} aria-hidden="true" />
                          <div>
                            <strong>Your next round: {selected.rounds[next.round - 1]}</strong>
                            <span>{next.text}</span>
                            {next.meeting_link && (
                              <a href={next.meeting_link} target="_blank" rel="noopener noreferrer">Join link</a>
                            )}
                            {next.instructions && <p className="st-preserve">{next.instructions}</p>}
                          </div>
                        </div>
                      );
                    })()}
                  </section>
                ) : null;
              })()}
              {(selected.company_about || selected.company_industry || selected.company_headquarters || selected.company_website) && (
                <section className="st-company-about" aria-label={`About ${selected.company}`}>
                  <h3>About {selected.company}</h3>
                  {selected.company_about && <p className="st-muted st-preserve">{selected.company_about}</p>}
                  <p className="st-muted">
                    {[selected.company_industry, selected.company_headquarters].filter(Boolean).join(" · ")}
                    {selected.company_website && (
                      <>
                        {selected.company_industry || selected.company_headquarters ? " · " : ""}
                        <a href={selected.company_website} target="_blank" rel="noopener noreferrer">
                          {selected.company_website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                        </a>
                      </>
                    )}
                  </p>
                </section>
              )}
              <h3>The offer</h3>
              <dl className="st-details">
                {offerFacts(selected).map(([title, value]) => (
                  <div key={title}>
                    <dt>{title}</dt>
                    <dd>{value || "Not specified"}</dd>
                  </div>
                ))}
              </dl>
              <h3>Schedule and eligibility</h3>
              <dl className="st-details">
                {[
                  ["Location", selected.location],
                  ["Drive date", selected.drive_date ? formatDate(selected.drive_date.slice(0, 10)) : null],
                  [
                    "Registration closes",
                    selected.registration_deadline
                      ? `${formatDate(selected.registration_deadline.slice(0, 10))} · ${deadlineLabel(selected.registration_deadline).text}`
                      : null,
                  ],
                  ...(selected.audience_mode
                    ? [["Who can apply", "Students the placement office selected for this drive"]]
                    : [
                        ["CGPA requirement", `${selected.min_cgpa}+`],
                        ["Current backlogs allowed", String(selected.max_backlogs)],
                        [
                          "Minimum attendance",
                          selected.min_attendance === null ||
                          selected.min_attendance === undefined
                            ? "No limit"
                            : `${Number(selected.min_attendance)}%`,
                        ],
                        [
                          "Permitted branches",
                          selected.branches.join(", ") || "All branches",
                        ],
                      ]),
                ].map(([title, value]) => (
                  <div key={title}>
                    <dt>{title}</dt>
                    <dd>{value || "Not specified"}</dd>
                  </div>
                ))}
              </dl>
              <h3>About the role</h3>
              <p className="st-preserve st-muted">
                {selected.description ||
                  "No additional description has been published."}
              </p>
              {selected.skills && (
                <>
                  <h3>Required skills</h3>
                  <p className="st-muted">{selected.skills}</p>
                </>
              )}
              <h3>Selection process</h3>
              <ol className="st-bullets">
                {selected.rounds.map((round, index) => {
                  const slot = selected.schedules?.find((s) => s.round === index + 1);
                  return (
                    <li key={index}>
                      {round}
                      {slot && <span className="st-muted"> · {slot.text}</span>}
                    </li>
                  );
                })}
              </ol>
              {selected.required_documents && (
                <>
                  <h3>Required documents</h3>
                  <p className="st-muted">{selected.required_documents}</p>
                </>
              )}
              {selected.jd_file && (
                <button
                  type="button"
                  className="st-button st-button-secondary"
                  onClick={() => void openFile(selected.jd_file!.id).catch((e) => setError((e as Error).message))}
                >
                  <FileText size={15} aria-hidden="true" /> Open the job description (PDF)
                </button>
              )}
              {selected.original_pdf_url && (
                <a
                  className="st-button st-button-secondary"
                  href={selected.original_pdf_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open original drive PDF ↗
                </a>
              )}
              <section className="st-eligibility">
                <strong>
                  {selected.eligibility.eligible
                    ? "You meet the current registration requirements."
                    : selected.eligibility.gaps.length
                      ? `You cannot register for this drive because:`
                      : "Registration is not open for this drive."}
                </strong>
                {selected.eligibility.gaps.length > 0 && (
                  <ul className="st-bullets">
                    {selected.eligibility.gaps.map((gap) => (
                      <li key={gap}>{gap}</li>
                    ))}
                  </ul>
                )}
                <p className="st-muted">{selected.eligibility.basis}</p>
              </section>
              <div className="st-form">
                {withdrawable && !selected.held_at && !selected.eligibility.eligible && selected.eligibility.gaps.length > 0 && (
                  // Still registered, but no longer meets the rules: the placement office decides.
                  <p className="st-muted st-withdrawn-note">
                    You no longer meet this drive&apos;s requirements ({selected.eligibility.gaps.join("; ")}). Your application stays
                    open, but this drive may not lead to an offer. The placement office will decide.
                  </p>
                )}
                {needsConsent && (
                  <p className="st-muted st-withdrawn-note">
                    The placement office registered you for this drive. Confirm sharing your profile with {selected.company}:
                    until you do, the company does not see your application.
                  </p>
                )}
                {sharing && (
                  <fieldset className="st-apply-share">
                    <legend>Resume to share{resumeRequired ? "" : " (optional)"}</legend>
                    {resumes === null ? (
                      <p className="st-muted">Loading your resumes…</p>
                    ) : resumes.rows.length ? (
                      <select
                        className="st-input"
                        value={resumeId}
                        onChange={(e) => setResumeId(e.target.value)}
                        aria-label="Resume to share"
                      >
                        {!resumeRequired && <option value="">Do not attach a resume</option>}
                        {resumes.rows.map((resume, index) => (
                          <option key={resume.id} value={resume.id}>
                            {resume.filename}, uploaded {formatDate(resume.created_at)}
                            {index === 0 ? " (latest)" : ""}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="st-muted">
                        {resumes.storage
                          ? "You have no resume PDF yet. Upload one to apply."
                          : "Resume uploads are not available right now. Contact the placement office."}
                      </p>
                    )}
                    {resumes?.storage && (
                      <label className="st-upload-link">
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          disabled={uploading}
                          onChange={(e) => void uploadResume(e.target.files?.[0])}
                        />
                        {uploading ? "Uploading…" : resumes.rows.length ? "Upload a different resume" : "Upload a resume PDF"}
                      </label>
                    )}
                    {/* Registering is the consent: the terms stay in plain view next to the button. */}
                    <p className="st-muted st-apply-consent">
                      By {needsConsent ? "confirming" : "registering"}, you agree to share {SHARED_FIELDS}
                      {resumeId ? ", and the selected resume," : ""} with {selected.company} once the placement office
                      releases applicants for this drive.
                    </p>
                  </fieldset>
                )}
                {sharing && (
                  <label>
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                    />
                    I have reviewed the role and requirements, and want to apply.
                  </label>
                )}
                {selected.application?.status === "withdrawn" && (
                  <p className="st-muted st-withdrawn-note">
                    You withdrew this application. It is no longer with {selected.company}.
                    {canRegister ? " You can apply again until registration closes." : ""}
                  </p>
                )}
                <ErrorNote message={error} />
                {withdrawable && confirmWithdraw ? (
                  // Withdrawing is deliberate: a red confirmation that says what happens.
                  <div className="st-confirm-danger" role="alertdialog" aria-labelledby="withdraw-title" aria-describedby="withdraw-text">
                    <strong id="withdraw-title">Withdraw your application?</strong>
                    <p id="withdraw-text">
                      Your application for {selected.title} at {selected.company} will be withdrawn and the placement office will no longer
                      consider you for this drive. If registration has closed, you cannot register again.
                    </p>
                    <div className="st-actions">
                      <button
                        ref={withdrawYes}
                        className="st-button st-button-danger"
                        disabled={acting}
                        onClick={() => void apply(true)}
                      >
                        {acting ? "Withdrawing…" : "Yes, withdraw"}
                      </button>
                      <button className="st-button st-button-secondary" disabled={acting} onClick={() => setConfirmWithdraw(false)}>
                        Keep my application
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="st-actions">
                    {sharing && (
                      <button
                        className="st-button"
                        disabled={!confirmed || (resumeRequired && !resumeId) || acting || uploading}
                        onClick={() => void apply()}
                      >
                        {needsConsent
                          ? "Confirm and share my profile"
                          : selected.application
                            ? "Apply again ↗"
                            : "Register for this drive ↗"}
                      </button>
                    )}
                    {withdrawable && (
                      <button className="st-button st-button-danger" disabled={acting} onClick={() => setConfirmWithdraw(true)}>
                        Withdraw application
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
