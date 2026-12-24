import { test } from "node:test";
import assert from "node:assert/strict";
import { driveStatus, driveStatusLabel } from "../src/features/placement/lib/drive-status";
import { andMore } from "../src/features/placement/lib/drive-columns";
import { actionAllowed, registrationOpen } from "../src/features/placement/lib/registration-actions";
import { fieldLabel, studentDetails } from "../src/features/placement/lib/student-details";

test("officers see one of four drive statuses, and a hold only while a drive runs", () => {
  const held = "2026-12-23T10:00:00Z";
  assert.equal(driveStatus({ status: "upcoming" }), "in-progress");
  assert.equal(driveStatus({ status: "ongoing" }), "in-progress");
  assert.equal(driveStatus({ status: "ongoing", held_at: held }), "on-hold");
  assert.equal(driveStatus({ status: "completed", held_at: held }), "completed");
  assert.equal(driveStatus({ status: "cancelled" }), "cancelled");
  assert.equal(driveStatus({}), null);
  assert.equal(driveStatusLabel({ status: "upcoming" }), "In progress");
  assert.equal(driveStatusLabel("on-hold"), "On hold");
  assert.equal(driveStatusLabel(undefined), "—");
});

test("a drive on hold offers no registration or round result; withdrawing stays possible", () => {
  const drive = { status: "ongoing", held_at: "2026-12-23T10:00:00Z" };
  assert.equal(registrationOpen(drive, "2026-12-23"), false);
  assert.equal(actionAllowed("registration.add", { eligible: true }, drive, "2026-12-23"), false);
  assert.equal(actionAllowed("round.record", { registration_id: "r", status: "registered" }, drive, "2026-12-23"), false);
  assert.equal(actionAllowed("registration.withdraw", { registration_id: "r", status: "registered" }, drive, "2026-12-23"), true);
  assert.equal(actionAllowed("round.record", { registration_id: "r", status: "registered" }, { status: "ongoing", held_at: null }, "2026-12-23"), true);
});

test("a company's row names its latest value and counts the others", () => {
  assert.equal(andMore("Data Analyst", 2), "Data Analyst +2 more");
  assert.equal(andMore("Data Analyst", 0), "Data Analyst");
  assert.equal(andMore(null, 3), "—");
});

test("a student's page starts with name, USN and phone, and leaves nothing recorded out", () => {
  const { personal, academic } = studentDetails({
    name: "Synthetic One", usn: "SYN-1", department: "CSE", batch: "2027", cgpa: "8.1", sgpa: null, eligible: true,
    contact: { email: "s@x.invalid", phoneStudent1: "0000000000", bloodGroup: "O+" },
    profile: { id: "x", source_hash: "h", full_name: "Synthetic One", course_short_name: "BTech", current_semester: "7" },
    academic: { student_id: "x", cgpa: 8.1, current_backlog: 0, total_backlog: 1, attendance: 91 },
  });
  assert.deepEqual(personal.slice(0, 3), [["Full name", "Synthetic One"], ["USN", "SYN-1"], ["Phone", "0000000000"]]);
  assert.deepEqual(personal.find(([k]) => k === "Blood group"), ["Blood group", "O+"], "unknown fields are still shown");
  const facts = Object.fromEntries(academic);
  assert.equal(facts["Current backlogs"], 0);
  assert.equal(facts["Attendance %"], 91);
  assert.equal(facts["Course"], "BTech");
  for (const [key, value] of [...personal, ...academic]) assert.ok(!/hash|^id$/i.test(key) && value !== "h", key);
  assert.equal(fieldLabel("motherTongueLanguageName"), "Mother tongue language name");
});
