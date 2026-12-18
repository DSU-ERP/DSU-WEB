import { test } from "node:test";
import assert from "node:assert/strict";
import { academicYearFor, validateDrive } from "../src/features/placement/lib/drive-form";

const good = { company_id: "c1", title: "Engineer", package_lpa: "9", batch: "2027", min_cgpa: "6", max_backlogs: "0", rounds: "Aptitude\nInterview" };

test("Academic year follows the passing-out batch", () => {
  assert.equal(academicYearFor("2027"), "2026-27");
  assert.equal(academicYearFor(""), "");
});

test("A complete drive has no problems", () => {
  assert.deepEqual(validateDrive(good), []);
});

test("Every missing or wrong field is named, not just the first", () => {
  const problems = validateDrive({ ...good, company_id: "", title: " ", package_lpa: "", min_cgpa: "11", rounds: "" });
  assert.deepEqual(problems.map((p) => p.field), ["company_id", "title", "package_lpa", "min_cgpa", "rounds"]);
  assert.match(problems.find((p) => p.field === "min_cgpa")!.message, /0 to 10/);
});

test("Dates, branches and links are checked", () => {
  const problems = validateDrive({
    ...good, drive_date: "2027-01-10", registration_deadline: "2027-02-01",
    _branches_mode: "only", original_pdf_url: "drive.pdf", max_backlogs: "1.5",
  });
  assert.deepEqual(problems.map((p) => p.field), ["max_backlogs", "registration_deadline", "branches", "original_pdf_url"]);
  assert.deepEqual(validateDrive({ ...good, _branches_mode: "only", branches: ["CSE"] }), []);
});

test("A new company can be typed instead of chosen", () => {
  const { company_id: _company, ...rest } = good;
  assert.deepEqual(validateDrive({ ...rest, company_name: "Nimbus Labs" }), []);
  assert.deepEqual(validateDrive({ ...rest, company_name: " " }).map((p) => p.field), ["company_id"]);
  assert.deepEqual(validateDrive({ ...rest, company_name: "x".repeat(201) }).map((p) => p.field), ["company_name"]);
});
