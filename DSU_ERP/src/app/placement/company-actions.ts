"use server";
import nodemailer from "nodemailer";
import { smtpSettings } from "@/shared/email/smtp";
import { revalidatePath } from "next/cache";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";
import { siteOrigin } from "@/shared/config/site";
import { randomUUID } from "node:crypto";
import { officerSession, placementMutate, placementRead } from "@/features/placement/lib/server";
import type { Report } from "@/features/placement/lib/types";
import type { AudiencePreview, AudienceSpec, AudienceStudent } from "@/features/placement/lib/company-types";
import type { scheduleBody, ShortlistMatch } from "@/features/placement/lib/rounds";
import { formatDate } from "@/shared/dates/format";

// Officer actions for company drive requests, audiences and portal access.
// The backend re-checks the officer for every call.
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function post<T>(path: string, body: unknown): Promise<ActionResult<T>> {
  try {
    await officerSession();
    return { ok: true, data: (await backendApi<{ data: T }>(path, { method: "POST", body: JSON.stringify(body) })).data };
  } catch (error) {
    return { ok: false, error: error instanceof CampusError ? error.message : "The change could not be saved. Try again." };
  }
}
const cleanSpec = (spec: AudienceSpec) => ({
  batches: spec.batches,
  branches: spec.branches,
  ...(spec.min_cgpa === "" || spec.min_cgpa === undefined ? {} : { min_cgpa: Number(spec.min_cgpa) }),
  ...(spec.max_backlogs === "" || spec.max_backlogs === undefined ? {} : { max_backlogs: Number(spec.max_backlogs) }),
  ...(spec.min_attendance === "" || spec.min_attendance === undefined ? {} : { min_attendance: Number(spec.min_attendance) }),
  add: spec.add,
  remove: spec.remove,
});

export async function previewAudience(spec: AudienceSpec, search = "", page = 1) {
  return post<AudiencePreview>("/placement/audience/preview", { spec: cleanSpec(spec), search: search.slice(0, 100), page });
}

export async function searchStudents(term: string): Promise<ActionResult<AudienceStudent[]>> {
  try {
    await officerSession();
    const q = new URLSearchParams({ q: term.slice(0, 100) });
    return { ok: true, data: (await backendApi<{ data: AudienceStudent[] }>(`/placement/audience/search?${q}`)).data };
  } catch (error) {
    return { ok: false, error: error instanceof CampusError ? error.message : "Search failed. Try again." };
  }
}

export async function reviewRequest(
  id: string,
  decision: "approve" | "return" | "reject",
  details: { comment?: string; revision?: number; academic_year?: string; audience?: AudienceSpec },
) {
  if (!uuid.test(id)) return { ok: false, error: "Invalid request." } as const;
  const result = await post<{ status: string; driveId?: string; audience?: number; notified?: number; publishRequestId?: string }>(
    `/placement/company-requests/${id}/review`,
    {
      decision,
      ...(details.comment ? { comment: details.comment.slice(0, 2000) } : {}),
      ...(details.revision ? { revision: details.revision } : {}),
      ...(details.academic_year ? { academic_year: details.academic_year } : {}),
      ...(decision === "approve" && details.audience ? { audience: cleanSpec(details.audience) } : {}),
    },
  );
  if (result.ok) revalidatePath("/placement", "layout");
  return result;
}

export async function saveAudience(driveId: string, spec: AudienceSpec) {
  if (!uuid.test(driveId)) return { ok: false, error: "Invalid drive." } as const;
  const result = await post<{ audience: number; notified: number }>(`/placement/drives/${driveId}/audience`, cleanSpec(spec));
  if (result.ok) revalidatePath(`/placement/drives/${driveId}`);
  return result;
}

// Schedule, reschedule or cancel one round of a drive. Students awaiting it are told.
export async function scheduleRound(
  driveId: string,
  round: number,
  body: (ReturnType<typeof scheduleBody> & { register_interested?: boolean; notify_unapplied?: boolean }) | { cancel: true; revision: number },
) {
  if (!uuid.test(driveId) || !Number.isInteger(round) || round < 1 || round > 20) return { ok: false, error: "Invalid round." } as const;
  const result = await post<{ notified: number; cancelled?: boolean; told_unapplied?: number }>(`/placement/drives/${driveId}/rounds/${round}`, body);
  if (result.ok) revalidatePath(`/placement/drives/${driveId}`);
  return result;
}

