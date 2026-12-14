// Shapes returned by the backend's ownership and approval endpoints.

export type ApprovalStatus = "pending" | "changes_requested" | "approved" | "rejected" | "withdrawn" | "superseded";
export type ApprovalKind = "drive" | "drive_change" | "company_update";
export type Person = { id: string; name: string };

export type ApprovalRow = {
  id: string;
  kind: ApprovalKind;
  status: ApprovalStatus;
  companyId: string;
  company: string;
  driveId: string | null;
  companyRequestId: string | null;
  title: string | null;
  employmentType: string | null;
  batch: string | null;
  academicYear: string | null;
  brief: string;
  requester: Person;
  owner: Person;
  leadOwner: Person;
  acquiredOn: string | null;
  acquiredCohort: number | null;
  decidedBy: Person | null;
  decidedAt: string | null;
  comment: string | null;
  note: string | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
  waitingHours: number | null;
  delayed: boolean;
};

export type ApprovalList = {
  box: "incoming" | "sent" | "all";
  status: ApprovalStatus | null;
  counts: Partial<Record<ApprovalStatus, number>>;
  requests: ApprovalRow[];
};

export type ApprovalDetail = ApprovalRow & {
  summary: Record<string, unknown>;
  changes: Record<string, unknown> | null;
  current: Record<string, unknown> | null;
  changedSinceSubmit: boolean;
  canDecide: boolean;
  canWithdraw: boolean;
  history: { kind: string; at: string; actor: string | null; comment: string | null }[];
};

export type OwnershipEvent = {
  id: number;
  kind: string;
  at: string;
  actor: string | null;
  officer: string | null;
  requestId: string | null;
  details: Record<string, unknown>;
};

export type CompanyOwnership = {
  companyId: string;
  owned: boolean;
  mine: boolean;
  owner: Person | null;
  leadOwner: Person | null;
  acquiredOn: string | null;
  acquiredCohort: number | null;
  summary: string | null;
  handover: {
    id: string;
    from: Person;
    to: Person;
    note: string | null;
    createdAt: string;
    mineToAnswer: boolean;
    mineToCancel: boolean;
  } | null;
  history: OwnershipEvent[];
  requests: ApprovalRow[];
  seasons: { academicYear: string; drives: number; submitters: string[] | null }[];
};

export type OwnerRow = {
  companyId: string;
  ownerId: string;
  owner: string;
  leadOwner: string;
  acquiredOn: string;
  acquiredCohort: number;
  mine: boolean;
};

export type OwnershipOverview = {
  owners: {
    companyId: string;
    company: string;
    active: boolean;
    owner: string;
    ownerId: string;
    leadOwner: string;
    leadOwnerId: string;
    acquiredOn: string;
    acquiredCohort: number;
    seasons: number;
    drives: number;
    assistedDrives: number;
    pending: number;
  }[];
  officers: {
    id: string;
    name: string;
    active: boolean;
    acquired: number;
    owns: number;
    assisted: number;
    sentPending: number;
    toDecide: number;
    delayed: number;
  }[];
  counts: Partial<Record<ApprovalStatus, number>>;
  delayed: ApprovalRow[];
  conflicts: { kind: string; at: string; companyId: string; company: string; officer: string; attempted: string | null }[];
  recent: { kind: string; at: string; companyId: string; company: string; actor: string | null; officer: string | null }[];
};

/** The signed-in officer's own details (Profile page). */
export type OfficerProfile = {
  id: string; name: string | null; email: string | null; phone: string | null; role: "chief" | "officer";
  memberSince: string; lastSignIn: string | null; companiesOwned: number; companiesAcquired: number;
  drivesPosted: number; liveDrivesPosted: number; pendingApprovals: number;
};

export const APPROVAL_STATUS: Record<ApprovalStatus, string> = {
  pending: "Waiting for owner",
  changes_requested: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  superseded: "Needs resubmitting",
};

export const APPROVAL_KIND: Record<ApprovalKind, string> = {
  drive: "Publish a drive",
  drive_change: "Change a live drive",
  company_update: "Update company details",
};

/** Plain words for one line of ownership history. */
export function eventText(e: { kind: string; actor?: string | null; officer?: string | null }) {
  const who = e.actor || "The system";
  const them = e.officer || "an officer";
  switch (e.kind) {
    case "acquired": return `${them} acquired the company`;
    case "handover_offered": return `${who} offered to hand it over to ${them}`;
    case "handover_accepted": return `${them} accepted the hand-over`;
    case "handover_declined": return `${them} declined the hand-over`;
    case "handover_cancelled": return `${who} cancelled the hand-over to ${them}`;
    case "request_submitted": return `${who} asked for approval`;
    case "request_resubmitted": return `${who} sent the request again`;
    case "request_changes": return `${who} asked for changes`;
    case "request_approved": return `${who} approved the request`;
    case "request_rejected": return `${who} rejected the request`;
    case "request_withdrawn": return `${who} withdrew the request`;
    case "request_superseded": return "The request was out of date and needs to be sent again";
    case "duplicate_blocked": return `${who} tried to register it again (blocked)`;
    case "outreach_blocked": return `${who} tried to log outreach for it (blocked)`;
    case "publish_blocked": return `${who} tried to publish without approval (blocked)`;
    default: return e.kind.replace(/_/g, " ");
  }
}

export const shortDate = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "";

export const cohortLabel = (cohort: number | null | undefined) =>
  cohort ? `${cohort}-${String(cohort + 1).slice(2)} (${cohort + 1} batch)` : "";
