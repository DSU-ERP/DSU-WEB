import Link from "next/link";
import { DateLabel, Progress } from "./UI";
import { ArrowRight, ArrowUpRight, Mic, Sparkles, MessageSquare, Check, ChevronDown, FileText, BriefcaseBusiness, CodeXml, CircleUserRound } from "lucide-react";
import type { Notice, OfficialStudent } from "../lib/types";
import { PLATFORM_LABELS, type SkillsProfile } from "../lib/skills";
import { PLACEMENT_PLATFORMS, type StudentScope } from "../lib/scope";
import { SkillsDashboard } from "./TechnicalProfile";
import { NotificationsPanel } from "@/shared/notifications/Notifications";
import type { NotificationList } from "@/shared/notifications/types";
import { academicStanding, activitySeries, deadlineLabel, readinessChecklist, statusText, type ActivityDay } from "../lib/progress";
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
  next: { title: string; reason: string; href: string; label: string };
  academicEligibility: boolean | null;
};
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
  const label = (day: string) =>
    new Date(day + "T00:00:00Z").toLocaleDateString("en-IN", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    });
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
          <p className="st-home-date">{now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", month: "long", day: "numeric" })}</p>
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
          { label: "Interviews completed", value: data.sessions, note: data.plans + " saved plans" },
          { label: "Assessments completed", value: data.assessments, note: "Completed attempts" },
          { label: "Day preparation streak", value: data.streak.current, note: `Best streak: ${data.streak.best} ${data.streak.best === 1 ? "day" : "days"}` },
          { label: "Official CGPA", value: standing.value, note: standing.note },
        ].map((item) => <div key={item.label} title={item.note}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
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
            <dl className="st-home-pipeline">{pipeline.map(([label, count]) => <div key={String(label)}><dt>{label}</dt><dd>{count}</dd></div>)}</dl>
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
function PlacementHome({ data, skills, skillsError, notices }: { data: DashboardData; skills?: SkillsProfile | null; skillsError?: string; notices: NotificationList | null }) {
  const words = (data.profile.fullName || data.official.full_name).trim().split(/\s+/);
  const first = words.find((word) => word.replace(/\./g, "").length > 1) || words[0] || "there";
  const name = first === first.toUpperCase() ? first[0] + first.slice(1).toLowerCase() : first;
  const now = new Date();
  const hour = Number(now.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const standing = academicStanding(data.official.cgpa);
  const pipeline = data.pipeline ? [
    ["Registered", data.pipeline.registered], ["In progress", data.pipeline.inProgress],
    ["Selected", data.pipeline.selected], ["Placed", data.pipeline.placed], ["Rejected", data.pipeline.rejected],
  ] : ["registered", "in-progress", "selected", "placed", "rejected"].map((status) => [statusText(status), data.applications.filter((item) => item.status === status).length]);
  const applications = data.pipeline?.total ?? data.applications.length;
  const offers = data.pipeline ? data.pipeline.selected + data.pipeline.placed : data.applications.filter((item) => item.status === "selected" || item.status === "placed").length;
  const unlinked = skills ? PLACEMENT_PLATFORMS.filter((platform) => !skills.accounts.some((a) => a.platform === platform && a.state === "linked")) : [];
  const deadline = data.deadlines[0];
  const next = deadline
    ? { title: `Register for ${deadline.company}`, reason: `${deadline.title}. Registration ${deadlineLabel(deadline.registration_deadline).text.toLowerCase()}.`, href: `/student/placement?drive=${deadline.id}`, label: "View drive" }
    : unlinked.length
      ? { title: `Link your ${unlinked.map((p) => PLATFORM_LABELS[p]).join(" and ")} profile${unlinked.length > 1 ? "s" : ""}`, reason: "Placement officers see your coding profiles alongside your academic record.", href: "/student/connections#platforms", label: "Open skills profile" }
      : { title: "Explore open placement drives", reason: "Check eligibility and register for the drives that fit you.", href: "/student/placement", label: "Browse drives" };
  const tools = [
    { title: "Placement drives", note: "Open drives, eligibility and registration", href: "/student/placement", Icon: BriefcaseBusiness },
    { title: "Skills profile", note: "GitHub, LeetCode and featured projects", href: "/student/connections", Icon: CodeXml },
    { title: "Your profile", note: "Your details, links and documents", href: "/student/settings", Icon: CircleUserRound },
  ];
  return (
    <div className="st-home st-home--compact">
      <header className="st-home-welcome">
        <div>
          <p className="st-home-date">{now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", month: "long", day: "numeric" })}</p>
          <h1>{greeting}, {name}.</h1>
        </div>
        <nav className="st-home-launcher" aria-label="Placement">
          {tools.map(({ title, note, href, Icon }) => (
            <Link key={href} href={href} title={note}>
              <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
              {title}
            </Link>
          ))}
        </nav>
      </header>

      <section className="st-home-next" aria-labelledby="home-next-title">
        <div><p className="st-home-kicker">A good next step</p><h2 id="home-next-title">{next.title}</h2><p>{next.reason}</p></div>
        <Link className="st-home-primary" href={next.href}>{next.label}<ArrowRight size={16} /></Link>
      </section>

      <dl className="st-home-stats" aria-label="Your placement at a glance">
        {[
          { label: "Official CGPA", value: standing.value, note: standing.note },
          { label: "Placement eligibility", value: data.academicEligibility === null ? "Not determined" : data.academicEligibility ? "Eligible" : "Not eligible", note: "Official CGPA rule" },
          { label: "Applications", value: applications, note: "Drives you registered for" },
          { label: "Offers", value: offers, note: "Selected or placed" },
        ].map((item) => <div key={item.label} title={item.note}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
      </dl>

      <div className="st-home-columns">
        <div className="st-home-main">
          <section className="st-home-section" aria-labelledby="home-deadlines-title">
            <header><h2 id="home-deadlines-title">Drive deadlines</h2><Link href="/student/placement">All drives<ArrowUpRight size={14} /></Link></header>
            {data.deadlines.length ? <div className="st-home-deadlines">{data.deadlines.slice(0, 5).map((drive) => <Link key={drive.id} href={`/student/placement?drive=${drive.id}`}><div><strong>{drive.company}</strong><span>{drive.title}</span></div><span className={`st-chip st-chip-${deadlineLabel(drive.registration_deadline).tone}`}>{deadlineLabel(drive.registration_deadline).text}</span></Link>)}</div> : <p className="st-home-quiet">No registration deadlines right now. New drives appear here as soon as they open.</p>}
          </section>

          <section className="st-home-section st-home-applications" aria-labelledby="home-applications-title">
            <header><h2 id="home-applications-title">Placement journey</h2><Link href="/student/placement">Your applications<ArrowUpRight size={14} /></Link></header>
            <dl className="st-home-pipeline">{pipeline.map(([label, count]) => <div key={String(label)}><dt>{label}</dt><dd>{count}</dd></div>)}</dl>
            {data.applications.length ? <div className="st-home-rows">{data.applications.slice(0, 5).map((item) => <Link key={item.id} href={`/student/placement?drive=${item.drive_id}`}><div><strong>{item.company}</strong><span>{item.title}</span></div><small className="st-tag">{statusText(item.status)}</small></Link>)}</div> : <p className="st-home-quiet">Your applications will appear here when you register for a placement drive.</p>}
          </section>
        </div>

        <aside className="st-home-aside" aria-label="Campus updates">
          <NotificationsPanel initial={notices} className="st-home-notices" empty="You are all caught up. Drive invitations, selections and campus notices will appear here." />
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
