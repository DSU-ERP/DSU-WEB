import "server-only";
import {COMPETENCY_TOOLS,runCompetencyTool} from '@/features/competency/friday-tools';
import { placementRead } from "@/features/placement/lib/server";
import type { Report, Row } from "@/features/placement/lib/types";
import { backendApi } from "@/shared/http/backend";
import { documentLink, emailSuggestion, profileLink, type DocumentLink, type EmailSuggestion, type ProfileLink } from "./protocol";

// Every tool is narrow, validated, bounded and read-only. Writes stay in the
// existing proposal/confirmation flow and are never callable by the model.
// prepare_bulk_email only records an inert draft (the frozen recipient list);
// sending needs the officer's own click on the panel.

export type ToolResult = { ok: true; data: unknown } | { ok: false; error: string };

/**
 * Per-request state shared by every tool call in one assistant turn. Student
 * ids returned by a tool are remembered so student_profile only accepts an id
 * the server itself produced in this request, never one the model made up or
 * carried over from an earlier answer. Resolved profiles are collected for
 * the profile_link stream event.
 */
export type ToolContext = { students: Set<string>; profiles: ProfileLink[]; emails: EmailSuggestion[]; bulk: string[]; documents: DocumentLink[] };

export function createToolContext(): ToolContext {
  return { students: new Set(), profiles: [], emails: [], bulk: [], documents: [] };
}

const BATCH = /^20\d{2}$/;
const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const USN = /^[A-Za-z0-9][A-Za-z0-9-]{1,29}$/;
const CATEGORIES = ["advanced", "medium", "needs-improvement"] as const;
const SKILL_STATUSES = ["complete", "incomplete", "not_started"] as const;
const TOOL_TIMEOUT_MS = 12000;
const UNKNOWN_STUDENT = "Use a USN or a student returned by an earlier lookup.";
const DENSE_RULE =
  "Dense ranks by official CGPA within the passing-out batch. Students with the same CGPA share a rank and the next rank is not skipped. Category rank counts only students in the same category in that batch. Department and other filters hide rows but never change a rank.";

/** Officer read from the campus backend. Authorisation is re-checked there. */
async function officerGet<T>(path: string, query: Record<string, string> = {}): Promise<T> {
  const qs = new URLSearchParams(query).toString();
  return (await backendApi<{ data: T }>(path + (qs ? "?" + qs : ""))).data;
}

function remember(ctx: ToolContext, rows: Row[]) {
  for (const r of rows)
    if (typeof r.id === "string" && UUID.test(r.id)) ctx.students.add(r.id.toLowerCase());
}

const arr = (v: unknown): Row[] =>
  Array.isArray(v) ? (v.filter((x) => x && typeof x === "object" && !Array.isArray(x)) as Row[]) : [];
const obj = (v: unknown): Row | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : null;

/**
 * Bounded copy of AI summary content without internal evidence ids. Strings,
 * arrays and nesting are capped so a large summary cannot flood the context.
 */
function boundedContent(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return v.slice(0, 600);
  if (typeof v !== "object" || v === null) return v;
  if (depth > 3) return null;
  if (Array.isArray(v)) return v.slice(0, 10).map((x) => boundedContent(x, depth + 1));
  return Object.fromEntries(
    Object.entries(v)
      .filter(([k]) => k !== "evidence" && k !== "id")
      .slice(0, 20)
      .map(([k, x]) => [k, boundedContent(x, depth + 1)]),
  );
}

// Day by day series are never sent to the model; the derived counts are.
const OMITTED_METRICS = new Set(["activity.calendar"]);
const METRIC_VALUE_CHARS = 600;
/**
 * One metric value, bounded like summary content and capped in total size. A
 * value that is still too large after bounding is dropped rather than cut
 * mid-structure.
 */
function boundedValue(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return v.slice(0, 200);
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "object" || v === null) return typeof v === "boolean" ? v : null;
  if (depth > 2) return null;
  if (Array.isArray(v)) return v.slice(0, 10).map((x) => boundedValue(x, depth + 1));
  return Object.fromEntries(
    Object.entries(v)
      .slice(0, 12)
      .map(([k, x]) => [k.slice(0, 40), boundedValue(x, depth + 1)]),
  );
}
function boundedMetric(v: unknown): unknown {
  const value = boundedValue(v);
  const text = JSON.stringify(value);
  return text !== undefined && text.length > METRIC_VALUE_CHARS ? null : value;
}
function compactMetrics(metrics: unknown, max: number) {
  return arr(metrics)
    .filter((m) => !OMITTED_METRICS.has(String(m.metric)))
    .slice(0, max)
    .map((m) => ({
      label: typeof (m.label ?? m.metric) === "string" ? String(m.label ?? m.metric).slice(0, 100) : null,
      value: boundedMetric(m.value ?? null),
      provenance: m.verification ?? "unavailable",
    }));
}

/**
 * Compact, grounded view of the purpose=ai profile. The backend never
 * includes contact or family data for this purpose and nothing here adds any.
 * Every skill or platform fact carries its provenance value.
 */
function compactProfile(p: Row) {
  const core = obj(p.core) ?? {};
  const ranking = obj(p.ranking) ?? obj(core.ranking) ?? {};
  const skills = obj(p.skills) ?? {};
  const summary = obj(p.summary);
  const readiness = obj(p.readiness);
  return {
    core: {
      usn: core.usn ?? null,
      name: core.name ?? null,
      department: core.department ?? null,
      department_name: core.departmentName ?? null,
      program: core.program ?? null,
      batch: core.batch ?? null,
      semester: core.semester ?? null,
      cgpa: core.cgpa ?? null,
      category: core.category ?? null,
      category_label: core.categoryLabel ?? null,
      eligible: core.eligible ?? null,
      provenance: core.provenance ?? "institution_verified",
    },
    ranking: {
      batch_rank: ranking.batchRank ?? null,
      batch_size: ranking.batchSize ?? null,
      category_rank: ranking.categoryRank ?? null,
      category_size: ranking.categorySize ?? null,
      scope: "passing-out batch",
      rank_type: "dense",
      rule: DENSE_RULE,
    },
    placement: obj(core.placement),
    skill_status: core.skillStatus ?? null,
    skills: {
      onboarding: obj(skills.onboarding),
      visibility: obj(skills.visibility),
      accounts: arr(skills.accounts).slice(0, 10).map((a) => ({
        platform: a.platform,
        state: a.state,
        handle: a.handle ?? null,
        provenance: a.ownership ?? (a.state === "linked" ? "student_submitted" : "unavailable"),
        sync_status: a.syncStatus ?? null,
        metrics: compactMetrics(a.metrics, 12),
        student_submitted_figures:
          obj(a.submitted) && Object.keys(a.submitted as Row).length
            ? boundedContent(a.submitted)
            : null,
      })),
      featured_projects: arr(skills.featured).slice(0, 6).map((f) => {
        const repo = obj(f.repo) ?? {};
        return {
          selection: f.source ?? null,
          name: repo.name ?? null,
          description: typeof repo.description === "string" ? repo.description.slice(0, 300) : null,
          primary_language: repo.primaryLanguage ?? null,
          stars: repo.stars ?? null,
          provenance: "platform_verified",
        };
      }),
      repositories: arr(skills.repositories).slice(0, 8).map((r) => ({
        name: r.name ?? null,
        primary_language: r.primaryLanguage ?? null,
        stars: r.stars ?? null,
        provenance: "platform_verified",
      })),
      activity: compactMetrics(skills.activity, 10),
    },
    // Withheld: the latest summary used information the student has since
    // hidden, so the backend returned none. Say so instead of "no summary".
    summary_withheld: p.summaryWithheld === true,
    summary: summary
      ? {
          label: "ai_generated",
          provenance: "ai_generated",
          reviewed_by_student: Boolean(summary.reviewedAt),
          sections: boundedContent(summary.content ?? {}),
        }
      : null,
    readiness: arr(readiness?.items).slice(0, 10).map((i) => ({
      label: i.label ?? i.key,
      state: i.state ?? null,
      detail: typeof i.detail === "string" ? i.detail.slice(0, 400) : null,
      provenance: i.provenance ?? null,
    })),
    provenance_legend: obj(p.provenance),
  };
}

