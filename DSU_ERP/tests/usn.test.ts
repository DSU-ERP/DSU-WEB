import { test } from "node:test";
import assert from "node:assert/strict";
import { usnFacts } from "../src/features/student/lib/usn";

test("A USN gives the school, graduating batch, year of study and branch", () => {
  assert.deepEqual(usnFacts("ENG23RA0001"), {
    school: "Engineering", graduationYear: "2027", yearOfStudy: "4", branchCode: "RA", specialization: "Robotics and Artificial Intelligence",
  });
  assert.equal(usnFacts("eng24cs0100")?.yearOfStudy, "3");
  assert.equal(usnFacts("ENG25AD0007")?.yearOfStudy, "2");
  assert.equal(usnFacts("ENG26ME0001")?.yearOfStudy, "1");
  assert.equal(usnFacts("ENG22AM0024")?.yearOfStudy, "Graduated");
  assert.equal(usnFacts("ENG22AM0024")?.graduationYear, "2026");
});

test("An unknown branch leaves specialization empty; a malformed USN gives nothing", () => {
  assert.equal(usnFacts("ENG23XX0001")?.specialization, "");
  assert.equal(usnFacts("1DS22CS001"), null);
  assert.equal(usnFacts(""), null);
});
