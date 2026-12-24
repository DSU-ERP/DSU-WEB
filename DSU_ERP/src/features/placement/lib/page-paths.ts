import { SECTIONS } from "./types";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** /placement/<name> pages with their own file (a test keeps this list complete). */
export const PLACEMENT_PAGES = [
  "approvals", "categories", "documents", "drive-requests", "imports", "insights", "news",
  "outreach", "overview", "profile", "student-analytics", "student-tools", "students-ranking", "talent-intelligence", "team",
];
/** Pages under a record folder that are not records. */
const NAMED: Record<string, string[]> = { companies: ["invite", "new"], drives: ["new"], "students-ranking": ["compare"] };
export type RecordKind = "approvals" | "companies" | "drive-requests" | "drives" | "students" | "officers";
/** Pages whose last part is one of a few fixed names. */
const CHOICES: Record<string, string[]> = { assistants: ["friday", "observation"], categories: ["advanced", "medium", "needs-improvement"] };
const RECORDS = ["approvals", "companies", "drive-requests", "drives", "students"];

/**
 * What a /placement address points at: "missing" when no page can exist there,
 * a record to look up, or null when the address needs no check.
 */
export function placementTarget(path: string): "missing" | { kind: RecordKind; id: string } | null {
  const [root, first, second, third, ...rest] = path.split("/").filter(Boolean);
  if (root !== "placement" || !first) return null;
  if (!second) return PLACEMENT_PAGES.includes(first) || Object.hasOwn(SECTIONS, first) ? null : "missing";
  if (first === "team" && second === "officers" && third && !rest.length) return UUID.test(third) ? { kind: "officers", id: third } : "missing";
  if (third || NAMED[first]?.includes(second)) return null;
  if (CHOICES[first]) return CHOICES[first].includes(second) ? null : "missing";
  if (RECORDS.includes(first)) return UUID.test(second) ? { kind: first as RecordKind, id: second } : "missing";
  return first === "students-ranking" && !UUID.test(second) ? "missing" : null;
}
