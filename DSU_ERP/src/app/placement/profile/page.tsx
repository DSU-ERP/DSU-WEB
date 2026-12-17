import Link from "next/link";
import { officerSession } from "@/features/placement/lib/server";
import { myProfile } from "@/features/placement/lib/ownership";
import { shortDate } from "@/features/placement/lib/ownership-types";
import { PasswordPanel } from "./PasswordPanel";

export const metadata = { title: "Profile · DSU Placements" };

// The signed-in officer's own basic details. Officers and the Chief see only themselves.
export default async function ProfilePage() {
  await officerSession();
  const p = await myProfile();
  const role = p.role === "chief" ? "Chief Placement Officer" : "Placement Officer";
  const facts: [string, React.ReactNode][] = [
    ["Name", p.name || "—"],
    ["Email", p.email || "—"],
    ["Phone", p.phone || "—"],
    ["Role", role],
    ["Workspace", p.role === "chief" ? "Placement Officer (with Insights and Team)" : "Placement"],
    ["Officer since", shortDate(p.memberSince)],
    ["Last sign-in", p.lastSignIn ? shortDate(p.lastSignIn) : "—"],
  ];
  const work: [string, number, string?][] = [
    ["Companies you own", p.companiesOwned, "/placement/companies"],
    ["Companies you acquired", p.companiesAcquired],
    ["Drives you posted", p.drivesPosted, "/placement/drives?status=all"],
    ["Of those, current", p.liveDrivesPosted, "/placement/drives"],
    ["Requests waiting for you", p.pendingApprovals, "/placement/approvals"],
  ];
  return (
    <>
      <h1>{p.name || "Your profile"}</h1>
      <p className="erp-muted">{role}</p>
      <section className="erp-panel" aria-labelledby="profile-details">
        <h2 id="profile-details">Details</h2>
        <dl className="own-facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="erp-muted pf-small">To change your name, email or phone, ask the system administrator.</p>
      </section>
      <PasswordPanel email={p.email} />
      <section className="erp-panel" aria-labelledby="profile-work">
        <h2 id="profile-work">Your work</h2>
        <dl className="own-facts">
          {work.map(([k, n, href]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{href ? <Link href={href}>{n}</Link> : n}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
