import Link from "next/link";
import { DateLabel, Progress } from "./UI";
import { ArrowRight, ArrowUpRight, Mic, Sparkles, MessageSquare, Check, ChevronDown, FileText, BriefcaseBusiness, GraduationCap, ClipboardList, Trophy, CalendarClock } from "lucide-react";
import type { Notice, OfficialStudent } from "../lib/types";
import { PLATFORM_LABELS, type SkillsProfile } from "../lib/skills";
import { PLACEMENT_PLATFORMS, type StudentScope } from "../lib/scope";
import { SkillsDashboard } from "./TechnicalProfile";
import { NotificationsPanel } from "@/shared/notifications/Notifications";
import type { NotificationList } from "@/shared/notifications/types";
import { academicStanding, activitySeries, deadlineLabel, readinessChecklist, statusText, type ActivityDay } from "../lib/progress";
import { formatDate } from "@/shared/dates/format";
import { OfferLetterReminder, type LetterDue } from "./OfferLetter";
export type DashboardData = {
  official: OfficialStudent;
  profile: { fullName?: string };
  onboarded: boolean;
  score: number | null;
  band: string;
  basis: string;
  skills: {
    overall: number | null;
    communication: number | null;
    accuracy: number | null;
    confidence: number | null;
  };
  sessions: number;
  plans: number;
  assessments: number;
  resume: { id: string; created_at: string } | null;
  latestSession: {
    id: string;
    report: { strengths: string[]; improvements: string[]; nextPlan: string[] };
    ended_at: string;
  } | null;
  streak: { current: number; best: number };
  activityDates: string[];
  // Preparation activity per campus day; older backends omit it.
  activity?: ActivityDay[];
  pipeline?: {
    registered: number;
    inProgress: number;
    selected: number;
    placed: number;
    rejected: number;
    total: number;
  };
  schedule: {
    id: string;
    title: string;
    kind: string;
    starts_at: string;
    location: string | null;
  }[];
  deadlines: {
    id: string;
    title: string;
    company: string;
    registration_deadline: string;
  }[];
  applications: {
    id: string;
    company: string;
    title: string;
    status: string;
    drive_id: string;
  }[];
  notifications: Notice[];
  /** Offers still missing their letter; older backends omit it. */
  lettersDue?: LetterDue[];
  next: { title: string; reason: string; href: string; label: string };
  academicEligibility: boolean | null;
};
/** The placement list behind an application stage. */
const stageList = (label: string) =>
  /^(selected|placed)$/i.test(label) ? "/student/placement?view=selected#drives" : "/student/placement?view=applied#drives";

