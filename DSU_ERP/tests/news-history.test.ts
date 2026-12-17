import { test } from "node:test";
import assert from "node:assert/strict";
import { recentReports } from "../src/features/placement/lib/news-history";

const now = Date.parse("2026-12-15T10:00:00Z");
const day = (d: number, id: string) => ({ id, finished_at: new Date(now - d * 86_400_000).toISOString() });

test("News lists only the past week of reports", () => {
  const history = [day(0, "today"), day(3, "three"), day(6.9, "six"), day(8, "eight"), day(30, "old")];
  assert.deepEqual(recentReports(history, [], now).map((h) => h.id), ["today", "three", "six"]);
});

test("The latest report and the one on screen stay listed even when older", () => {
  const history = [day(8, "latest"), day(20, "viewing"), day(30, "old")];
  assert.deepEqual(recentReports(history, ["latest", "viewing"], now).map((h) => h.id), ["latest", "viewing"]);
});
