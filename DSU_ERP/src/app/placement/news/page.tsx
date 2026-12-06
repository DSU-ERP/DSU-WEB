import { redirect } from "next/navigation";
import { insightsAllowed, officerSession, placementNews } from "@/features/placement/lib/server";
import { PlacementNews } from "@/features/placement/components/News";
import "./news.css";

export const metadata = { title: "News · DSU Placements" };

// News: an AI report of open jobs, internships, hackathons and contests for
// engineering students, found by live web search. Placement-Officer only.
export default async function NewsPage() {
  await officerSession();
  if (!(await insightsAllowed())) redirect("/placement/overview");
  return <PlacementNews state={await placementNews()} />;
}
