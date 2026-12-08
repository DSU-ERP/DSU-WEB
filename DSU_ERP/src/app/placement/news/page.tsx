import { redirect } from "next/navigation";
import { insightsAllowed, officerSession, placementNews } from "@/features/placement/lib/server";
import { PlacementNews } from "@/features/placement/components/News";
import "./news.css";

export const metadata = { title: "News · DSU Placements" };

// News: an AI report of open jobs, internships, hackathons and contests for
// engineering students, found by live web search. Placement-Officer only.
// Every report is kept: ?report=<id> opens an earlier one.
export default async function NewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await officerSession();
  if (!(await insightsAllowed())) redirect("/placement/overview");
  const requested = (await searchParams).report;
  const id = typeof requested === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requested) ? requested : undefined;
  const state = await placementNews(id);
  // A different report starts with its own filters.
  return <PlacementNews key={state.report?.id ?? "none"} state={state} />;
}
