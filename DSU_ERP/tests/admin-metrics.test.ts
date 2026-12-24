import test from "node:test";
import assert from "node:assert/strict";
import { formatValue, showsHealth, statGroups, type MetricStat } from "../src/features/admin/lib/metrics";

const stat = (over: Partial<MetricStat>): MetricStat => ({ group: "Email", key: "k", label: "L", unit: "count", value: 1, ...over });

test("headline numbers keep the backend's group order", () => {
  const groups = statGroups([stat({ group: "Online now", key: "a" }), stat({ key: "b" }), stat({ key: "c" })]);
  assert.deepEqual(groups.map((g) => [g.name, g.stats.map((s) => s.key)]), [["Online now", ["a"]], ["Email", ["b", "c"]]]);
});

test("plain counts show their period, limits and missing readings show a health", () => {
  assert.equal(showsHealth(stat({ note: "Since midnight" })), false);
  assert.equal(showsHealth(stat({ warn: 75, bad: 90 })), true);
  assert.equal(showsHealth(stat({ note: "Since midnight", value: null })), true);
  assert.equal(formatValue(798, "count"), "798");
  assert.equal(formatValue(1510820543, "bytes"), "1.4 GB");
});