async function loadProfile(
  ctx: ToolContext,
  id: string,
  known: { usn?: unknown; name?: unknown } = {},
): Promise<ToolResult> {
  const raw = await withTimeout(
    officerGet<Row>(`/placement/students/${encodeURIComponent(id)}/profile`, { purpose: "ai" }),
  );
  const data = compactProfile(obj(raw) ?? {});
  const usn = typeof data.core.usn === "string" ? data.core.usn : String(known.usn ?? "");
  const name = typeof data.core.name === "string" ? data.core.name : String(known.name ?? "");
  const link = profileLink({ id, usn, name });
  ctx.students.add(id);
  if (link && !ctx.profiles.some((p) => p.id === link.id)) ctx.profiles.push(link);
  return {
    ok: true,
    data: {
      status: "found",
      profile: link ? { id: link.id, usn: link.usn, name: link.name, url: link.url } : null,
      ...data,
    },
  };
}

function str(v: unknown, max = 100): string | undefined {
  // Models sometimes send numeric filters (batch 2028, minimum 8.5) as numbers.
  if (typeof v === "number" && Number.isFinite(v)) v = String(v);
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : undefined;
}

function limit(v: unknown, fallback: number, max: number): string {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < 1) return String(fallback);
  return String(Math.min(Math.floor(n), max));
}

/** Keep search results compact; contact information requires a detail lookup. */
function slimStudent(r: Row) {
  return {
    id: r.id,
    usn: r.usn,
    name: r.name,
    department: r.department,
    batch: r.batch,
    gender: r.gender ?? null,
    cgpa: r.cgpa,
    sgpa: r.sgpa,
    backlogs: r.backlogs,
    attendance: r.attendance,
    eligible: r.eligible,
    college_rank: r.college_rank,
    department_rank: r.department_rank,
    profile_url: r.id ? `/placement/students/${r.id}` : undefined,
  };
}

