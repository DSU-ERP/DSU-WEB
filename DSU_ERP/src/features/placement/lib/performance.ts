// Officer performance: types and server-side reads. Every officer reads their
// own outreach log; the team, leaderboard and weekly reports are for the Chief
// Placement Officer (full access) only. The API enforces both.
import "server-only";
import { backendApi } from "@/shared/http/backend";
import { officerSession } from "./server";

export type OutreachStatus = "approached" | "responded" | "interested" | "converted" | "rejected";
export type Channel = "call" | "email" | "meeting" | "visit" | "message" | "other";

export type Metrics = {
  approached: number; responded: number; interested: number; drives: number; followUpsOverdue: number; followUpsPending: number; converted: number; rejected: number; pending: number; cohortConverted: number;
  offers: number; placed: number; followUpsDue: number; followUpsMissed: number;
  /** Live drives other officers brought for companies this officer acquired. */
  leadsGiven?: number;
};
export type Ratio = { value: number; converted: number; approached: number; ranked: boolean } | null;
export type TargetMeasures = { companies: number; offers: number; placed: number };
/** The year's targets, plus the same measures for every month and every week of it (0 = not tracked). Older backends omit month and week. */
export type Target = (TargetMeasures & { month?: TargetMeasures; week?: TargetMeasures; updatedAt?: string }) | null;
export type Achievement = { percent: number; raw: number } | null;

export type OutreachEntry = {
  id: string; companyId: string; company: string; industry: string | null; officerId: string; cohortYear: number;
  status: OutreachStatus; recordedStatus: OutreachStatus; approachedOn: string; convertedOn: string | null;
  rejectedOn: string | null; rejectionReason: string | null; followUpOn: string | null; expectedHiringOn: string | null;
  lastContactOn: string | null; firstDriveOn: string | null; notes: string | null; revision: number; updatedAt: string;
  respondedOn: string | null; interestedOn: string | null; recruiterName: string | null; recruiterRole: string | null;
  recruiterEmail: string | null; recruiterPhone: string | null; requirements: string | null; drives: number;
  companyHrName: string | null; companyHrEmail: string | null; companyHrPhone: string | null;
};
export type HiringItem = {
  driveId: string; outreachId: string; officerId: string; company: string; title: string; status: string;
  driveDate: string | null; registrationDeadline: string | null; packageLpa: number; branches: string[];
  minCgpa: number; maxBacklogs: number; requirements: string | null;
};
export type ActivityItem = {
  id: string; outreachId: string; channel: Channel | null;
  kind: "created" | "status" | "contact" | "follow_up" | "hiring_date" | "note" | "reassigned" | "recruiter" | "requirements";
  onDate: string; dueOn: string | null; fromStatus: string | null; toStatus: string | null; note: string | null; createdAt: string;
};
export type Upcoming = {
  followUps: { outreachId: string; officerId: string; company: string; date: string; overdue: boolean }[];
  hiring: { outreachId: string; officerId: string; company: string; date: string; status: OutreachStatus }[];
  drives: { driveId: string; officerId: string; company: string; title: string; date: string | null; registrationDeadline: string | null; status: string }[];
};
export type PeriodSummary = { from: string; to: string; label: string; metrics: Metrics; previous: Metrics; ratio: Ratio; achievement?: Achievement };
export type CompanyChoice = {
  id: string; name: string; mine: boolean; taken: boolean; hasDrive: boolean;
  /** Permanently owned (by anyone); ownedByMe when it is the signed-in officer. Older backends omit both. */
  owned?: boolean; ownedByMe?: boolean;
};

export type OutreachState = {
  access: "full" | "standard"; today: string; me: { id: string; name: string };
  cohort: number; cohortLabel: string; entries: OutreachEntry[];
  summary: { week: PeriodSummary; month: PeriodSummary; year: PeriodSummary; target: Target; achievement: Achievement; cohort: number; cohortLabel: string };
  upcoming: Upcoming; hiring: HiringItem[]; companies: CompanyChoice[];
};

