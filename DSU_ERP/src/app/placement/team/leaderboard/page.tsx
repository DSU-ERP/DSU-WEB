import { redirect } from "next/navigation";
import { insightsAllowed, officerSession } from "@/features/placement/lib/server";
import { periodFrom, teamState } from "@/features/placement/lib/performance";
import { TeamLeaderboard } from "@/features/placement/components/Team";
import "../../performance.css";

export const metadata = { title: "Leaderboard · DSU Placements" };

// Chief Placement Officer only: the private leaderboard.
export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await officerSession();
  if (!(await insightsAllowed())) redirect("/placement/outreach");
  const { period, day } = periodFrom(await searchParams);
  return <TeamLeaderboard state={await teamState(period, day)} />;
}
