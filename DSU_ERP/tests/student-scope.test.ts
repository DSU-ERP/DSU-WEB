import { test } from "node:test";
import assert from "node:assert/strict";
import { PLACEMENT_NAV, platformsFor, scopeAllowsApi, scopeFrom, scopeRedirect } from "../src/features/student/lib/scope";
import { PLATFORMS } from "../src/features/student/lib/skills";

test("the student portal defaults to placement only; only 'full' turns everything on", () => {
  assert.equal(scopeFrom(undefined), "placement");
  assert.equal(scopeFrom(""), "placement");
  assert.equal(scopeFrom("anything"), "placement");
  assert.equal(scopeFrom("full"), "full");
});

test("placement mode serves only placement pages and redirects the rest to the Home", () => {
  for (const page of [[], ["dashboard"], ["placement"], ["insights"], ["connections"], ["settings"], ["onboarding"]])
    assert.equal(scopeRedirect("placement", page), null, page.join("/"));
  for (const page of [["interview"], ["interview", "abc"], ["ai-mock-test"], ["assessments"], ["readiness"], ["friday"], ["timetable"], ["resume"], ["career-intelligence"], ["observation-haki"]])
    assert.equal(scopeRedirect("placement", page), "/student/dashboard", page.join("/"));
  assert.equal(scopeRedirect("full", ["interview"]), null);
});

test("placement mode proxies only placement resources and GitHub or LeetCode changes", () => {
  for (const path of [["dashboard"], ["profile"], ["opportunities", "x", "apply"], ["placement-record"], ["offers", "x", "respond"], ["offers", "x", "letter"], ["insights"], ["settings", "placement-mail"], ["resumes"], ["documents"], ["files", "x", "link"], ["skills", "profile"], ["skills", "platforms", "github"], ["skills", "platforms", "leetcode", "refresh"]])
    assert.equal(scopeAllowsApi("placement", path), true, path.join("/"));
  for (const path of [["interviews"], ["sessions", "x", "answer"], ["conversations"], ["assessments"], ["readiness"], ["calendar"], ["career"], ["skills", "platforms", "linkedin"], ["skills", "platforms", "kaggle"]])
    assert.equal(scopeAllowsApi("placement", path), false, path.join("/"));
  assert.equal(scopeAllowsApi("full", ["interviews"]), true);
});

test("placement mode shows GitHub and LeetCode only, and only placement navigation", () => {
  assert.deepEqual(platformsFor("placement", PLATFORMS), ["github", "leetcode"]);
  assert.deepEqual(platformsFor("full", PLATFORMS), PLATFORMS);
  assert.deepEqual([...PLACEMENT_NAV].sort(), ["/student/connections", "/student/dashboard", "/student/insights", "/student/placement", "/student/settings"]);
});

test("placement mode greys out the officer Student tools tab", async () => {
  const { placementNav } = await import("../src/features/placement/lib/nav");
  const tools = (studentTools: boolean) =>
    placementNav(false, studentTools).find((s) => s.id === "tools")!.tabs.find((t) => t.href === "/placement/student-tools")!;
  assert.equal(tools(false).disabled, true);
  assert.equal(tools(true).disabled, undefined);
  const previous = process.env.STUDENT_PORTAL_SCOPE;
  try {
    const { studentToolsEnabled } = await import("../src/features/placement/lib/student-tools");
    delete process.env.STUDENT_PORTAL_SCOPE;
    assert.equal(studentToolsEnabled(), false);
    process.env.STUDENT_PORTAL_SCOPE = "full";
    assert.equal(studentToolsEnabled(), true);
  } finally {
    if (previous === undefined) delete process.env.STUDENT_PORTAL_SCOPE;
    else process.env.STUDENT_PORTAL_SCOPE = previous;
  }
});