export type TeamOfficer = {
  id: string; name: string; email: string | null; access: "full" | "standard"; active: boolean;
  metrics: Metrics; previous: Metrics; ratio: Ratio; yearMetrics: Metrics; target: Target; achievement: Achievement;
  /** In a week or month view: that period's numbers against the weekly / monthly target. */
  periodAchievement?: Achievement;
};
export type RankRow = { officerId: string; name: string; value: number; rank: number };
export type Leaderboard = { best: RankRow[]; ratio: RankRow[]; converted: RankRow[]; placed: RankRow[]; target: RankRow[] };
export type Department = Omit<Metrics, never> & { ratio: Ratio };
export type PeriodKind = "week" | "month" | "year";
export type TeamState = {
  period: { kind: PeriodKind; from: string; to: string; label: string; cohort: number; cohortLabel: string };
  previous: { from: string; to: string; cohort?: number };
  minCohort: number; today: string;
  officers: TeamOfficer[]; department: Department; previousDepartment: Department; leaderboard: Leaderboard; upcoming: Upcoming; hiring: HiringItem[];
};

export type OfficerDetail = {
  officer: { id: string; name: string; email: string | null; access: "full" | "standard"; active: boolean };
  today: string; cohort: number; cohortLabel: string; entries: OutreachEntry[]; activity: ActivityItem[];
  year: { metrics: Metrics; ratio: Ratio }; target: Target; achievement: Achievement;
  trend: { weekStart: string; approached: number; converted: number; rejected: number; placed: number; offers: number }[];
  upcoming: Upcoming; hiring: HiringItem[]; companies: CompanyChoice[]; officers: { id: string; name: string }[];
};

export type ReportListItem = { id: string; weekStart: string; status: "running" | "ready" | "failed"; kind: string; startedAt: string; finishedAt: string | null; hasAnalysis: boolean };
export type ReportOfficer = {
  id: string; name: string; week: Metrics; ratio: Ratio; year: Metrics; target: Target; achievement: Achievement;
  trend: (Metrics & { weekStart: string })[];
  approached: { company: string; status: OutreachStatus }[];
  converted: { company: string; on: string }[];
  lost: { company: string; reason: string | null }[];
  stale: { company: string; status: OutreachStatus; approachedOn: string; lastContactOn: string | null }[];
  missedFollowUps: { company: string; dueOn: string }[];
  upcoming: { followUps: { company: string; date: string }[]; hiring: { company: string; date: string }[]; drives: { company: string; title: string; date: string | null }[] };
};
export type TeamReport = {
  id: string; weekStart: string; status: "running" | "ready" | "failed"; kind: string; model: string | null;
  startedAt: string; finishedAt: string | null; error: string | null; analysisError: string | null;
  data: null | {
    weekStart: string; weekEnd: string; cohortLabel: string; minCohort: number;
    department: Department; previousDepartment: Department; leaderboard: Leaderboard; officers: ReportOfficer[];
  };
  analysis: null | { overview: string; officers: { officerId: string; name: string; assessment: string; recommendations: string[] }[]; teamRecommendations: string[] };
};

export async function outreachState(cohort?: number): Promise<OutreachState> {
  await officerSession();
  const q = cohort ? `?cohort=${cohort}` : "";
  return (await backendApi<{ data: OutreachState }>(`/placement/outreach${q}`)).data;
}

export async function teamState(period: PeriodKind, day?: string): Promise<TeamState> {
  await officerSession();
  const q = new URLSearchParams({ period, ...(day ? { day } : {}) });
  return (await backendApi<{ data: TeamState }>(`/placement/team?${q}`)).data;
}

export async function officerDetail(id: string, cohort?: number): Promise<OfficerDetail> {
  await officerSession();
  const q = cohort ? `?cohort=${cohort}` : "";
  return (await backendApi<{ data: OfficerDetail }>(`/placement/team/officers/${encodeURIComponent(id)}${q}`)).data;
}

export async function teamReports(): Promise<{ reports: ReportListItem[]; lastWeek: string; configured: boolean }> {
  await officerSession();
  return (await backendApi<{ data: { reports: ReportListItem[]; lastWeek: string; configured: boolean } }>("/placement/team/reports")).data;
}

export async function teamReport(id: string): Promise<TeamReport> {
  await officerSession();
  return (await backendApi<{ data: TeamReport }>(`/placement/team/reports/${encodeURIComponent(id)}`)).data;
}

/** The period and day a team page was asked for (?period=week|month|year&day=YYYY-MM-DD). */
export function periodFrom(sp: Record<string, string | string[] | undefined>): { period: PeriodKind; day?: string } {
  const period: PeriodKind = sp.period === "month" || sp.period === "year" ? sp.period : "week";
  const day = typeof sp.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : undefined;
  return { period, day };
}
