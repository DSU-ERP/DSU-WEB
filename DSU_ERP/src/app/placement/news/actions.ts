"use server";
import { revalidatePath } from "next/cache";
import { insightsAllowed, officerSession } from "@/features/placement/lib/server";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";

/** Asks the backend for a fresh News report. It runs in the background. */
export async function refreshNews(): Promise<{ error: string }> {
  await officerSession();
  if (!(await insightsAllowed())) return { error: "News is available to Placement Officers only." };
  try {
    await backendApi("/placement/news/refresh", { method: "POST", body: "{}" });
  } catch (error) {
    if (error instanceof CampusError)
      return { error: error.status === 429 ? "Too many refreshes. Try again in a few minutes." : error.message };
    throw error;
  }
  revalidatePath("/placement/news");
  return { error: "" };
}

/** Hides an opening that is not relevant, or shows it again. */
export async function setNewsOpeningHidden(id: string, hidden: boolean): Promise<{ error: string }> {
  await officerSession();
  if (!(await insightsAllowed())) return { error: "News is available to Placement Officers only." };
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return { error: "That opening no longer exists." };
  try {
    await backendApi(`/placement/news/openings/${id}`, { method: "POST", body: JSON.stringify({ hidden: Boolean(hidden) }) });
  } catch (error) {
    if (error instanceof CampusError) return { error: error.message };
    throw error;
  }
  return { error: "" };
}