// Match (apply=false) or record (apply=true) a company's shortlist for one round.
export async function shortlistRound(
  driveId: string,
  round: number,
  usns: string[],
  rest: "fail" | "absent" | "keep",
  apply: boolean,
  options: { complete?: boolean; notifyVia?: "app" | "email" | "both" } = {},
) {
  if (!uuid.test(driveId) || !Number.isInteger(round) || round < 1 || round > 20) return { ok: false, error: "Invalid round." } as const;
  if (!usns.length && !options.complete) return { ok: false, error: "No USNs were found in the list." } as const;
  const result = await post<ShortlistMatch>(`/placement/drives/${driveId}/rounds/${round}/shortlist`, {
    usns: usns.slice(0, 5000), rest, apply,
    ...(options.complete ? { complete: true } : {}),
    ...(options.notifyVia ? { notify_via: options.notifyVia } : {}),
  });
  if (result.ok && apply) revalidatePath(`/placement/drives/${driveId}`);
  return result;
}

// Round 1: every registered student is selected to take it and told (once each).
export async function selectRegisteredForRound1(driveId: string) {
  if (!uuid.test(driveId)) return { ok: false, error: "Invalid drive." } as const;
  const result = await post<{ selected: number }>(`/placement/drives/${driveId}/rounds/1/select-registered`, {});
  if (result.ok) revalidatePath(`/placement/drives/${driveId}`);
  return result;
}

// Marks a round complete when every student who reached it already has a result.
export async function completeRound(driveId: string, round: number) {
  if (!uuid.test(driveId) || !Number.isInteger(round) || round < 1 || round > 20) return { ok: false, error: "Invalid round." } as const;
  const result = await post<{ completed: boolean; closed?: boolean }>(`/placement/drives/${driveId}/rounds/${round}/complete`, {});
  if (result.ok) revalidatePath(`/placement/drives/${driveId}`);
  return result;
}

// Takes any student off a drive (the poster or the Chief): erases anything they had
// on it, and they can no longer see or apply to it until added again.
export async function removeStudent(driveId: string, studentId: string) {
  if (!uuid.test(studentId) || !uuid.test(driveId)) return { ok: false, error: "Invalid student." } as const;
  const result = await post<{ removed: boolean; hadApplication: boolean }>(`/placement/drives/${driveId}/students/${studentId}/remove`, {});
  if (result.ok) revalidatePath(`/placement/drives/${driveId}`);
  return result;
}

// The cell text of an Excel shortlist (.xlsx), read by the backend.
export async function readSheet(name: string, base64: string) {
  if (base64.length > 2_800_000) return { ok: false, error: "The file is larger than 2 MB." } as const;
  return post<{ text: string }>("/placement/sheets/read", { name: name.slice(0, 200), data: base64 });
}

export async function releaseApplicants(driveId: string, release: boolean) {
  if (!uuid.test(driveId)) return { ok: false, error: "Invalid drive." } as const;
  const result = await post<{ released: boolean; shared: number }>(`/placement/drives/${driveId}/release`, { release });
  if (result.ok) revalidatePath(`/placement/drives/${driveId}`);
  return result;
}

function mailConfigured() {
  return smtpSettings() !== null;
}

/**
 * Creates an invitation. The link is returned once so the officer can copy it;
 * when SMTP is configured it is also emailed to the contact.
 */
