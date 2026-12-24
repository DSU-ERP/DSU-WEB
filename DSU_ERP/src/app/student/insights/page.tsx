import { redirect } from "next/navigation";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";
import { DriveInsights, type DriveInsightsData } from "@/features/student/components/DriveInsights";

export default async function Page() {
  try {
    return <DriveInsights data={(await backendApi<{ data: DriveInsightsData }>("/student/insights")).data} />;
  } catch (error) {
    // Skills onboarding comes first; the backend enforces it too.
    if (error instanceof CampusError && error.code === "ONBOARDING_REQUIRED") redirect("/student/onboarding");
    throw error;
  }
}