/** Views FRIDAY can query with query_database (schema friday, read-only). */
export const QUERY_DATABASE_DESCRIPTION = `Run one read-only PostgreSQL SELECT over the campus database and get the rows back (at most 200; "truncated" is true if there were more, so use count(*) or aggregates for totals). Use it whenever no other tool answers the question exactly, for any filter, threshold, comparison, count, grouping or list, for example CGPA below 2, students with backlogs, placed or unplaced students, offers by company or package, gender lists, or cross-checks between tables. Never tell the officer a filter is unavailable: write the query instead. If it returns an error, fix the SQL and try again.
Views (refer to them unqualified or as friday.<view>):
- students(id, usn, name, batch, department, department_name, course, semester, division, status, admission_year, admission_academic_year, admission_type, quota, gender, cgpa, sgpa, percentage, attendance, achievements, current_backlogs, total_backlogs, cgpa_category, placement_eligible, email, personal_email, phone, whatsapp, father_name, mother_name, father_mobile, mother_mobile, city, district, state, country, region, mother_tongue, created_at, updated_at)
- offers(id, student_id, drive_id, company_id, company, drive, drive_batch, employment_type, package_lpa, package_category, stipend_monthly, status, active, created_at)
- drives(id, company_id, company, title, description, batch, academic_year, status, published, employment_type, job_category, package_lpa, ctc_fixed_lpa, ctc_variable_lpa, stipend_monthly, internship_months, bond_months, work_mode, location, openings, min_cgpa, max_backlogs, min_attendance, branches, rounds, drive_date, registration_deadline, joining_date, created_at)
- companies(id, name, short_name, industry, website, headquarters, hr_name, hr_email, hr_phone, hiring_roles, job_categories, active, created_at)
- registrations(id, student_id, drive_id, company_id, company, drive, status, current_round, created_at, updated_at)
- round_results(student_id, drive_id, registration_id, round_number, round_name, result, remarks, recorded_at)
- test_results(student_id, assessment_id, assessment_name, tier, score, max_score, time_seconds, qualified_tier2, classification, flagged, auto_submitted, completed_at)
- points(student_id, academic, github, domain, total, updated_at)
- predictions(student_id, readiness, risk, roles, domains, skills, languages, strengths, risks, recommendations, alignment, practical, theoretical, course_fit, generated_at)
- skill_profiles(student_id, skill_status, onboarding_complete, onboarding_completed_at, identity_confirmed, consented, shares_platforms, shares_projects, shares_activity, shares_summary, updated_at): one row per student; skill_status is 'complete', 'incomplete' or 'not_started'.
- platform_accounts(student_id, platform, state, details_shared, handle, profile_url, auth_method, ownership, sync_status, last_synced_at, submitted, activity_shared, projects_shared): platform is github, leetcode, hackerrank, linkedin, huggingface or kaggle; state is 'linked', 'declared_none' (student does not use it) or 'disconnected'. handle, profile_url, sync_status and submitted (student-entered figures such as HackerRank badges) are NULL unless details_shared.
- platform_metrics(student_id, platform, metric, label, section, value, value_number, verification, method, note, collected_at): verified platform figures; value is jsonb, value_number is the numeric value when there is one. Keys include repos.public, repos.original, languages.top, contributions.total_12m, contributions.commits_12m, contributions.lines_added_52w, activity.current_streak, activity.longest_streak, activity.active_days (GitHub); problems.solved, problems.easy, problems.medium, problems.hard, contest.rating, contest.attended, topics.solved (LeetCode); models.count, datasets.count, spaces.count (Hugging Face).
- github_stats(student_id, handle, profile_url, sync_status, last_synced_at, details_shared, activity_shared, public_repos, original_repos, top_languages, languages, contributions_12m, commits_12m, private_contributions_12m, lines_added_52w, current_streak, longest_streak, active_days): one row per student with GitHub linked and shared; top_languages is a text[] by share ('Python' = ANY(top_languages)).
- leetcode_stats(student_id, handle, profile_url, sync_status, last_synced_at, problems_solved, easy_solved, medium_solved, hard_solved, contest_rating, contests_attended)
- github_projects(student_id, name, full_name, description, primary_language, stars, pushed_at, has_readme, recommendation_score, recommendation_reasons, list_position, featured_position, featured_source): the up to 6 recommended repositories (list_position) and up to 3 featured ones the profile page shows.
- officers(officer_id, name, access, active): placement officers; access 'full' is the Chief Placement Officer, 'standard' a placement officer. A standard officer sees only themselves in these officer views.
- outreach(id, officer_id, officer, company_id, company, industry, cohort_year, status, approached_on, responded_on, interested_on, converted_on, rejected_on, rejection_reason, follow_up_on, follow_up_overdue, expected_hiring_on, last_contact_on, drives, recruiter_name, recruiter_role, recruiter_email, recruiter_phone, requirements, notes, created_at, updated_at): the company acquisition log, one company per officer per academic-year cohort (cohort_year 2026 = 2026-27). status is approached, responded, interested, converted or rejected (rejected = not converted, with rejection_reason). A company counts as converted when marked so or when a drive for it was added after the approach; drives counts those drives. Conversion ratio = converted / approached among companies approached in the same period or cohort.
- outreach_activity(outreach_id, officer_id, kind, channel, on_date, due_on, from_status, to_status, note, created_at): history of each outreach row; kind is created, status, contact (channel call/email/meeting/visit/message/other), follow_up (due_on = the follow-up date set), hiring_date, recruiter, requirements, note or reassigned.
- outreach_offers(outreach_id, officer_id, company_id, cohort_year, offer_id, student_id, status, package_lpa, offered_on): offers credited to an officer's converted companies (an owned company's offers always go to its original acquirer); students placed = count(DISTINCT student_id) where status IN ('offered','accepted').
- officer_targets(officer_id, cohort_year, companies, offers, placed): each officer's yearly targets set by the Chief.
- team_reports(week_start, status, data, finished_at): the weekly team reports (Chief only); data is jsonb with department, leaderboard and officers[] (week, trend, converted, lost with reasons, stale, missedFollowUps, upcoming).
- company_owners(company_id, company, owner_id, owner, lead_owner_id, lead_owner, acquired_on, acquired_cohort, acquired_batch): permanent company ownership. lead_owner acquired the company (outreach first converted) and keeps the credit in every season; owner approves drives and changes for it now (differs only after a hand-over). A company not listed has no owner yet.
- publish_requests(id, company_id, company, kind, title, batch, employment_type, requester_id, requester, owner_id, owner, status, created_at, decided_at, decided_by): requests to the owner to publish a drive (kind drive), change a live drive (drive_change) or update company details (company_update); status pending, changes_requested, approved, rejected, withdrawn or superseded. Nothing is published until the owner approves; there is no override or auto-approval.
Meanings: batch is the passing-out year as text ('2026'). department is the branch code (CSE, ECE, ME, AS, CST, RA). gender is 'male', 'female', 'other' or NULL (not recorded); "other gender" in reports means anything that is not male or female, including NULL. cgpa_category is 'advanced', 'medium' or 'needs-improvement'; placement_eligible is the baseline rule. A student is placed when they have an offer with active = true. Placement rate = eligible students placed / students with placement_eligible true x 100, overall and per branch (never placed / all students), the same figure as the officer Home; show the eligible count and eligible placed beside it. employment_type 'internship' offers are paid by stipend_monthly (rupees) and their package_lpa is only a stand-in: never report it as a salary; exclude internships from package statistics and report them separately by stipend; their package_category is 'internship'. Drive status: upcoming, ongoing, completed, cancelled. Registration status: registered, in-progress, selected, rejected, withdrawn, placed. Offer status: offered, accepted, declined, revoked. Skills and platform views show only what the student shares with officers: hidden accounts are absent, a hidden section gives NULL columns or no rows, so say "not shared or not connected" rather than zero. Example: "2026 CSE students with GitHub connected and more than 100 contributions" is SELECT s.usn, s.name, g.contributions_12m FROM github_stats g JOIN students s ON s.id = g.student_id WHERE s.batch = '2026' AND s.department = 'CSE' AND g.contributions_12m > 100 ORDER BY g.contributions_12m DESC, and "top LeetCode solvers" orders leetcode_stats by problems_solved DESC NULLS LAST.
Rules: select only the columns you need; always include usn and name when listing students; join on student_id = students.id; text matching on names should use ILIKE; ORDER BY something meaningful.`;

