import { test } from "node:test";
import assert from "node:assert/strict";
import { driveMonth, driveMonths, offerPay, range, selectedCtc } from "../src/features/placement/lib/drive-columns";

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

test("Company drive months list only months", () => {
  assert.equal(driveMonths(["2026-03", "2026-07"]), "Mar 2026, Jul 2026");
  assert.equal(driveMonths([]), "—");
  assert.equal(driveMonths(null), "—");
});

test("Stipend and package show one figure or a range", () => {
  assert.equal(range(null, null), "—");
  assert.equal(range(8, 8), "8");
  assert.equal(range(6, 12.5), "6 – 12.5");
  assert.equal(range(15000, 25000, 0, "₹"), "₹15,000 – ₹25,000");
});

test("an internship shows its stipend, never its stand-in package", () => {
  assert.equal(offerPay({ category: "dream", package_lpa: "8.50" }), "8.5");
  assert.equal(offerPay({ category: "internship", package_lpa: "3", stipend: "25000" }), "₹25,000 / month");
  assert.equal(offerPay({ employment_type: "internship", package_lpa: "0", stipend_monthly: 40000 }), "₹40,000 / month");
  assert.equal(offerPay({ category: "internship", package_lpa: "0", stipend: null }), "Stipend not recorded");
});