export function ReadinessRing({ data }: { data: DashboardData }) {
  return (
    <div
      className="st-ring"
      style={{ "--score": `${data.score ?? 0}%` } as React.CSSProperties}
    >
      <div>
        {/* No score yet: the band says "Not measured"; no placeholder dash. */}
        {data.score !== null && <strong>{data.score}</strong>}
        <small>{data.band}</small>
      </div>
    </div>
  );
}
function ActivityStrip({ activity }: { activity: ActivityDay[] }) {
  const days = activitySeries(activity);
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(1, ...days.map((day) => day.count));
  const label = (day: string) => formatDate(day);
  return (
    <div className="st-spark-wrap">
      <div className="st-spark-head">
        <span>Last 14 days</span>
        <small>
          {total
            ? `${total} completed ${total === 1 ? "activity" : "activities"}`
            : "No completed activity yet"}
        </small>
      </div>
      <ol
        className="st-spark"
        aria-label={`Completed interviews, assessments and resume reports per day over the last 14 days: ${total} in total`}
      >
        {days.map((day) => (
          <li
            key={day.day}
            title={`${label(day.day)}: ${day.count}`}
            className={day.count ? "is-active" : ""}
          >
            <span
              style={{ height: `${day.count ? Math.max(18, (day.count / peak) * 100) : 6}%` }}
            />
            <small className="st-visually-hidden">
              {label(day.day)}: {day.count}
            </small>
          </li>
        ))}
      </ol>
      <div className="st-spark-axis" aria-hidden="true">
        <small>{label(days[0].day)}</small>
        <small>Today</small>
      </div>
    </div>
  );
}
export function Dashboard({ data, skills, skillsError, notices = null, careerIntelligence = false, scope = "full" }: { data: DashboardData; skills?: SkillsProfile | null; skillsError?: string; notices?: NotificationList | null; careerIntelligence?: boolean; scope?: StudentScope }) {
  if (scope === "placement") return <PlacementHome data={data} skills={skills} skillsError={skillsError} notices={notices} />;
  // /student/onboarding is now skills onboarding; profile setup (registration)
  // lives at /onboarding.
  const next = data.next.href === "/student/onboarding" ? { ...data.next, href: "/onboarding" } : data.next;
  const words = (data.profile.fullName || data.official.full_name).trim().split(/\s+/);
  const first = words.find((word) => word.replace(/\./g, "").length > 1) || words[0] || "there";
  const name = first === first.toUpperCase() ? first[0] + first.slice(1).toLowerCase() : first;
  const now = new Date();
  const hour = Number(now.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const standing = academicStanding(data.official.cgpa);
  const checklist = readinessChecklist({ onboarded: data.onboarded, resume: !!data.resume, sessions: data.sessions, assessments: data.assessments, applications: data.pipeline?.total ?? data.applications.length });
  const pipeline = data.pipeline ? [
    ["Registered", data.pipeline.registered], ["In progress", data.pipeline.inProgress],
    ["Selected", data.pipeline.selected], ["Placed", data.pipeline.placed], ["Rejected", data.pipeline.rejected],
  ] : ["registered", "in-progress", "selected", "placed", "rejected"].map((status) => [statusText(status), data.applications.filter((item) => item.status === status).length]);
  const tools = [
    { title: "Practise an interview", note: "Build confidence in your answers", href: "/student/interview?view=create", Icon: Mic },
    { title: "Take a mock test", note: "Give your knowledge a workout", href: "/student/ai-mock-test", Icon: Sparkles },
    { title: "Ask F.R.I.D.A.Y.", note: "Think through your next move", href: "/student/friday", Icon: MessageSquare },
    {
      title: data.resume ? "View career report" : "Explore career report",
      note: data.resume
        ? "Your resume report is ready. Revisit your role fit and recommended improvements."
        : "Bring your experience into focus with a resume and role-fit report.",
      href: "/student/resume",
      Icon: FileText,
    },
  ];
  return (
    <div className="st-home st-home--compact">
      <header className="st-home-welcome">
        <div>
          <p className="st-home-date">{now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long" })}, {formatDate(now)}</p>
          <h1>{greeting}, {name}.</h1>
        </div>
        <nav className="st-home-launcher" aria-label="Start preparing">
          {tools.map(({ title, note, href, Icon }) => (
            <Link key={href} href={href} title={note}>
              <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
              {title}
            </Link>
          ))}
        </nav>
      </header>

      <OfferLetterReminder due={data.lettersDue ?? []} />

      <section className="st-home-next" aria-labelledby="home-next-title">
        <div><p className="st-home-kicker">A good next step</p><h2 id="home-next-title">{next.title}</h2><p>{next.reason}</p></div>
        <Link className="st-home-primary" href={next.href}>{next.label}<ArrowRight size={16} /></Link>
      </section>

      {checklist.done < checklist.steps.length && <details className="st-home-checklist" open={!data.onboarded}>
        <summary><span>Make the most of your workspace</span><small>{checklist.done} of {checklist.steps.length} complete</small></summary>
        <ol>{checklist.steps.map((step) => <li key={step.key} data-done={step.done}>
          <span className="st-home-step-mark" aria-hidden="true">{step.done && <Check size={12} />}</span>
          {step.done ? <span>{step.title}<small>Completed</small></span> : <Link href={step.href}>{step.title}<small>{step.hint}</small></Link>}
          {!step.done && <ArrowUpRight size={14} aria-hidden="true" />}
        </li>)}</ol>
      </details>}

      <dl className="st-home-stats" aria-label="Your progress at a glance">
        {[
          { label: "Interviews completed", value: data.sessions, note: data.plans + " saved plans", href: "/student/interview" },
          { label: "Assessments completed", value: data.assessments, note: "Completed attempts", href: "/student/assessments" },
          { label: "Day preparation streak", value: data.streak.current, note: `Best streak: ${data.streak.best} ${data.streak.best === 1 ? "day" : "days"}`, href: null },
          { label: "Official CGPA", value: standing.value, note: standing.note, href: null },
        ].map((item) => <div key={item.label} title={item.note} className={item.href ? "st-kpi-link" : undefined}><dt>{item.label}</dt><dd>{item.value}</dd>{item.href && <Link className="st-kpi-hit" href={item.href}><span className="st-visually-hidden">Open {item.label.toLowerCase()}</span></Link>}</div>)}
      </dl>

      <div className="st-home-columns">
        <div className="st-home-main">
          <section className="st-home-section" aria-labelledby="home-upcoming-title">
            <header><h2 id="home-upcoming-title">Coming up</h2><Link href="/student/timetable">Plan your week<ArrowUpRight size={14} /></Link></header>
            {data.deadlines.length > 0 && <div className="st-home-deadlines">{data.deadlines.slice(0, 4).map((drive) => <Link key={drive.id} href={`/student/placement?drive=${drive.id}`}><div><strong>{drive.company}</strong><span>{drive.title}</span></div><span className={`st-chip st-chip-${deadlineLabel(drive.registration_deadline).tone}`}>{deadlineLabel(drive.registration_deadline).text}</span></Link>)}</div>}
            {data.schedule.length > 0 && <div className="st-home-rows st-home-events">{data.schedule.slice(0, 4).map((event) => <article key={event.id}><div><strong>{event.title}</strong><span>{event.kind}{event.location ? ` · ${event.location}` : ""}</span></div><span className="st-home-event-time"><DateLabel value={event.starts_at} /></span></article>)}</div>}
            {!data.schedule.length && !data.deadlines.length && <p className="st-home-quiet">No upcoming events or drive deadlines. A little room to focus on your next practice session.</p>}
            {(data.schedule.length > 4 || data.deadlines.length > 4) && <Link className="st-home-text-link" href="/student/placement">All placement opportunities<ArrowUpRight size={14} /></Link>}
          </section>

          <section className="st-home-section st-home-applications" aria-labelledby="home-applications-title">
            <header><h2 id="home-applications-title">Placement journey</h2><Link href="/student/placement">Explore drives<ArrowUpRight size={14} /></Link></header>
            <dl className="st-home-pipeline">{pipeline.map(([label, count]) => <div key={String(label)} className="st-kpi-link"><dt>{label}</dt><dd>{count}</dd><Link className="st-kpi-hit" href={stageList(String(label))}><span className="st-visually-hidden">Show {String(label).toLowerCase()} applications</span></Link></div>)}</dl>
            {data.applications.length ? <div className="st-home-rows">{data.applications.slice(0, 5).map((item) => <Link key={item.id} href={`/student/placement?drive=${item.drive_id}`}><div><strong>{item.company}</strong><span>{item.title}</span></div><small className="st-tag">{statusText(item.status)}</small></Link>)}</div> : <p className="st-home-quiet">Your applications will appear here when you register for a placement drive.</p>}
          </section>
        </div>

        <aside className="st-home-aside" aria-label="Campus updates">
          <NotificationsPanel initial={notices} className="st-home-notices" empty="You are all caught up. Drive invitations, selections and campus notices will appear here." />
        </aside>
      </div>

      <div className="st-home-more">
        <details className="st-home-fold">
          <summary>
            <span><strong>Your preparation</strong><small>{data.score === null ? data.band : `Readiness ${data.score}, ${data.band}`}. Skills and the last 14 days of activity.</small></span>
            <ChevronDown className="st-home-fold-mark" size={16} aria-hidden="true" />
          </summary>
          <div className="st-home-fold-body">
            <div className="st-home-readiness">
              <ReadinessRing data={data} />
              <div>{data.sessions ? Object.entries(data.skills).filter(([key]) => key !== "overall").map(([key, value]) => <Progress key={key} label={key === "accuracy" ? "Technical & business" : key[0].toUpperCase() + key.slice(1)} value={value} />) : <><h3>Your baseline starts here.</h3><p>Complete an interview to see your strengths and what to work on next.</p><Link className="st-home-text-link" href="/student/interview?view=create">Create your first interview<ArrowRight size={14} /></Link></>}</div>
            </div>
            {data.activity && <ActivityStrip activity={data.activity} />}
            <p className="st-home-fineprint">{data.basis}</p>
            <Link className="st-home-text-link" href="/student/readiness">View readiness details<ArrowUpRight size={14} /></Link>
          </div>
        </details>
        {skills !== undefined && <details className="st-home-fold">
          <summary>
            <span><strong>Your placement profile</strong><small>Academic standing, ranks, technical platforms and featured projects.</small></span>
            <ChevronDown className="st-home-fold-mark" size={16} aria-hidden="true" />
          </summary>
          <div className="st-home-fold-body"><SkillsDashboard profile={skills} error={skillsError} /></div>
        </details>}
        {careerIntelligence && <Link className="st-home-fold st-home-fold-link" href="/student/career-intelligence">
          <span><strong>Career intelligence</strong><small>Your competency evidence and role requirements, separately from academic grades.</small></span>
          <ArrowUpRight className="st-home-fold-mark" size={16} aria-hidden="true" />
        </Link>}
      </div>
    </div>
  );
}

/**
 * Home for the placement-only student portal: drives and deadlines, the
 * application pipeline, notifications and the placement profile. Interview,
 * test and readiness content is switched off in this scope.
 */
const STATUS_TONE: Record<string, string> = { selected: "good", placed: "good", rejected: "bad", "in-progress": "warn" };
function PlacementHome({ data, skills, skillsError, notices }: { data: DashboardData; skills?: SkillsProfile | null; skillsError?: string; notices: NotificationList | null }) {
  const words = (data.profile.fullName || data.official.full_name).trim().split(/\s+/);
  const first = words.find((word) => word.replace(/\./g, "").length > 1) || words[0] || "there";
  const name = first === first.toUpperCase() ? first[0] + first.slice(1).toLowerCase() : first;
  const now = new Date();
  const hour = Number(now.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const standing = academicStanding(data.official.cgpa);
  const pipeline: [string, number][] = data.pipeline ? [
    ["Registered", data.pipeline.registered], ["In progress", data.pipeline.inProgress],
    ["Selected", data.pipeline.selected], ["Placed", data.pipeline.placed], ["Rejected", data.pipeline.rejected],
  ] : ["registered", "in-progress", "selected", "placed", "rejected"].map((status) => [statusText(status), data.applications.filter((item) => item.status === status).length]);
  const applications = data.pipeline?.total ?? data.applications.length;
  const offers = data.pipeline ? data.pipeline.selected + data.pipeline.placed : data.applications.filter((item) => item.status === "selected" || item.status === "placed").length;
  const openDeadlines = data.deadlines.filter((drive) => deadlineLabel(drive.registration_deadline).open);
  const closingSoon = openDeadlines.filter((drive) => deadlineLabel(drive.registration_deadline).tone !== "neutral").length;
  const unlinked = skills ? PLACEMENT_PLATFORMS.filter((platform) => !skills.accounts.some((a) => a.platform === platform && a.state === "linked")) : [];
  const { official } = data;
  const identity = [
    official.enrollment_no,
    official.department_short_name || official.department_name,
    official.current_semester && `Semester ${official.current_semester}`,
    official.source_batch && `Batch ${official.source_batch}`,
  ].filter((item): item is string => !!item);
  const kpis = [
    { label: "Official CGPA", value: standing.value, note: standing.band, Icon: GraduationCap, tone: "academic", href: null },
    { label: "Applications", value: applications, note: "Drives you registered for", Icon: ClipboardList, tone: "applications", href: "/student/placement?view=applied#drives" },
    { label: "Offers", value: offers, note: "Selected or placed", Icon: Trophy, tone: "offers", href: "/student/placement?view=selected#drives" },
    { label: "Open deadlines", value: openDeadlines.length, note: closingSoon ? `${closingSoon} closing within a week` : "Drives open for registration", Icon: CalendarClock, tone: "deadlines", href: "/student/placement?view=open#drives" },
  ];
  const stageTotal = pipeline.reduce((sum, [, count]) => sum + count, 0);
  return (
    <div className="st-home st-dash">
      <header className="st-dash-head st-home-welcome">
        <div>
          <p className="st-dash-date">{now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long" })}, {formatDate(now)}</p>
          <h1>{greeting}, {name}.</h1>
          {identity.length > 0 && <p className="st-dash-identity">{identity.map((item) => <span key={item}>{item}</span>)}</p>}
        </div>
      </header>

      <OfferLetterReminder due={data.lettersDue ?? []} />

      <dl className="st-dash-kpis" aria-label="Your placement at a glance">
        {kpis.map(({ label, value, note, Icon, tone, href }) => (
          <div key={label} className={href ? "st-dash-card st-kpi-link" : "st-dash-card"} data-tone={tone}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            <dd className="st-dash-kpi-note">{note}</dd>
            <span className="st-dash-kpi-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.8} /></span>
            {href && <Link className="st-kpi-hit" href={href}><span className="st-visually-hidden">Show {label.toLowerCase()}</span></Link>}
          </div>
        ))}
      </dl>

      <div className="st-dash-grid">
        <div className="st-dash-main">
          <section className="st-dash-card st-dash-panel" aria-labelledby="home-deadlines-title">
            <header><h2 id="home-deadlines-title">Drive deadlines</h2><Link href="/student/placement">All drives<ArrowUpRight size={14} /></Link></header>
            {data.deadlines.length ? (
              <table className="st-dash-table">
                <thead><tr><th scope="col">Company</th><th scope="col">Role</th><th scope="col">Registration</th></tr></thead>
                <tbody>{data.deadlines.slice(0, 6).map((drive) => {
                  const status = deadlineLabel(drive.registration_deadline);
                  return <tr key={drive.id}>
                    <td><Link href={`/student/placement?drive=${drive.id}`}>{drive.company}</Link></td>
                    <td>{drive.title}</td>
                    <td><span className={`st-chip st-chip-${status.tone}`}>{status.text}</span></td>
                  </tr>;
                })}</tbody>
              </table>
            ) : <DashEmpty Icon={CalendarClock} title="No open deadlines" text="New drives appear here as soon as they open." />}
          </section>

          <section className="st-dash-card st-dash-panel" aria-labelledby="home-applications-title">
            <header><h2 id="home-applications-title">Placement journey</h2><Link href="/student/placement">Your applications<ArrowUpRight size={14} /></Link></header>
            <div className="st-dash-stagebar" aria-hidden="true">
              {stageTotal ? pipeline.map(([label, count]) => count > 0 && <span key={label} data-stage={label} style={{ flexGrow: count }} />) : <span data-stage="empty" />}
            </div>
            <dl className="st-dash-stages">{pipeline.map(([label, count]) => <div key={label} className="st-kpi-link" data-stage={label} data-active={count > 0 || undefined}><dt>{label}</dt><dd>{count}</dd><Link className="st-kpi-hit" href={stageList(label)}><span className="st-visually-hidden">Show {label.toLowerCase()} applications</span></Link></div>)}</dl>
            {data.applications.length ? (
              <table className="st-dash-table">
                <thead><tr><th scope="col">Company</th><th scope="col">Role</th><th scope="col">Status</th></tr></thead>
                <tbody>{data.applications.slice(0, 6).map((item) => <tr key={item.id}>
                  <td><Link href={`/student/placement?drive=${item.drive_id}`}>{item.company}</Link></td>
                  <td>{item.title}</td>
                  <td><span className={`st-chip st-chip-${STATUS_TONE[item.status] ?? "neutral"}`}>{statusText(item.status)}</span></td>
                </tr>)}</tbody>
              </table>
            ) : <DashEmpty Icon={BriefcaseBusiness} title="No applications yet" text="Your applications will appear here when you register for a placement drive." />}
          </section>
        </div>

        <aside className="st-dash-side" aria-label="Profile and campus updates">
          <section className="st-dash-card st-dash-panel" aria-labelledby="home-profile-title">
            <header><h2 id="home-profile-title">Profile snapshot</h2><Link href="/student/settings">Open<ArrowUpRight size={14} /></Link></header>
            <dl className="st-dash-facts">
              <div><dt>USN</dt><dd>{official.enrollment_no}</dd></div>
              {official.course_name && <div><dt>Programme</dt><dd>{official.course_name}</dd></div>}
              {official.department_name && <div><dt>Department</dt><dd>{official.department_name}</dd></div>}
              {official.current_semester && <div><dt>Semester</dt><dd>{official.current_semester}</dd></div>}
            </dl>
            {skills && <ul className="st-dash-platforms" aria-label="Coding profiles">
              {PLACEMENT_PLATFORMS.map((platform) => <li key={platform}>
                <span>{PLATFORM_LABELS[platform]}</span>
                {unlinked.includes(platform) ? <Link className="st-chip st-chip-neutral" href="/student/connections#platforms">Link profile</Link> : <span className="st-chip st-chip-good">Linked</span>}
              </li>)}
            </ul>}
          </section>
          <NotificationsPanel initial={notices} className="st-home-notices st-dash-notices" empty="You are all caught up. Drive invitations, selections and campus notices will appear here." />
        </aside>
      </div>

      {skills !== undefined && <div className="st-home-more">
        <details className="st-home-fold">
          <summary>
            <span><strong>Your placement profile</strong><small>Academic standing, ranks, GitHub, LeetCode and featured projects.</small></span>
            <ChevronDown className="st-home-fold-mark" size={16} aria-hidden="true" />
          </summary>
          <div className="st-home-fold-body"><SkillsDashboard profile={skills} error={skillsError} /></div>
        </details>
      </div>}
    </div>
  );
}

function DashEmpty({ Icon, title, text }: { Icon: typeof CalendarClock; title: string; text: string }) {
  return <div className="st-dash-empty">
    <span aria-hidden="true"><Icon size={18} strokeWidth={1.7} /></span>
    <strong>{title}</strong>
    <p>{text}</p>
  </div>;
}
