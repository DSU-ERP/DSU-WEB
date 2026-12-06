import { test } from "node:test";
import assert from "node:assert/strict";
import { activeNav, placementNav } from "../src/features/placement/lib/nav";

test("Placement-Officer (full access) keeps the Insights section", () => {
  const ids = placementNav(false, true, true).map((s) => s.id);
  assert.ok(ids.includes("insights"));
});

test("Placement (standard access) has no Insights section or tabs", () => {
  const sections = placementNav(false, true, false);
  assert.deepEqual(sections.map((s) => s.id), ["home", "drives", "companies", "students", "offers", "tools"]);
  for (const path of ["/placement/insights", "/placement/departments", "/placement/batch"])
    assert.equal(activeNav(path, sections).section, null, path);
});
