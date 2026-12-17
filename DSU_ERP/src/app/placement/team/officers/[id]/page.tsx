import { notFound, redirect } from "next/navigation";
import { insightsAllowed, officerSession } from "@/features/placement/lib/server";
import { officerDetail } from "@/features/placement/lib/performance";
import { OfficerDetailView } from "@/features/placement/components/Team";
import { CampusError } from "@/shared/http/errors";
import "../../../performance.css";

export const metadata = { title: "Officer · DSU Placements" };

// Chief Placement Officer only: one officer's company acquisition in detail.
export default async function OfficerPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await officerSession();
  if (!(await insightsAllowed())) redirect("/placement/outreach");
  const { id } = await params;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) notFound();
  const raw = Number((await searchParams).cohort);
  try {
    const detail = await officerDetail(id, Number.isInteger(raw) && raw >= 2000 && raw <= 2100 ? raw : undefined);
    return <OfficerDetailView key={`${id}-${detail.cohort}`} detail={detail} />;
  } catch (error) {
    if (error instanceof CampusError && error.status === 404) notFound();
    throw error;
  }
}
