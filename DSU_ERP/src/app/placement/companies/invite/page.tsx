import Link from "next/link";
import { officerSession, placementRead } from "@/features/placement/lib/server";
import { text, type Report, type Row } from "@/features/placement/lib/types";
import { CompanyAccessPanel } from "@/features/placement/components/CompanyRequests";
import { companyAccess } from "@/features/placement/lib/company";

export const metadata = { title: "Invite a company · DSU Placements" };

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** Every active company, for the picker. */
async function activeCompanies() {
  const first = await placementRead<Report>("companies", { active: "true", limit: "100" });
  const rows = [...first.rows];
  for (let page = 2; page <= Math.ceil(first.pagination.total / 100); page++)
    rows.push(...(await placementRead<Report>("companies", { active: "true", limit: "100", page: String(page) })).rows);
  return rows;
}

// Invite a company's recruiter to the company portal: choose the company, then
// create an invitation link (emailed when mail is set up) and manage who has access.
export default async function InviteCompanyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await officerSession();
  const raw = (await searchParams).company;
  const companyId = typeof raw === "string" && UUID.test(raw) ? raw : "";
  const companies = await activeCompanies();
  const chosen = companyId ? companies.find((c) => c.id === companyId) ?? null : null;
  const access = chosen ? await companyAccess(companyId).catch(() => null) : null;

  return (
    <>
      <Link className="erp-back" href="/placement/companies">
        ← Companies
      </Link>
      <h1>Invite a company.</h1>
      <section className="erp-panel">
        <h2>Choose the company</h2>
        <p className="erp-muted">
          Its recruiter gets a one-time link to the company portal, where they can submit drive details, follow your review and see
          applicants you release. Not in the list?{" "}
          <Link href="/placement/companies/new">Add the company first ↗</Link>
        </p>
        {companies.length ? (
          <form className="cp-invite cp-invite-pick" method="get" action="/placement/companies/invite">
            <label>
              Company
              <select name="company" defaultValue={companyId} required>
                <option value="" disabled>
                  Choose a company ({companies.length})
                </option>
                {companies.map((c: Row) => (
                  <option key={String(c.id)} value={String(c.id)}>
                    {text(c.name)}
                  </option>
                ))}
              </select>
            </label>
            <button className="erp-secondary">Continue</button>
          </form>
        ) : (
          <p>No active companies yet.</p>
        )}
        {companyId && !chosen && <p className="erp-form-error">That company was not found or is inactive. Choose another.</p>}
      </section>
      {chosen && access && (
        <CompanyAccessPanel
          key={companyId}
          companyId={companyId}
          companyName={text(chosen.name)}
          defaultEmail={typeof chosen.hr_email === "string" ? chosen.hr_email : undefined}
          access={access}
        />
      )}
      {chosen && !access && <p className="erp-form-error">Portal access for {text(chosen.name)} could not be loaded. Try again.</p>}
    </>
  );
}
