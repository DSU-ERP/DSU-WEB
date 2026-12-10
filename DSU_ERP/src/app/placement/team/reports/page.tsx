import { redirect } from "next/navigation";
import { insightsAllowed, officerSession } from "@/features/placement/lib/server";
import { teamReport, teamReports } from "@/features/placement/lib/performance";
import { TeamReports } from "@/features/placement/components/TeamReports";
import "../../performance.css";

export const metadata = { title: "Weekly reports · DSU Placements" };

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

/** Monday of the current IST week. */
function thisWeek() {
  const today = new Date(Date.now() + 330 * 60000);
  today.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
  return today.toISOString().slice(0, 10);
}

// Chief Placement Officer only: automated weekly team reports.
export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await officerSession();
  if (!(await insightsAllowed())) redirect("/placement/outreach");
  const requested = (await searchParams).id;
  const { reports, lastWeek, configured } = await teamReports();
  const id = typeof requested === "string" && UUID.test(requested) ? requested : reports[0]?.id;
  const report = id ? await teamReport(id).catch(() => null) : null;
  return <TeamReports reports={reports} lastWeek={lastWeek} configured={configured} report={report} thisWeek={thisWeek()} />;
}
