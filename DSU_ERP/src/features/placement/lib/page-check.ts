import "server-only";
import { CampusError } from "@/shared/http/errors";
import { driveRequest } from "./company";
import { approval } from "./ownership";
import { placementTarget, type RecordKind } from "./page-paths";
import { officerDetail } from "./performance";
import { insightsAllowed, placementRead } from "./server";

const READ: Record<RecordKind, (id: string) => Promise<unknown>> = {
  approvals: approval,
  companies: (id) => placementRead("company", { id }),
  "drive-requests": driveRequest,
  drives: (id) => placementRead("drive", { id, limit: "1" }),
  students: (id) => placementRead("student", { id }),
  // Only the Chief Placement Officer opens these; others are sent elsewhere by the page.
  officers: async (id) => (await insightsAllowed()) && officerDetail(id),
};

/** True when a /placement address has no page or its record does not exist. Any other failure is left to the page. */
export async function placementPageMissing(path: string): Promise<boolean> {
  const target = placementTarget(path);
  if (!target || target === "missing") return target === "missing";
  return READ[target.kind](target.id).then(
    () => false,
    (error: unknown) => error instanceof CampusError && error.status === 404,
  );
}
