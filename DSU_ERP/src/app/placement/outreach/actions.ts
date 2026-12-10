"use server";
import { revalidatePath } from "next/cache";
import { officerSession } from "@/features/placement/lib/server";
import type { ActivityItem, OutreachEntry, OutreachStatus } from "@/features/placement/lib/performance";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES: OutreachStatus[] = ["approached", "in_talks", "converted", "rejected"];

async function post<T>(path: string, body: unknown): Promise<{ data?: T; error: string }> {
  await officerSession();
  try {
    const result = await backendApi<{ data: T }>(path, { method: "POST", body: JSON.stringify(body) });
    revalidatePath("/placement/outreach");
    revalidatePath("/placement/team", "layout");
    return { data: result.data, error: "" };
  } catch (error) {
    if (error instanceof CampusError) return { error: error.status === 429 ? "Too many requests. Try again in a few minutes." : error.message };
    throw error;
  }
}

const day = (v: unknown) => (typeof v === "string" && DAY.test(v) ? v : undefined);
const text = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : undefined);

export type NewOutreach = {
  companyId: string; status?: "approached" | "in_talks"; approachedOn?: string; followUpOn?: string;
  expectedHiringOn?: string; notes?: string; cohortYear?: number;
};

/** Logs that the officer approached a company. */
export async function addOutreach(input: NewOutreach) {
  if (!UUID.test(input.companyId)) return { error: "Pick a company from the list." };
  return post<OutreachEntry>("/placement/outreach", {
    companyId: input.companyId,
    ...(input.status === "in_talks" ? { status: "in_talks" } : {}),
    ...(day(input.approachedOn) ? { approachedOn: input.approachedOn } : {}),
    ...(day(input.followUpOn) ? { followUpOn: input.followUpOn } : {}),
    ...(day(input.expectedHiringOn) ? { expectedHiringOn: input.expectedHiringOn } : {}),
    ...(text(input.notes, 2000) ? { notes: text(input.notes, 2000) } : {}),
    ...(Number.isInteger(input.cohortYear) ? { cohortYear: input.cohortYear } : {}),
  });
}

export type OutreachChange = {
  revision: number; status?: OutreachStatus; rejectionReason?: string; followUpOn?: string | null;
  expectedHiringOn?: string | null; notes?: string | null; contacted?: boolean; contactNote?: string; officerId?: string;
};

/** Updates an entry: status, follow-up, hiring date, notes, a logged contact, or (Chief) its owner. */
export async function updateOutreach(id: string, change: OutreachChange) {
  if (!UUID.test(id)) return { error: "That entry no longer exists." };
  const body: Record<string, unknown> = { revision: change.revision };
  if (change.status && STATUSES.includes(change.status)) body.status = change.status;
  if (change.rejectionReason !== undefined) body.rejectionReason = String(change.rejectionReason).slice(0, 500);
  if (change.followUpOn !== undefined) body.followUpOn = change.followUpOn === null ? null : day(change.followUpOn) ?? null;
  if (change.expectedHiringOn !== undefined) body.expectedHiringOn = change.expectedHiringOn === null ? null : day(change.expectedHiringOn) ?? null;
  if (change.notes !== undefined) body.notes = change.notes === null ? null : String(change.notes).slice(0, 2000);
  if (change.contacted) body.contacted = true;
  if (change.contacted && text(change.contactNote, 2000)) body.contactNote = text(change.contactNote, 2000);
  if (change.officerId && UUID.test(change.officerId)) body.officerId = change.officerId;
  return post<OutreachEntry>(`/placement/outreach/${id}`, body);
}

/** Removes an entry logged by mistake today (the Chief can remove any). */
export async function removeOutreach(id: string) {
  if (!UUID.test(id)) return { error: "That entry no longer exists." };
  return post(`/placement/outreach/${id}/delete`, {});
}

/** One entry with its history (the officer's own, or any for the Chief). */
export async function loadOutreach(id: string): Promise<{ data?: OutreachEntry & { activity: ActivityItem[] }; error: string }> {
  if (!UUID.test(id)) return { error: "That entry no longer exists." };
  await officerSession();
  try {
    return { data: (await backendApi<{ data: OutreachEntry & { activity: ActivityItem[] } }>(`/placement/outreach/${id}`)).data, error: "" };
  } catch (error) {
    if (error instanceof CampusError) return { error: error.message };
    throw error;
  }
}
