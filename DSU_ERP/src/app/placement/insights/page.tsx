import { redirect } from "next/navigation";
import { insightsAllowed, officerSession, placementOverviewCharts, placementRead } from "@/features/placement/lib/server";
import { CampusError } from "@/shared/http/errors";
import type { OverviewCharts } from "@/features/placement/lib/intelligence";
import { PlacementInsights } from "@/features/placement/components/Insights";
import { competencyTestingEnabled } from "@/features/competency/server";
import { queryFrom, type Report } from "@/features/placement/lib/types";
import { focusBatch } from "@/features/assistant/lib/view";

export const metadata = { title: "Insights · DSU Placements" };

// Insights › Summary: cohort analytics filtered by batch, branch and student.
// Without a batch in the URL it opens on the next graduating batch (2026 in
// the 2026 calendar year); "All batches" is the explicit choice batch=all.
export default async function InsightsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await officerSession();
  if (!(await insightsAllowed())) redirect("/placement/overview");
  const query = queryFrom(await searchParams);
  const year = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date()));
  const load = (batch: string | undefined) => {
    const scope: Record<string, string> = Object.fromEntries(
      ["department", "search"].flatMap((key) => (query[key] ? [[key, query[key]]] : [])),
    );
    if (batch) scope.batch = batch;
    return Promise.all([
      placementRead<Report>("overview", scope),
      placementOverviewCharts(scope).then(
        (value): { value: OverviewCharts | null; error?: string } => ({ value }),
        (error: unknown) => {
          if (!(error instanceof CampusError)) throw error;
          return { value: null, error: error.message };
        },
      ),
      Promise.resolve(scope),
    ] as const);
  };
  let batch = query.batch === "all" ? undefined : query.batch ?? String(year);
  let [data, charts, scope] = await load(batch);
  // No students recorded for this year's batch: fall back to the nearest one.
  if (!query.batch && batch && !(data.options?.batches ?? []).includes(batch)) {
    batch = focusBatch(data.options?.batches ?? [], year) ?? undefined;
    [data, charts, scope] = await load(batch);
  }
  return (
    <PlacementInsights
      data={data} charts={charts.value} chartError={charts.error} query={scope} batchChoice={batch ?? "all"}
      environment={competencyTestingEnabled() ? "Testing · synthetic data" : process.env.NODE_ENV === "development" ? "Local · configured campus data" : undefined}
    />
  );
}
