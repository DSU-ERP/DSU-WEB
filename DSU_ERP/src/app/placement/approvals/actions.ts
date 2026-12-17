"use server";
import { revalidatePath } from "next/cache";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";
import { officerSession } from "@/features/placement/lib/server";

// Officer actions for owner approvals and hand-overs. The backend and the
// database decide who may do what; nobody has an override.
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function post<T>(path: string, body: unknown): Promise<ActionResult<T>> {
  try {
    await officerSession();
    const data = (await backendApi<{ data: T }>(path, { method: "POST", body: JSON.stringify(body) })).data;
    revalidatePath("/placement", "layout");
    return { ok: true, data };
  } catch (error) {
    if (error instanceof CampusError)
      return { ok: false, error: error.status === 429 ? "Too many requests. Try again in a few minutes." : error.message };
    return { ok: false, error: "That could not be saved. Try again." };
  }
}
const note = (value?: string) => (value && value.trim() ? value.trim().slice(0, 2000) : undefined);

/** Asks the company's owner to publish an unpublished drive. */
export async function submitDrive(driveId: string, message?: string) {
  if (!UUID.test(driveId)) return { ok: false, error: "That drive does not exist." } as const;
  return post<{ id: string; status: string }>("/placement/approvals", { kind: "drive", driveId, note: note(message) });
}

/** Asks the owner to apply changes to a live drive. */
export async function submitDriveChange(driveId: string, changes: Record<string, unknown>, message?: string) {
  if (!UUID.test(driveId)) return { ok: false, error: "That drive does not exist." } as const;
  return post<{ id: string; status: string }>("/placement/approvals", { kind: "drive_change", driveId, changes, note: note(message) });
}

/** Asks the owner to change the company's details. */
export async function submitCompanyUpdate(companyId: string, changes: Record<string, unknown>, message?: string) {
  if (!UUID.test(companyId)) return { ok: false, error: "That company does not exist." } as const;
  return post<{ id: string; status: string }>("/placement/approvals", { kind: "company_update", companyId, changes, note: note(message) });
}

export async function decideApproval(id: string, decision: "approve" | "reject" | "changes", comment: string, revision: number) {
  if (!UUID.test(id)) return { ok: false, error: "That request does not exist." } as const;
  return post<{ status: string; driveId?: string }>(`/placement/approvals/${id}/decision`, {
    decision,
    ...(note(comment) ? { comment: note(comment) } : {}),
    ...(Number.isInteger(revision) && revision > 0 ? { revision } : {}),
  });
}

export async function withdrawApproval(id: string) {
  if (!UUID.test(id)) return { ok: false, error: "That request does not exist." } as const;
  return post<{ status: string }>(`/placement/approvals/${id}/withdraw`, {});
}

export async function offerHandover(companyId: string, officerId: string, message?: string) {
  if (!UUID.test(companyId) || !UUID.test(officerId)) return { ok: false, error: "Choose an officer." } as const;
  return post<{ id: string }>(`/placement/companies/${companyId}/handover`, { officerId, ...(note(message) ? { note: note(message)!.slice(0, 1000) } : {}) });
}

export async function answerHandover(id: string, decision: "accept" | "decline" | "cancel") {
  if (!UUID.test(id)) return { ok: false, error: "That hand-over does not exist." } as const;
  return post<{ status: string }>(`/placement/handovers/${id}`, { decision });
}
