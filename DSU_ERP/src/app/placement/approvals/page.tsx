import Link from "next/link";
import { insightsAllowed } from "@/features/placement/lib/server";
import { approvals } from "@/features/placement/lib/ownership";
import { ApprovalItems } from "@/features/placement/components/Ownership";
import { APPROVAL_STATUS, type ApprovalStatus } from "@/features/placement/lib/ownership-types";

export const metadata = { title: "Approvals · DSU Placements" };

const BOXES = [
  ["incoming", "For my companies"],
  ["sent", "Sent by me"],
] as const;
const STATUSES: ApprovalStatus[] = ["pending", "changes_requested", "approved", "rejected", "withdrawn", "superseded"];

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const chief = await insightsAllowed();
  const box = raw.box === "sent" || (raw.box === "all" && chief) ? raw.box : "incoming";
  const status = STATUSES.includes(raw.status as ApprovalStatus) ? (raw.status as ApprovalStatus) : "pending";
  const data = await approvals({ box, status });
  const tabs = chief ? [...BOXES, ["all", "Every request"] as const] : BOXES;
  return (
    <>
      <p className="erp-eyebrow">COMPANIES</p>
      <h1>Approvals</h1>
      <p className="erp-muted cp-lede">
        A company belongs permanently to the officer who acquired it. When someone else brings a drive or a change for it, the owner approves it
        here before anything reaches students.{chief ? " You can see every request; only the owner can decide." : ""}
      </p>
      <nav className="cp-tabs" aria-label="Whose requests">
        {tabs.map(([key, label]) => (
          <Link key={key} href={`/placement/approvals?box=${key}`} aria-current={key === box ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <nav className="cp-tabs own-status-tabs" aria-label="Request status">
        {STATUSES.map((key) => (
          <Link key={key} href={`/placement/approvals?box=${box}&status=${key}`} aria-current={key === status ? "page" : undefined}>
            {APPROVAL_STATUS[key]}
            <span>{data.counts[key] ?? 0}</span>
          </Link>
        ))}
      </nav>
      {data.requests.length ? (
        <ApprovalItems rows={data.requests} />
      ) : (
        <section className="erp-panel">
          <h2>{status === "pending" ? "Nothing waiting." : "No requests here."}</h2>
          <p className="erp-muted">
            {box === "incoming"
              ? "Requests from other officers for companies you own appear here, and you get a notification for each."
              : box === "sent"
                ? "To publish a drive for a company another officer owns, save it unpublished and use Submit for approval on the drive page."
                : "No officer has a request in this state."}
          </p>
        </section>
      )}
    </>
  );
}
