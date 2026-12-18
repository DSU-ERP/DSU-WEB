"use server";
import { revalidatePath } from "next/cache";
import { insightsAllowed, officerSession } from "@/features/placement/lib/server";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const ONLY_CHIEF = "Team performance is visible to the Chief Placement Officer only.";

async function chiefPost<T>(path: string, body: unknown): Promise<{ data?: T; error: string }> {
  await officerSession();
  if (!(await insightsAllowed())) return { error: ONLY_CHIEF };
  try {
    const result = await backendApi<{ data: T }>(path, { method: "POST", body: JSON.stringify(body) });
    revalidatePath("/placement/team", "layout");
    return { data: result.data, error: "" };
  } catch (error) {
    if (error instanceof CampusError)
      return { error: error.status === 429 ? "Too many requests. Try again in a few minutes." : error.message };
    throw error;
  }
}

const count = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.trunc(Number(v) || 0)));

type Measures = { companies: number; offers: number; placed: number };
const measures = (t: Measures) => ({ companies: count(t.companies, 10000), offers: count(t.offers, 100000), placed: count(t.placed, 100000) });

/** Sets one officer's targets for an academic year: the year's, and every month's and week's. */
export async function saveTarget(officerId: string, cohort: number, t: Measures & { month: Measures; week: Measures }) {
  if (!UUID.test(officerId) || !Number.isInteger(cohort)) return { error: "That officer does not exist." };
  return chiefPost(`/placement/team/targets/${officerId}`, {
    cohort, ...measures(t), month: measures(t.month), week: measures(t.week),
  });
}

/** Builds (or rebuilds) the report for the week starting on that Monday. */
export async function buildReport(weekStart?: string) {
  const body = weekStart && /^\d{4}-\d{2}-\d{2}$/.test(weekStart) ? { weekStart } : {};
  return chiefPost<{ id: string; weekStart: string }>("/placement/team/reports", body);
}
