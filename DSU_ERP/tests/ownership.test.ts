import { test } from "node:test";
import assert from "node:assert/strict";
import { activeNav, placementNav } from "../src/features/placement/lib/nav";
import { APPROVAL_STATUS, cohortLabel, eventText } from "../src/features/placement/lib/ownership-types";

test("approvals are under Companies for every officer; the ownership overview is the Chief's", () => {
  const chief = placementNav(false, true, true);
  const standard = placementNav(false, true, false);
  for (const sections of [chief, standard]) {
    const companies = sections.find((s) => s.id === "companies");
    assert.ok(companies?.tabs.some((t) => t.href === "/placement/approvals"));
    assert.equal(activeNav("/placement/approvals/0b6c1f4e-0000-4000-8000-000000000000", sections).section?.id, "companies");
  }
  assert.ok(chief.find((s) => s.id === "team")?.tabs.some((t) => t.href === "/placement/team/ownership"));
  assert.ok(!standard.some((s) => s.id === "team"));
  assert.equal(activeNav("/placement/team/ownership", chief).tab?.href, "/placement/team/ownership");
});

test("ownership history reads as plain sentences", () => {
  assert.equal(eventText({ kind: "acquired", officer: "Asha" }), "Asha acquired the company");
  assert.equal(eventText({ kind: "request_approved", actor: "Asha" }), "Asha approved the request");
  assert.equal(eventText({ kind: "duplicate_blocked", actor: "Ravi" }), "Ravi tried to register it again (blocked)");
  assert.equal(eventText({ kind: "something_new" }), "something new");
  assert.equal(cohortLabel(2026), "2026-27 (2027 batch)");
  assert.equal(cohortLabel(null), "");
  assert.equal(APPROVAL_STATUS.pending, "Waiting for owner");
});
