import { test } from "node:test";
import assert from "node:assert/strict";
import { driveMonth, selectedCtc } from "../src/features/placement/lib/drive-columns";

test("Drive month shows only the month and year", () => {
  assert.equal(driveMonth("2026-03-14"), "Mar 2026");
  assert.equal(driveMonth("2026-12-01T00:00:00+05:30"), "Dec 2026");
  assert.equal(driveMonth(null), "—");
  assert.equal(driveMonth(""), "—");
});

test("Selected CTC is one figure or a range", () => {
  assert.equal(selectedCtc({ selected_ctc_min: null, selected_ctc_max: null }), "—");
  assert.equal(selectedCtc({ selected_ctc_min: 6.5, selected_ctc_max: 6.5 }), "6.5");
  assert.equal(selectedCtc({ selected_ctc_min: 4, selected_ctc_max: 12 }), "4 – 12");
});
