/**
 * Which parts of the student portal are switched on.
 *
 * "placement" (the default) offers only placement work: the placement Home,
 * drives and applications, the skills profile (GitHub and LeetCode) and the
 * student's own profile. "full" offers every student feature. The server reads
 * STUDENT_PORTAL_SCOPE; pages, navigation and the /student/api proxy all apply
 * the same rules below, so a switched-off feature is neither shown nor usable.
 */
import type { Platform } from "./skills";

export type StudentScope = "placement" | "full";

export function scopeFrom(value: string | undefined): StudentScope {
  return value === "full" ? "full" : "placement";
}

/** First path segment after /student of every page placement mode serves. */
const PLACEMENT_PAGES = new Set(["dashboard", "placement", "insights", "connections", "settings", "onboarding"]);

/** Redirect target when a page is switched off for this scope, otherwise null. */
export function scopeRedirect(scope: StudentScope, segments: string[]): string | null {
  if (scope === "full" || !segments.length) return null;
  return PLACEMENT_PAGES.has(segments[0]) ? null : "/student/dashboard";
}

/** Top-level backend resources the placement pages use through /student/api. */
const PLACEMENT_RESOURCES = new Set([
  "dashboard",
  "profile",
  "opportunities",
  "placement-record",
  // Answering an offer and uploading its letter.
  "offers",
  "insights",
  // The student's own "email me placement updates" switch.
  "settings",
  "resumes",
  "documents",
  "files",
  "skills",
]);

export function scopeAllowsApi(scope: StudentScope, path: string[]): boolean {
  if (scope === "full") return true;
  if (!PLACEMENT_RESOURCES.has(path[0])) return false;
  // Only GitHub and LeetCode can be linked or changed in placement mode.
  if (path[0] === "skills" && path[1] === "platforms" && path[2]) return PLACEMENT_PLATFORMS.includes(path[2] as Platform);
  return true;
}

/** Coding platforms offered in placement mode. */
export const PLACEMENT_PLATFORMS: readonly Platform[] = ["github", "leetcode"];

export function platformsFor(scope: StudentScope, all: readonly Platform[]): readonly Platform[] {
  return scope === "full" ? all : all.filter((platform) => PLACEMENT_PLATFORMS.includes(platform));
}

/** Navigation entries (by href) shown in placement mode. */
export const PLACEMENT_NAV = new Set(["/student/dashboard", "/student/placement", "/student/insights", "/student/connections", "/student/settings"]);