export const FRIDAY_TOOLS = [
  ...COMPETENCY_TOOLS,
  {
    type: "function" as const,
    function: {
      name: "prepare_bulk_email",
      description:
        "Prepare ONE email to MANY students (a batch, departments, a drive's registrants or a list of USNs), for example \"mail all CSE 2026 students about drive preparation\". This does NOT send anything: the server freezes the matching recipients and shows the officer a Bulk email panel with the count, a sample and a Send button; only the officer's click sends it. Each student gets their own email (sent gradually, at most 700 a day) plus an in-app notice. Use department codes and batch years exactly as stored (check with query_database if unsure). Placeholders {first_name}, {name} and {usn} are filled per student. For one student use prepare_email instead. After calling it, tell the officer how many students will receive it, who was left out and why, and that they must review and press Send.",
      parameters: {
        type: "object",
        properties: {
          subject: { type: "string", description: "One-line subject, at most 180 characters" },
          body: { type: "string", description: "Plain-text message with greeting and sign-off, e.g. 'Dear {first_name},'. No signature block for a person unless the officer gave one." },
          batches: { type: "array", items: { type: "string" }, description: "Passing-out years, e.g. ['2026']" },
          departments: { type: "array", items: { type: "string" }, description: "Department codes, e.g. ['CSE','ECE']" },
          usns: { type: "array", items: { type: "string" }, description: "Exact USNs, up to 2000" },
          drive_id: { type: "string", description: "Drive UUID: only students registered for this drive" },
          registration_statuses: { type: "array", items: { type: "string", enum: ["registered", "in-progress", "selected", "placed", "rejected", "withdrawn"] }, description: "With drive_id: only these registration statuses" },
          gender: { type: "string", enum: ["male", "female", "other"] },
          min_cgpa: { type: "number" },
          max_backlogs: { type: "integer", description: "Maximum current backlogs" },
          placement_eligible: { type: "boolean" },
          placed: { type: "boolean", description: "true: only students with an active offer; false: only students without one" },
        },
        required: ["subject", "body"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "generate_document",
      description:
        "Make a downloadable PDF, PowerPoint (pptx) or Excel (xlsx) file from live placement data: daily or weekly updates, batch placement reports, branch-wise status, Regular/Dream/Super Dream/Mega breakdowns, package statistics, companies visited or zero-select companies, placed or unplaced student lists, company outreach reports. Use it whenever the officer asks for a report, update, deck, slides, PPT, PDF, spreadsheet, sheet or Excel, or to download or export placement data. Pass the officer's question in full; the server works out what data it needs, fetches it live from the database, writes an analysis that answers the question and builds the file. A download card appears under your answer.",
      parameters: {
        type: "object",
        properties: {
          request: {
            type: "string",
            description: "What the file should contain, in the officer's words plus anything from this conversation it depends on: batch year(s), branch, dates or period, which tables or charts, audience. Do not include student data or numbers.",
          },
          format: { type: "string", enum: ["pdf", "pptx", "xlsx"], description: "The format the officer named; if none: pdf for a report to read or share, pptx for a presentation, xlsx for lists to work on" },
          include_contacts: { type: "boolean", description: "Only true when the officer explicitly asked for student phone numbers or emails in the file" },
        },
        required: ["request", "format"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "bulk_email_status",
      description:
        "Progress of recent bulk emails (sent, waiting, failed, stopped). Shows each one's panel under your answer, where the officer can stop one that is still sending.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "prepare_email",
      description:
        "Fill the officer's \"Draft email\" panel for one student with a subject and message. This does NOT send anything: the officer reviews the draft, sees the recorded address and confirms to send. Use it whenever the officer asks to email, message or notify a student. First open that student's record in this same answer with student_profile or student_detail, then pass the returned student id.",
      parameters: {
        type: "object",
        properties: {
          student_id: { type: "string", description: "Student UUID returned by student_profile or student_detail in this request" },
          subject: { type: "string", description: "One-line subject, at most 180 characters" },
          body: { type: "string", description: "Plain-text message, including greeting and sign-off" },
        },
        required: ["student_id", "subject", "body"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "batch_summary",
      description:
        "Aggregate academic and eligibility figures for a passing-out batch: student counts, valid CGPA counts, unclassified records, averages, eligible totals, per-category breakdown, branch breakdown and CGPA distribution. Use for cohort-level questions rather than listing students.",
      parameters: {
        type: "object",
        properties: {
          batch: { type: "string", description: "Passing-out year, e.g. 2028" },
          department: { type: "string", description: "Optional branch filter" },
        },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "find_students",
      description:
        "Search or list students by name/USN and/or recorded gender, returning their recorded academic fields and gender. Use when the officer names a student, asks who matches a text term, or asks which students are male, female or other gender (other means any value that is not male or female, including no gender recorded, matching the batch report's other-gender count). Give at least a search term or a gender. total is the full match count; page through more than 25 with offset.",
      parameters: {
        type: "object",
        properties: {
          search: { type: "string", description: "Name or USN, full or partial (optional when gender is given)" },
          gender: { type: "string", enum: ["male", "female", "other"], description: "Recorded gender group" },
          batch: { type: "string" },
          department: { type: "string" },
          limit: { type: "number", description: "Max rows, 1 to 25" },
          offset: { type: "number", description: "Rows to skip, for the next page" },
        },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "query_database",
      description: QUERY_DATABASE_DESCRIPTION,
      parameters: {
        type: "object",
        properties: {
          sql: { type: "string", description: "One PostgreSQL SELECT (or WITH ... SELECT) over the views listed in the description. No semicolons." },
        },
        required: ["sql"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "rank_students",
      description:
        "Return students ordered by stored CGPA. Two rank definitions exist. With `category` (advanced, medium or needs-improvement) the result is the official category directory: dense ranks by CGPA within the passing-out batch, giving category_rank (within that category in the batch) and batch_rank (within the whole batch); ties share a rank and no number is skipped. Prefer `category` whenever a category is named, for example 'Advanced students from CSE' or 'top medium-category students'. Without `category` the legacy college and department ranks are returned, which skip numbers after ties; use that for plain 'top N by CGPA', minimum-CGPA and 'how many are eligible' questions. A minimum CGPA cannot be combined with a category.",
      parameters: {
        type: "object",
        properties: {
          batch: { type: "string", description: "Passing-out year, e.g. 2028" },
          department: { type: "string" },
          category: {
            type: "string",
            enum: ["advanced", "medium", "needs-improvement"],
            description: "CGPA category; switches to the dense category ranking",
          },
          minimum: { type: "string", description: "Minimum CGPA, e.g. 8.5 (not with category)" },
          eligibility: {
            type: "string",
            enum: ["eligible", "ineligible", "unclassified"],
            description: "unclassified is not available with category",
          },
          limit: { type: "number", description: "Max rows, 1 to 25" },
        },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "student_detail",
      description:
        "Full student record as available to the officer on the student records page: all academic and admission fields, contact and family fields (email, student/parent phone numbers, WhatsApp, gender, language and location), timestamps, eligibility, drive registrations, offers and recorded points. Use for full record details, contact or family details, or any field missing from search/ranking summaries. For skills, platforms, projects, readiness, dense ranks or a student's profile summary, prefer student_profile instead. Requires the student UUID returned by find_students or rank_students.",
      parameters: {
        type: "object",
        properties: { id: { type: "string", description: "Student UUID" } },
        required: ["id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "student_profile",
      description:
        "A student's intelligence profile: official academic core (CGPA, category, eligibility), dense batch and category ranks with their scope, placement status, skills onboarding status, linked platform accounts with metrics and provenance, featured projects, an AI generated summary when one is shared, and descriptive readiness notes. Contains no contact or family data. Use for skills, platform, project, readiness or profile questions about one student. Pass a USN, or a student_id that an earlier tool returned in this same request. If the USN matches several students the result lists candidates and you must ask which one.",
      parameters: {
        type: "object",
        properties: {
          usn: { type: "string", description: "Student USN, e.g. 1DS23CS001" },
          student_id: {
            type: "string",
            description: "Student UUID returned by an earlier tool in this request",
          },
        },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "skill_profiles",
      description:
        "List students by skills-profile status (complete, incomplete or not_started onboarding) with their category, CGPA, completion date and linked platforms. Use for 'who has completed their skills profile' or 'which students have not started' questions. Linked platforms only show what a student connected; an absent platform says nothing about skill.",
      parameters: {
        type: "object",
        properties: {
          batch: { type: "string", description: "Passing-out year, e.g. 2028" },
          department: { type: "string" },
          status: {
            type: "string",
            enum: ["complete", "incomplete", "not_started"],
            description: "Defaults to complete",
          },
          limit: { type: "number", description: "Max rows, 1 to 25" },
        },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "list_drives",
      description:
        "Recruitment drives with company, role, status, package category and dates. Use for questions about open, upcoming or completed drives.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["upcoming", "ongoing", "completed", "cancelled"],
          },
          search: { type: "string", description: "Company or role text" },
          limit: { type: "number" },
        },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "drive_detail",
      description:
        "Full details of one recruitment drive: company, role, package and CTC breakup, stipend, bond, work mode, dates, rounds, who receives it (audience), application counts and whether applicants are shared with the company. Pass a drive id returned by list_drives or pending_reviews.",
      parameters: {
        type: "object",
        properties: { id: { type: "string", description: "Drive id from list_drives" } },
        required: ["id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "company_detail",
      description:
        "A recruiting company's record: industry, headquarters, website, about, HR contact, roles they hire for, their drives, and whether they have company portal access.",
      parameters: {
        type: "object",
        properties: { name: { type: "string", description: "Company name or part of it" } },
        required: ["name"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "pending_reviews",
      description:
        "Drive requests that companies submitted through the company portal and that wait for the placement officer's review, plus counts by review status.",
      parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "my_notifications",
      description: "The officer's unread notifications: new drive requests, round results companies recorded and other updates.",
      parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "placement_overview",
      description:
        "University-wide placement statistics: placed and unplaced counts, placement percentage, offer counts, average, highest and median package (salaries only; internships are reported separately under internships, with monthly stipends in rupees), drive and company totals, and per-department comparison. placement_percentage is the official placement rate: eligible students placed / placement-eligible students (valid CGPA of 6.75 or above), overall and per department, the same figure as the officer Home. Quote it with its base, in the form \"R% (P of E eligible students placed)\" using the returned values, and give each branch as eligible_placed of eligible. overall_percentage (placed / all students) is secondary; show it only labelled as such.",
      parameters: {
        type: "object",
        properties: { batch: { type: "string" } },
        required: [],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "eligibility_rules",
      description:
        "The institution's configured CGPA category boundaries and baseline placement eligibility rule. Call this before explaining why a student falls into a category so the thresholds quoted are the configured ones.",
      parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
    },
  },
] as const;

export type FridayToolName = (typeof FRIDAY_TOOLS)[number]["function"]["name"];

export const FRIDAY_TOOL_NAMES: readonly string[] = FRIDAY_TOOLS.map(
  (t) => t.function.name,
);

/** Human-readable label for the tool_status stream event. */
export function toolLabel(name: string): string {
  switch (name) {
    case "batch_summary":
      return "Retrieving batch figures";
    case "find_students":
      return "Searching student records";
    case "rank_students":
      return "Ranking students by CGPA";
    case "query_database":
      return "Querying campus records";
    case "generate_document":
      return "Building the document";
    case "student_detail":
      return "Opening student record";
    case "student_profile":
      return "Opening student profile";
    case "prepare_email":
      return "Preparing email draft";
    case "prepare_bulk_email":
      return "Preparing bulk email";
    case "bulk_email_status":
      return "Checking bulk emails";
    case "skill_profiles":
      return "Checking skills profiles";
    case "list_drives":
      return "Retrieving recruitment drives";
    case "drive_detail":
      return "Opening drive details";
    case "company_detail":
      return "Opening company record";
    case "pending_reviews":
      return "Checking drive requests";
    case "my_notifications":
      return "Checking notifications";
    case "placement_overview":
      return "Retrieving placement statistics";
    case "eligibility_rules":
      return "Checking eligibility rules";
    default:
      return "Retrieving campus information";
  }
}

/** Validated arguments for prepare_bulk_email, or the error to give the model. */
export function bulkEmailDraft(args: Record<string, unknown>) {
  const subject = typeof args.subject === "string" ? args.subject.replace(/\s+/g, " ").trim() : "";
  const body = typeof args.body === "string" ? args.body.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : "";
  if (!subject || subject.length > 180 || !body || body.length > 10000)
    return "Use a one-line subject of up to 180 characters and a message of up to 10,000 characters.";
  const list = (v: unknown, max: number, ok: (x: string) => boolean, upper = false) => {
    if (v === undefined || v === null) return undefined;
    if (!Array.isArray(v) || !v.length || v.length > max) return null;
    const out = v.map((x) => (typeof x === "string" ? (upper ? x.trim().toUpperCase() : x.trim()) : ""));
    return out.every(ok) ? [...new Set(out)] : null;
  };
  const filters: Record<string, unknown> = {};
  const lists: [string, unknown][] = [
    ["batches", list(args.batches, 10, (x) => BATCH.test(x))],
    ["departments", list(args.departments, 40, (x) => /^[A-Z0-9&. -]{1,40}$/.test(x), true)],
    ["usns", list(args.usns, 2000, (x) => USN.test(x), true)],
    ["registration_statuses", list(args.registration_statuses, 6, (x) => ["registered", "in-progress", "selected", "placed", "rejected", "withdrawn"].includes(x))],
  ];
  for (const [key, value] of lists) {
    if (value === null) return `Check ${key.replace("_", " ")}: use a non-empty list of valid values.`;
    if (value) filters[key] = value;
  }
  if (args.drive_id !== undefined) {
    if (typeof args.drive_id !== "string" || !UUID.test(args.drive_id)) return "drive_id must be a drive UUID from list_drives or query_database.";
    filters.drive_id = args.drive_id.toLowerCase();
  }
  if (filters.registration_statuses && !filters.drive_id) return "registration_statuses need a drive_id.";
  if (args.gender !== undefined) {
    if (!["male", "female", "other"].includes(String(args.gender))) return "Gender must be male, female or other.";
    filters.gender = args.gender;
  }
  if (args.min_cgpa !== undefined) {
    if (typeof args.min_cgpa !== "number" || args.min_cgpa < 0 || args.min_cgpa > 10) return "min_cgpa must be a number from 0 to 10.";
    filters.min_cgpa = args.min_cgpa;
  }
  if (args.max_backlogs !== undefined) {
    if (!Number.isInteger(args.max_backlogs) || (args.max_backlogs as number) < 0 || (args.max_backlogs as number) > 50) return "max_backlogs must be a whole number from 0 to 50.";
    filters.max_backlogs = args.max_backlogs;
  }
  for (const key of ["placement_eligible", "placed"] as const)
    if (args[key] !== undefined) {
      if (typeof args[key] !== "boolean") return `${key} must be true or false.`;
      filters[key] = args[key];
    }
  if (!filters.batches && !filters.departments && !filters.usns && !filters.drive_id)
    return "Say who receives it: batches, departments, a drive_id or usns.";
  return { subject, body, filters };
}

async function withTimeout<T>(work: Promise<T>, ms = TOOL_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("This lookup took too long.")),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Executes one validated tool call. The caller has already confirmed the
 * officer session, and placementRead re-checks authorisation in the database
 * function, so a model-supplied role or id can never widen access.
 */
export async function runTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext = createToolContext(),
): Promise<ToolResult> {
  try {
    if(name.startsWith('competency_'))return {ok:true,data:await withTimeout(runCompetencyTool(name,args,ctx.students))};
    switch (name) {
      case "prepare_email": {
        // Only a student whose record was opened in this same answer, so the
        // panel always belongs to a profile button the officer can see.
        const id = typeof args.student_id === "string" ? args.student_id.toLowerCase() : "";
        if (!ctx.profiles.some((p) => p.id === id))
          return { ok: false, error: "Open the student's record with student_profile or student_detail in this answer first, then pass its id." };
        const draft = emailSuggestion({ student_id: id, subject: args.subject, body: args.body });
        if (!draft)
          return { ok: false, error: "Use a one-line subject of up to 180 characters and a message of up to 10,000 characters." };
        ctx.emails.push(draft); // the browser keeps the latest draft per student
        return {
          ok: true,
          data: {
            status: "prepared",
            note: "The Draft email panel under your answer is now filled with this subject and message. Nothing has been sent: the officer reviews it and confirms to send.",
          },
        };
      }
      case "eligibility_rules": {
        // Thresholds are configured in the database (erp.cgpa_rules and
        // erp.placement_policy) and surfaced through every report's options.
        // They are never duplicated in application code.
        const data = await withTimeout(placementRead<Report>("batch", {}));
        return {
          ok: true,
          data: {
            categories: data.options?.categories ?? [],
            baseline: data.options?.policy ?? null,
            note: "Categories and baseline eligibility come from the institution's configured grading scale and are applied to the exact stored CGPA, not a rounded display value.",
          },
        };
      }

      case "batch_summary": {
        const batch = str(args.batch, 4);
        if (batch && !BATCH.test(batch))
          return { ok: false, error: "Batch must be a four-digit year such as 2028." };
        const data = await withTimeout(
          placementRead<Report>("batch", {
            ...(batch ? { batch } : {}),
            ...(str(args.department) ? { department: str(args.department)! } : {}),
          }),
        );
        return {
          ok: true,
          data: {
            summary: data.summary,
            categories: data.categories,
            distribution: data.distribution,
            branches: (data.rows ?? []).slice(0, 30),
            policy: data.options?.policy,
          },
        };
      }

      case "find_students": {
        const search = str(args.search);
        const gender = str(args.gender, 10);
        if (gender && !["male", "female", "other"].includes(gender))
          return { ok: false, error: "Gender must be male, female or other." };
        if (!search && !gender) return { ok: false, error: "Provide a name or USN, or a gender to list." };
        const size = limit(args.limit, 10, 25);
        const skip = typeof args.offset === "number" && Number.isFinite(args.offset) ? Math.max(0, Math.min(10000, Math.floor(args.offset))) : 0;
        const data = await withTimeout(
          placementRead<Report>("students", {
            ...(search ? { search } : {}),
            ...(gender ? { gender, sort: "usn", direction: "asc" } : {}),
            limit: size,
            ...(skip ? { page: String(Math.floor(skip / Number(size)) + 1) } : {}),
            ...(str(args.batch, 4) ? { batch: str(args.batch, 4)! } : {}),
            ...(str(args.department) ? { department: str(args.department)! } : {}),
          }),
        );
        remember(ctx, data.rows ?? []);
        return {
          ok: true,
          data: {
            total: data.pagination?.total ?? null,
            students: (data.rows ?? []).map(slimStudent),
          },
        };
      }

      case "generate_document": {
        const format = typeof args.format === "string" ? args.format : "";
        if (format !== "pdf" && format !== "pptx" && format !== "xlsx") return { ok: false, error: "Format must be pdf, pptx or xlsx." };
        const request = str(args.request, 2000);
        if (!request) return { ok: false, error: "Describe what the file should contain in request." };
        // The backend plans the data, fetches it live, writes the analysis and builds the file.
        const data = await withTimeout(
          backendApi<{ data: {
            id: string; title: string; format: string; filename: string; size: number; includesContacts: boolean;
            sections: { title: string; rows: number }[];
            analysis?: { headline: string | null; summary: string[]; findings: string[] } | null;
          } }>(
            "/placement/documents",
            {
              method: "POST",
              timeoutMs: 150000,
              body: JSON.stringify({ request, format, includeContacts: args.include_contacts === true }),
            },
          ),
          155000,
        ).then((r) => r.data);
        const link = documentLink({ id: data.id, title: data.title, format: data.format, filename: data.filename, size: data.size, contacts: data.includesContacts });
        if (link && !ctx.documents.some((d) => d.id === link.id)) ctx.documents.push(link);
        return {
          ok: true,
          data: {
            status: "ready",
            title: data.title,
            filename: data.filename,
            summary: [data.analysis?.headline, data.analysis?.summary?.[0]].filter(Boolean).join(" ") || null,
            includes_contacts: data.includesContacts,
            note: "A download card for this file is shown under your answer. Reply with ONE short paragraph (at most three sentences) built from summary, keeping its numbers exactly. Do not list sections, tables, findings, row counts or links; the details are in the file.",
          },
        };
      }
      case "query_database": {
        const sql = typeof args.sql === "string" ? args.sql.trim() : "";
        if (!sql) return { ok: false, error: "Provide one SELECT query in sql." };
        if (sql.length > 6000) return { ok: false, error: "Keep the query under 6,000 characters." };
        const data = await withTimeout(
          backendApi<{ data: { columns: string[]; rows: Row[]; rowCount: number; truncated: boolean } }>("/placement/friday/query", {
            method: "POST",
            body: JSON.stringify({ sql }),
          }),
        ).then((r) => r.data);
        // Student rows can be opened with student_detail/student_profile next.
        remember(ctx, arr(data.rows).filter((r) => typeof r.usn === "string"));
        return { ok: true, data: { columns: data.columns, rows: arr(data.rows), rowCount: data.rowCount, truncated: data.truncated } };
      }

      case "rank_students": {
        const minimum = str(args.minimum, 5);
        if (minimum && !/^(10(\.0+)?|\d(\.\d+)?)$/.test(minimum))
          return { ok: false, error: "Minimum CGPA must be between 0 and 10." };
        const eligibility = str(args.eligibility, 20);
        if (
          eligibility &&
          !["eligible", "ineligible", "unclassified"].includes(eligibility)
        )
          return { ok: false, error: "Eligibility must be eligible, ineligible or unclassified." };
        const category = str(args.category, 30);
        if (category !== undefined) {
          if (!(CATEGORIES as readonly string[]).includes(category))
            return { ok: false, error: "Category must be advanced, medium or needs-improvement." };
          const batch = str(args.batch, 4);
          if (batch && !BATCH.test(batch))
            return { ok: false, error: "Batch must be a four-digit year such as 2028." };
          if (minimum)
            return { ok: false, error: "A minimum CGPA cannot be combined with a category. Use one or the other." };
          if (eligibility === "unclassified")
            return { ok: false, error: "Category rankings only include classified students, so use eligible or ineligible." };
          const data = await withTimeout(
            officerGet<Report>(`/placement/categories/${category}/students`, {
              limit: limit(args.limit, 20, 25),
              sort: "rank",
              ...(batch ? { batch } : {}),
              ...(str(args.department) ? { department: str(args.department)! } : {}),
              ...(eligibility ? { eligibility } : {}),
            }),
          );
          const rows = arr(data?.rows).slice(0, 25);
          remember(ctx, rows);
          return {
            ok: true,
            data: {
              total: data?.pagination?.total ?? null,
              scope: obj(data?.scope),
              rank_type: "dense",
              rank_rule: DENSE_RULE,
              students: rows.map((r) => ({
                id: r.id,
                usn: r.usn,
                name: r.name,
                department: r.department,
                batch: r.batch,
                semester: r.semester ?? null,
                cgpa: r.cgpa,
                category: r.category,
                eligible: r.eligible ?? null,
                category_rank: r.categoryRank ?? null,
                batch_rank: r.batchRank ?? null,
                skill_status: r.skillStatus ?? null,
              })),
            },
          };
        }
        const data = await withTimeout(
          placementRead<Report>("ranking", {
            limit: limit(args.limit, 20, 25),
            ...(str(args.batch, 4) ? { batch: str(args.batch, 4)! } : {}),
            ...(str(args.department) ? { department: str(args.department)! } : {}),
            ...(minimum ? { minimum } : {}),
            ...(eligibility ? { eligibility } : {}),
          }),
        );
        remember(ctx, data.rows ?? []);
        return {
          ok: true,
          data: {
            total: data.pagination?.total ?? null,
            rank_type: "legacy college and department ranks (ties skip the following numbers)",
            students: (data.rows ?? []).map(slimStudent),
            policy: data.options?.policy,
          },
        };
      }

      case "student_detail": {
        const id = str(args.id, 36);
        if (!id || !UUID.test(id))
          return { ok: false, error: "A student UUID from a previous search is required." };
        const s = await withTimeout(placementRead<Row>("student", { id }));
        // Opening a full record adds the same profile + "Draft email" actions
        // under the answer as student_profile does (built from the validated id).
        const link = profileLink({ id, usn: s.usn, name: s.name });
        ctx.students.add(id);
        if (link && !ctx.profiles.some((p) => p.id === link.id)) ctx.profiles.push(link);
        // Same source as StudentProfile's contact section. Keep the student's
        // number as text and never substitute a parent's or WhatsApp number.
        const contact = s.contact && typeof s.contact === "object" && !Array.isArray(s.contact)
          ? s.contact as Row
          : null;
        const mobile = typeof contact?.phoneStudent1 === "string" && contact.phoneStudent1.trim()
          ? contact.phoneStudent1
          : null;
        const offers = Array.isArray(s.offers) ? (s.offers as Row[]) : [];
        const registrations = Array.isArray(s.registrations)
          ? (s.registrations as Row[])
          : [];
        return {
          ok: true,
          data: {
            ...slimStudent(s),
            // Forward the same authorized sections used by StudentProfile,
            // rather than silently dropping admission and family fields.
            profile: s.profile ?? null,
            academic: s.academic ?? null,
            contact: { ...contact, mobile },
            baseline_eligibility: s.eligible == null
              ? "Unclassified"
              : s.eligible ? "Eligible" : "Not Eligible",
            offers: offers.slice(0, 20),
            registrations: registrations.slice(0, 20).map((r) => ({
              drive: r.drive,
              company: r.company,
              status: r.status,
              current_round: r.current_round,
            })),
            points: s.points ?? null,
          },
        };
      }

      case "student_profile": {
        const usnArg = str(args.usn, 40);
        const idArg = str(args.student_id, 40);
        if (usnArg !== undefined) {
          if (!USN.test(usnArg))
            return { ok: false, error: "A USN contains only letters, digits and hyphens." };
          const found = await withTimeout(
            officerGet<{ exact?: unknown; matches?: unknown }>("/placement/students/lookup", { usn: usnArg }),
          );
          const matches = arr(obj(found)?.matches).slice(0, 10);
          if (!matches.length)
            return {
              ok: true,
              data: { status: "not_found", message: `No student with USN ${usnArg} was found.` },
            };
          const exact = matches.filter((m) => m.exact === true);
          const chosen = exact.length === 1 ? exact[0] : matches.length === 1 ? matches[0] : null;
          if (!chosen)
            return {
              ok: true,
              data: {
                status: "ambiguous",
                message: `${matches.length} students match ${usnArg}. Ask the officer which one they mean.`,
                candidates: matches.map((m) => ({
                  usn: m.usn ?? null,
                  name: m.name ?? null,
                  department: m.department ?? null,
                  batch: m.batch ?? null,
                })),
              },
            };
          if (typeof chosen.id !== "string" || !UUID.test(chosen.id))
            return { ok: false, error: "That student record could not be opened." };
          return await loadProfile(ctx, chosen.id.toLowerCase(), chosen);
        }
        if (idArg !== undefined) {
          const key = idArg.toLowerCase();
          if (!UUID.test(idArg) || !ctx.students.has(key))
            return { ok: false, error: UNKNOWN_STUDENT };
          return await loadProfile(ctx, key);
        }
        return { ok: false, error: UNKNOWN_STUDENT };
      }

      case "skill_profiles": {
        const batch = str(args.batch, 4);
        if (batch && !BATCH.test(batch))
          return { ok: false, error: "Batch must be a four-digit year such as 2028." };
        const status = str(args.status, 20) ?? "complete";
        if (!(SKILL_STATUSES as readonly string[]).includes(status))
          return { ok: false, error: "Status must be complete, incomplete or not_started." };
        const data = await withTimeout(
          officerGet<Report>("/placement/skills/students", {
            status,
            limit: limit(args.limit, 15, 25),
            ...(batch ? { batch } : {}),
            ...(str(args.department) ? { department: str(args.department)! } : {}),
          }),
        );
        const rows = arr(data?.rows).slice(0, 25);
        remember(ctx, rows);
        return {
          ok: true,
          data: {
            status,
            total: data?.pagination?.total ?? null,
            note: "Linked platforms are accounts the student connected. A platform that is not listed says nothing about the student's skill.",
            students: rows.map((r) => ({
              id: r.id,
              usn: r.usn,
              name: r.name,
              department: r.department,
              batch: r.batch,
              cgpa: r.cgpa ?? null,
              category: r.category ?? null,
              skill_status: r.skillStatus ?? null,
              completed_at: r.completedAt ?? null,
              linked_platforms: Array.isArray(r.linkedPlatforms)
                ? r.linkedPlatforms.filter((x): x is string => typeof x === "string").slice(0, 10)
                : [],
            })),
          },
        };
      }

      case "list_drives": {
        const status = str(args.status, 20);
        if (status && !["upcoming", "ongoing", "completed", "cancelled"].includes(status))
          return { ok: false, error: "Status must be upcoming, ongoing, completed or cancelled." };
        const data = await withTimeout(
          placementRead<Report>("drives", {
            limit: limit(args.limit, 15, 25),
            ...(status ? { status } : {}),
            ...(str(args.search) ? { search: str(args.search)! } : {}),
          }),
        );
        return {
          ok: true,
          data: {
            total: data.pagination?.total ?? null,
            drives: (data.rows ?? []).slice(0, 25).map((d) => ({
              id: d.id,
              company: d.company,
              title: d.title,
              status: d.status,
              category: d.category,
              package_lpa: d.package_lpa,
              drive_date: d.drive_date,
              drive_url: d.id ? `/placement/drives/${d.id}` : undefined,
            })),
          },
        };
      }

      case "drive_detail": {
        const id = str(args.id, 36);
        if (!id || !UUID.test(id)) return { ok: false, error: "Use a drive id returned by list_drives." };
        const [report, audience] = await withTimeout(
          Promise.all([
            placementRead<Report>("drive", { id, limit: "1" }),
            backendApi<{ data: Row }>(`/placement/drives/${id}/audience`).then((r) => r.data).catch(() => null),
          ]),
        );
        const d = (report.drive ?? {}) as Row;
        const pick = (keys: string[]) => Object.fromEntries(keys.filter((k) => d[k] !== undefined).map((k) => [k, d[k]]));
        return {
          ok: true,
          data: {
            company: report.company,
            drive: pick([
              "title", "status", "published", "origin", "batch", "academic_year", "employment_type", "job_category", "openings",
              "package_lpa", "ctc_fixed_lpa", "ctc_variable_lpa", "stipend_monthly", "internship_months", "bond_months", "bond_details",
              "work_mode", "joining_date", "location", "skills", "required_documents", "rounds", "drive_date", "registration_deadline",
              "min_cgpa", "max_backlogs", "branches", "min_attendance", "description",
            ]),
            counts: report.counts,
            audience: audience
              ? {
                  chosen_by_officer: audience.audienceMode,
                  students: audience.size,
                  rules: audience.rules,
                  applicants_shared_with_company: audience.released,
                  consenting_applicants: audience.consenting,
                  company_has_portal: audience.hasPortal,
                }
              : "unavailable",
            drive_url: `/placement/drives/${id}`,
          },
        };
      }

      case "company_detail": {
        const name = str(args.name, 100);
        if (!name) return { ok: false, error: "Give a company name." };
        const list = await withTimeout(placementRead<Report>("companies", { search: name, limit: "5" }));
        const rows = list.rows ?? [];
        if (!rows.length) return { ok: true, data: { status: "not_found" } };
        if (rows.length > 1 && !rows.some((r) => String(r.name).toLowerCase() === name.toLowerCase()))
          return { ok: true, data: { status: "ambiguous", candidates: rows.map((r) => ({ name: r.name, industry: r.industry })) } };
        const match = rows.find((r) => String(r.name).toLowerCase() === name.toLowerCase()) ?? rows[0];
        const companyId = String(match.id);
        const [company, drives, access] = await withTimeout(
          Promise.all([
            placementRead<Row>("company", { id: companyId }),
            placementRead<Report>("drives", { company: companyId, limit: "25" }),
            backendApi<{ data: { members: Row[] } }>(`/placement/companies/${companyId}/access`).then((r) => r.data).catch(() => null),
          ]),
        );
        return {
          ok: true,
          data: {
            status: "found",
            company: Object.fromEntries(
              ["name", "industry", "headquarters", "website", "about", "hiring_roles", "job_categories", "hr_name", "hr_email", "hr_phone", "active"]
                .map((k) => [k, company[k]]),
            ),
            portal_members: access ? access.members.filter((m) => m.active).length : "unavailable",
            drives: (drives.rows ?? []).map((d) => ({ id: d.id, title: d.title, status: d.status, package_lpa: d.package_lpa, drive_date: d.drive_date })),
          },
        };
      }

      case "pending_reviews": {
        const data = await withTimeout(backendApi<{ data: { counts: Row; rows: Row[] } }>("/placement/company-requests?status=submitted"));
        return {
          ok: true,
          data: {
            counts: data.data.counts,
            waiting: data.data.rows.slice(0, 25).map((r) => ({
              company: r.company,
              title: r.title,
              kind: r.kind === "change" ? "change to a live drive" : "new drive",
              package_lpa: r.packageLpa,
              submitted_at: r.submittedAt,
              review_url: `/placement/drive-requests/${r.id}`,
            })),
          },
        };
      }

      case "prepare_bulk_email": {
        const draft = bulkEmailDraft(args);
        if (typeof draft === "string") return { ok: false, error: draft };
        const campaign = await withTimeout(
          backendApi<{ data: Row }>("/placement/mail-campaigns", { method: "POST", body: JSON.stringify(draft) }),
        ).then((r) => r.data);
        if (typeof campaign.id === "string" && UUID.test(campaign.id)) ctx.bulk.push(campaign.id.toLowerCase());
        return {
          ok: true,
          data: {
            status: "draft prepared, NOT sent",
            recipients: campaign.recipients,
            matched_students: campaign.matched,
            left_out: { no_email: campaign.no_email, shared_address: campaign.duplicates, test_address: campaign.skipped },
            groups: campaign.groups,
            sample: campaign.sample,
            note: "The Bulk email panel under your answer shows this draft. Nothing is sent until the officer presses Send there. Emails then go out gradually (at most 700 a day); students with an account also get an in-app notice at once. The draft expires in 24 hours.",
          },
        };
      }

      case "bulk_email_status": {
        const rows = arr(await withTimeout(officerGet<unknown>("/placement/mail-campaigns", { limit: "5" })));
        for (const c of rows) if (typeof c.id === "string" && UUID.test(c.id) && c.status === "sending") ctx.bulk.push(c.id.toLowerCase());
        return {
          ok: true,
          data: {
            campaigns: rows.map((c) => ({
              subject: c.subject, status: c.status, recipients: c.recipients, sent: c.sent, waiting: c.pending,
              failed: c.failed, cancelled: c.cancelled, confirmed_at: c.confirmed_at, finished_at: c.finished_at,
            })),
            note: rows.length ? "Panels for emails still sending are shown under your answer." : "No bulk emails have been sent yet.",
          },
        };
      }

      case "my_notifications": {
        const data = await withTimeout(backendApi<{ data: { unread: number; rows: Row[] } }>("/notifications"));
        return {
          ok: true,
          data: {
            unread: data.data.unread,
            notifications: data.data.rows.slice(0, 20).map((n) => ({ title: n.title, body: n.body, created_at: n.created_at })),
          },
        };
      }

      case "placement_overview": {
        const data = await withTimeout(
          placementRead<Report>("overview", {
            ...(str(args.batch, 4) ? { batch: str(args.batch, 4)! } : {}),
          }),
        );
        return {
          ok: true,
          data: {
            summary: data.summary,
            internships: data.internships,
            departments: Array.isArray(data.departments)
              ? data.departments.slice(0, 30)
              : [],
          },
        };
      }

      default:
        return { ok: false, error: `Unknown tool: ${name}` };
    }
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "That campus lookup could not be completed.",
    };
  }
}