export async function inviteContact(
  companyId: string,
  email: string,
  name: string,
): Promise<ActionResult<{ link: string; email: string; expiresAt: string; emailed: boolean; emailError?: string }>> {
  if (!uuid.test(companyId)) return { ok: false, error: "Invalid company." };
  const result = await post<{ id: string; email: string; expiresAt: string; company: string; token: string }>(
    `/placement/companies/${companyId}/invites`,
    { email: email.trim(), ...(name.trim() ? { name: name.trim().slice(0, 200) } : {}) },
  );
  if (!result.ok) return result;
  const link = `${siteOrigin()}/join/company?token=${encodeURIComponent(result.data.token)}`;
  let emailed = false;
  let emailError: string | undefined;
  if (mailConfigured()) {
    try {
      const smtp = smtpSettings()!;
      const transport = nodemailer.createTransport(smtp.transport);
      const expires = formatDate(result.data.expiresAt);
      const info = await transport.sendMail({
        from: smtp.from,
        to: result.data.email,
        subject: `Invitation to the DSU placement portal for ${result.data.company}`,
        text:
          `${name.trim() ? `Hello ${name.trim()},` : "Hello,"}\n\n` +
          `The DSU Training and Placement Cell has invited you to the company portal for ${result.data.company}. ` +
          `There you can submit campus drive details, follow the review and see applicants the placement office shares with you.\n\n` +
          `Open this link to create your account or sign in with ${result.data.email}:\n${link}\n\n` +
          `The link works once and expires on ${expires}. If you did not expect this invitation, you can ignore this email.\n`,
      });
      emailed = !!info.accepted?.length;
      if (!emailed) emailError = "The email provider did not accept the message. Share the link directly.";
    } catch {
      emailError = "The invitation email could not be sent. Share the link directly.";
    }
  }
  { revalidatePath(`/placement/companies/${companyId}`); revalidatePath("/placement/companies/invite"); }
  return { ok: true, data: { link, email: result.data.email, expiresAt: result.data.expiresAt, emailed, emailError } };
}

export async function revokeInvite(companyId: string, inviteId: string) {
  if (!uuid.test(inviteId) || !uuid.test(companyId)) return { ok: false, error: "Invalid invitation." } as const;
  const result = await post<{ revoked: boolean }>(`/placement/company-invites/${inviteId}/revoke`, {});
  if (result.ok) { revalidatePath(`/placement/companies/${companyId}`); revalidatePath("/placement/companies/invite"); }
  return result;
}

export async function revokeMember(companyId: string, userId: string) {
  if (!uuid.test(userId) || !uuid.test(companyId)) return { ok: false, error: "Invalid member." } as const;
  const result = await post<{ revoked: boolean }>(`/placement/company-members/${userId}/revoke`, {});
  if (result.ok) { revalidatePath(`/placement/companies/${companyId}`); revalidatePath("/placement/companies/invite"); }
  return result;
}

const sameName = (a: unknown, b: string) => String(a ?? "").trim().toLowerCase().replace(/\s+/g, " ") === b;

/**
 * Invites a NEW company: adds it to Companies (with the contact as its HR
 * contact), then creates the portal invitation. A company already in the
 * directory is refused, because invitations are only for new companies.
 */
export async function inviteNewCompany(companyName: string, email: string, name: string) {
  const company = companyName.trim().replace(/\s+/g, " ").slice(0, 200);
  if (company.length < 2) return { ok: false, error: "Enter the company's name." } as const;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return { ok: false, error: "Enter the recruiter's email address." } as const;
  let companyId: string;
  try {
    await officerSession();
    const key = company.toLowerCase();
    const found = await placementRead<Report>("companies", { search: company, limit: "50" });
    const existing = found.rows.find((c) => sameName(c.name, key) || sameName(c.short_name, key));
    if (existing)
      return {
        ok: false,
        error: `${String(existing.name)} is already in Companies. Invitations are only for new companies.`,
        existingId: String(existing.id),
      } as const;
    const created = await placementMutate<{ id?: string }>(
      "company.save",
      { name: company, hr_email: email.trim(), ...(name.trim() ? { hr_name: name.trim().slice(0, 200) } : {}), active: true },
      randomUUID(),
    );
    if (typeof created.id !== "string" || !uuid.test(created.id)) return { ok: false, error: "The company could not be added. Try again." } as const;
    companyId = created.id;
  } catch (error) {
    return { ok: false, error: error instanceof CampusError ? error.message : "The company could not be added. Try again." } as const;
  }
  revalidatePath("/placement", "layout");
  const invite = await inviteContact(companyId, email, name);
  if (!invite.ok) return { ok: false, error: `${company} was added to Companies, but the invitation failed: ${invite.error}`, existingId: companyId } as const;
  return { ok: true, data: { ...invite.data, companyId, company } } as const;
}
