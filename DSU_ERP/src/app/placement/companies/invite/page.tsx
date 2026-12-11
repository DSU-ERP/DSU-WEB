import Link from "next/link";
import { officerSession } from "@/features/placement/lib/server";
import { InviteCompanyForm } from "@/features/placement/components/InviteCompany";

export const metadata = { title: "Invite a company · DSU Placements" };

// Invite a new company to the company portal. Existing companies are not
// invited from here; their page lists who already has access.
export default async function InviteCompanyPage() {
  await officerSession();
  return (
    <>
      <Link className="erp-back" href="/placement/companies">
        ← Companies
      </Link>
      <h1>Invite a company.</h1>
      <InviteCompanyForm />
    </>
  );
}
