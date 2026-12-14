import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  insightsAllowed,
  officerSession,
  placementOverviewCharts,
  placementRead,
} from "@/features/placement/lib/server";
import { CampusError } from "@/shared/http/errors";
import type { OverviewCharts as ChartsData } from "@/features/placement/lib/intelligence";
import { PlacementOverview } from "@/features/placement/components/Overview";
import { driveRequests } from "@/features/placement/lib/company";
import { initialNotifications } from "@/shared/notifications/server";
import { competencyTestingEnabled } from "@/features/competency/server";
import {
  SECTIONS,
  queryFrom,
  type Section,
  type Report,
} from "@/features/placement/lib/types";
import { ReportBody, ReportFilters } from "@/features/placement/components/Reports";
import { Refresh } from "@/features/placement/components/Controls";
const DEFAULT_HOME_BATCH = "2026";

export default async function PlacementSection({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await officerSession();
  const { section } = await params;
  if (!Object.hasOwn(SECTIONS, section)) notFound();
  // Departments and Batch belong to Insights, which the Placement workspace does not have.
  const insights = await insightsAllowed();
  if (!insights && (section === "departments" || section === "batch")) redirect("/placement/overview");
  const config = SECTIONS[section as Section],
    query = queryFrom(await searchParams);
  // Drives opens on the current ones (upcoming and ongoing); "all" shows every drive.
  const readQuery = section === "drives" && !query.status ? { ...query, status: "current" } : query;
  // Home is scoped by passing-out batch only; branch and search live in Insights.
  // Home opens on the current passing-out batch; "all" shows every batch.
  const homeBatch = query.batch === "all" ? "" : query.batch || DEFAULT_HOME_BATCH;
  const overviewQuery: Record<string, string> = homeBatch ? { batch: homeBatch } : {};
  const [data, charts, notices, pendingRequests] = await Promise.all([
    placementRead<Report>(config.resource, section === "overview" ? overviewQuery : readQuery),
    section === "overview"
      ? placementOverviewCharts(overviewQuery).then(
          (value): { value: ChartsData | null; error?: string } => ({ value }),
          (error: unknown) => {
            if (!(error instanceof CampusError)) throw error;
            return { value: null, error: error.message };
          },
        )
      : null,
    section === "overview" ? initialNotifications() : null,
    section === "overview"
      ? driveRequests({ status: "submitted" }).then(
          (list) => list.counts.submitted ?? 0,
          (error: unknown) => {
            if (!(error instanceof CampusError)) throw error;
            return null;
          },
        )
      : null,
  ]);
  if (section === "overview") return (
    <PlacementOverview
      insights={insights}
      data={data} charts={charts?.value ?? null} chartError={charts?.error} query={overviewQuery}
      notices={notices} pendingRequests={pendingRequests}
      environment={competencyTestingEnabled() ? "Testing · synthetic data" : process.env.NODE_ENV === "development" ? "Local · configured campus data" : undefined}
      today={new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}
    />
  );
  return (
    <>
      <div className="po-heading">
        <div>
          <h1>{config.title}</h1>
          <p className="erp-muted">
            {query.batch
              ? `Passing-out batch ${query.batch}`
              : "Your placement workspace"}{" "}
            · Recorded university data
          </p>
        </div>
        <div className="po-actions">
          <Refresh />
          {section === "companies" && (
            <>
              <Link className="erp-secondary" href="/placement/companies/invite">
                Invite a company
              </Link>
              <Link className="erp-primary" href="/placement/companies/new">
                Add company +
              </Link>
            </>
          )}
          {section === "drives" && (
            query.status === "all" ? (
              <Link className="erp-secondary" href="/placement/drives">Show current drives</Link>
            ) : (
              <Link className="erp-secondary" href="/placement/drives?status=all">See all drives</Link>
            )
          )}
          {section === "drives" && (
            <Link className="erp-primary" href="/placement/drives/new">
              Create drive +
            </Link>
          )}
          {(section === "batch" || section === "offers") && (
            <a
              className="erp-secondary"
              href={`/placement/export/${config.resource}?${new URLSearchParams(query)}`}
            >
              Export CSV ↓
            </a>
          )}
        </div>
      </div>
      <ReportFilters section={section as Section} data={data} query={query} />
      <ReportBody section={section as Section} data={data} query={query} />
    </>
  );
}
