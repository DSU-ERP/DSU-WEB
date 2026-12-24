import { notFound } from "next/navigation";
import "server-only";
import { cache } from "react";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";
import { signInAgain, userSession } from "@/shared/auth/session";
import { workspaceAccess } from "@/shared/auth/workspace";
import type { Json, OfficerSession, Query, Report } from "./types";
import type {
  CategoriesResponse,
  CategoryId,
  DirectoryQuery,
  DirectoryResponse,
  OverviewCharts,
  StudentIntelligence,
} from "./intelligence";
export async function placementRead<T>(
  resource: string,
  query: Query = {},
): Promise<T> {
  try {
    return (
      await backendApi<{ data: T }>(
        "/placement/" +
          encodeURIComponent(resource) +
          "?" +
          new URLSearchParams(query),
      )
    ).data;
  } catch (error) {
    if (error instanceof CampusError && error.status === 401)
      signInAgain(error);
    throw error;
  }
}
/** One record for its own page. A record that does not exist shows "Page not found", not an error to retry. */
export async function placementRecord<T>(resource: string, query: Query): Promise<T> {
  try {
    return await placementRead<T>(resource, query);
  } catch (error) {
    if (error instanceof CampusError && error.status === 404) notFound();
    throw error;
  }
}
/** Every active company: the first page tells how many there are, the rest load together. */
export async function activeCompanies(): Promise<Report> {
  const page = (n: number) => placementRead<Report>("companies", { active: "true", limit: "100", ...(n > 1 ? { page: String(n) } : {}) });
  const first = await page(1);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, Math.ceil(first.pagination.total / 100) - 1) }, (_, i) => page(i + 2)),
  );
  return { ...first, rows: [first, ...rest].flatMap((r) => r.rows) };
}
/** Placement-Officer ('full') accounts see Insights; Placement ('standard') ones do not. The API enforces it too. */
export async function insightsAllowed() {
  return (await workspaceAccess()).officerAccess !== "standard";
}
export const officerSession = cache(async () => {
  try {
    await userSession();
    return await placementRead<OfficerSession>("session");
  } catch (error) {
    if (error instanceof CampusError && error.status === 401)
      signInAgain(error);
    throw error;
  }
});
export async function placementMutate<T>(
  action: string,
  payload: Record<string, Json>,
  requestId: string,
): Promise<T> {
  await officerSession();
  return (
    await backendApi<{ data: T }>(
      "/placement/actions/" + encodeURIComponent(action),
      { method: "POST", body: JSON.stringify({ payload, requestId }) },
    )
  ).data;
}

export async function placementImportHistory<T>(): Promise<T> {
  await officerSession();
  return (await backendApi<{ data: T }>("/imports")).data;
}
export async function renameFridayConversation(
  id: string,
  title: string,
): Promise<import("./types").Row> {
  await officerSession();
  return (
    await backendApi<{ data: import("./types").Row }>(
      "/placement/friday/rename",
      { method: "POST", body: JSON.stringify({ id, title }) },
    )
  ).data;
}

// ---- Student Skills Intelligence (officer reads) ----------------------------
// Each endpoint validates its query strictly, so callers pass only the keys
// documented for it. Path segments are always encoded.
async function officerGet<T>(path: string, query: Record<string, string | undefined> = {}): Promise<T> {
  const q = new URLSearchParams(
    Object.entries(query).filter((e): e is [string, string] => !!e[1]),
  );
  try {
    return (await backendApi<{ data: T }>(path + (q.size ? `?${q}` : ""))).data;
  } catch (error) {
    if (error instanceof CampusError && error.status === 401) signInAgain(error);
    throw error;
  }
}
export const placementCategories = (query: { batch?: string; department?: string }) =>
  officerGet<CategoriesResponse>("/placement/categories", query);
export const placementRankedStudents = (
  category: CategoryId,
  query: DirectoryQuery & { limit?: string; export?: "true" },
) =>
  officerGet<DirectoryResponse>(
    "/placement/categories/" + encodeURIComponent(category) + "/students",
    query,
  );
export const placementOverviewCharts = (query: { batch?: string; department?: string; search?: string }) =>
  officerGet<OverviewCharts>("/placement/overview/charts", query);
export const placementStudentIntelligence = (id: string) =>
  officerGet<StudentIntelligence>(
    "/placement/students/" + encodeURIComponent(id) + "/profile",
    { purpose: "officer" },
  );

// ---- Students Ranking (officer reads) ----------------------------------------
// Ranks, scores and explanations come from the backend's stored, versioned
// scores; these reads never trigger a calculation or an external API call.
export const placementRankingOverview = (query: { batch?: string; department?: string; semester?: string }) =>
  officerGet<import("./ranking").RankingOverview>("/placement/rankings/overview", query);
export const placementRankings = (query: import("./ranking").RankingQuery) =>
  officerGet<import("./ranking").RankingList>("/placement/rankings", query as Record<string, string | undefined>);
export const placementRankingStudent = (id: string) =>
  officerGet<import("./ranking").RankingStudent>("/placement/rankings/students/" + encodeURIComponent(id));

export type NewsItem = {
  title: string; organizer: string | null; category: string; location: string | null;
  mode: "online" | "onsite" | "hybrid" | "unknown"; deadline: string | null;
  eligibility: string | null; summary: string; url: string;
};
export type NewsReport = {
  id: string; kind: "daily" | "manual"; status: string; started_at: string; finished_at: string | null;
  summary: string | null; items: NewsItem[]; sources: { url: string; title: string }[];
};
/** An opening kept from every report until it closes (placement.news_openings). */
export type NewsSource = "web" | "codeforces" | "clist" | "adzuna" | "greenhouse" | "lever" | "ashby" | "officer" | "email";
export type NewsOpening = Omit<NewsItem, "url"> & {
  id: string; url: string | null; first_seen_at: string; last_seen_at: string; times_seen: number; hidden: boolean;
  /** Where it came from; email openings wait for review (pending) before they are listed. */
  source?: NewsSource; pending?: boolean; origin?: string | null;
};
/** An opening read from pasted text, for the officer to check before saving. */
export type NewsDraft = Omit<NewsItem, "url"> & { url: string | null };
export type NewsHistoryEntry = { id: string; kind: "daily" | "manual"; report_date: string; finished_at: string; items: number };
export type NewsState = {
  report: NewsReport | null;
  /** The newest finished report, so the page can tell when an older one is open. */
  latestId: string | null;
  /** Every finished report, newest first. */
  history: NewsHistoryEntry[];
  /** Every opening still open, from all reports, soonest deadline first (hidden ones flagged). */
  openings?: NewsOpening[];
  /** The News inbox (company emails forwarded to this address), when set up. */
  inbox?: { address: string; lastRunAt: string | null; lastError: string | null } | null;
  running: { id: string; startedAt: string } | null;
  lastError: string | null;
  configured: boolean;
};
/** Placement-Officer News: the latest AI report and whether a new one is being made. */
export async function placementNews(reportId?: string): Promise<NewsState> {
  await officerSession();
  const query = reportId ? `?report=${encodeURIComponent(reportId)}` : "";
  return (await backendApi<{ data: NewsState }>("/placement/news" + query)).data;
}
