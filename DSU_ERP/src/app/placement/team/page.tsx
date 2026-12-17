import { redirect } from "next/navigation";
import { insightsAllowed, officerSession } from "@/features/placement/lib/server";
import { periodFrom, teamState } from "@/features/placement/lib/performance";
import { TeamPerformance } from "@/features/placement/components/Team";
import "../performance.css";

export const metadata = { title: "Team performance · DSU Placements" };

// Chief Placement Officer only: every officer's performance for a period.
export default async function TeamPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await officerSession();
  if (!(await insightsAllowed())) redirect("/placement/outreach");
  const { period, day } = periodFrom(await searchParams);
  return <TeamPerformance state={await teamState(period, day)} />;
}
