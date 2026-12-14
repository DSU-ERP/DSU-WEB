import "server-only";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";
import { signInAgain } from "@/shared/auth/session";
import { officerSession } from "./server";
import type { ApprovalDetail, ApprovalList, CompanyOwnership, OfficerProfile, OwnerRow, OwnershipOverview } from "./ownership-types";

// Reads for permanent company ownership and owner approvals. Every rule is
// enforced by the backend and database; these only fetch for the signed-in officer.
async function officerGet<T>(path: string): Promise<T> {
  await officerSession();
  try {
    return (await backendApi<{ data: T }>(path)).data;
  } catch (error) {
    if (error instanceof CampusError && error.status === 401) signInAgain(error);
    throw error;
  }
}
const uuid = (value: string) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new CampusError(404, "Not found.");
  return value;
};

export function approvals(query: { box?: string; status?: string } = {}) {
  const q = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1]));
  return officerGet<ApprovalList>(`/placement/approvals${q.size ? `?${q}` : ""}`);
}
export const approval = (id: string) => officerGet<ApprovalDetail>(`/placement/approvals/${uuid(id)}`);
export const companyOwnership = (id: string) => officerGet<CompanyOwnership>(`/placement/companies/${uuid(id)}/ownership`);
export const companyOwners = () => officerGet<OwnerRow[]>("/placement/ownership/owners");
export const myProfile = () => officerGet<OfficerProfile>("/placement/profile");
export const ownershipOverview = () => officerGet<OwnershipOverview>("/placement/team/ownership");
/** Colleagues the signed-in owner can hand a company to (empty for non-owners). */
export const handoverOfficers = () => officerGet<{ id: string; name: string }[]>("/placement/ownership/officers");
