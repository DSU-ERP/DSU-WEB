import { officerSession } from "@/features/placement/lib/server";
import { outreachState } from "@/features/placement/lib/performance";
import { PlacementOutreach } from "@/features/placement/components/Outreach";
import "../performance.css";

export const metadata = { title: "My outreach · DSU Placements" };

// Every officer's own company acquisition log, numbers, target and follow-ups.
export default async function OutreachPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await officerSession();
  const raw = Number((await searchParams).cohort);
  const state = await outreachState(Number.isInteger(raw) && raw >= 2000 && raw <= 2100 ? raw : undefined);
  return <PlacementOutreach key={state.cohort} state={state} />;
}
