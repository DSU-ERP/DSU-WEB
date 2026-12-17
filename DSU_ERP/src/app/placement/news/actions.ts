"use server";
import { revalidatePath } from "next/cache";
import { insightsAllowed, officerSession, type NewsDraft } from "@/features/placement/lib/server";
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

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

async function officerPost<T>(path: string, body: unknown): Promise<{ data?: T; error: string }> {
  await officerSession();
  if (!(await insightsAllowed())) return { error: "News is available to Placement Officers only." };
  try {
    const result = await backendApi<{ data: T }>(path, { method: "POST", body: JSON.stringify(body) });
    return { data: result.data, error: "" };
  } catch (error) {
    if (error instanceof CampusError)
      return { error: error.status === 429 ? "Too many requests. Try again in a few minutes." : error.message };
    throw error;
  }
}

/** Reads a pasted link or text and returns the openings in it as drafts. Nothing is saved. */
export async function readNewsText(input: { text?: string; url?: string }) {
  const text = typeof input.text === "string" ? input.text.slice(0, 20000) : undefined;
  const url = typeof input.url === "string" ? input.url.slice(0, 2000) : undefined;
  return officerPost<{ items: NewsDraft[] }>("/placement/news/extract", { ...(text ? { text } : {}), ...(url ? { url } : {}) });
}

/** Saves an opening the officer checked. */
export async function addNewsOpening(draft: NewsDraft) {
  const result = await officerPost("/placement/news/openings", {
    title: draft.title, organizer: draft.organizer || null, category: draft.category, location: draft.location || null,
    mode: draft.mode, deadline: draft.deadline || null, eligibility: draft.eligibility || null, summary: draft.summary || "", url: draft.url || null,
  });
  if (!result.error) revalidatePath("/placement/news");
  return { error: result.error };
}

/** Approves (lists) or rejects (hides) an opening read from an email. */
export async function reviewNewsOpening(id: string, approve: boolean) {
  if (!UUID.test(id)) return { error: "That opening no longer exists." };
  const result = await officerPost(`/placement/news/openings/${id}`, { approve: Boolean(approve) });
  return { error: result.error };
}
