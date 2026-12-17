import { test } from "node:test";
import assert from "node:assert/strict";
import { formFor, roundFormProblems, scheduleBody } from "../src/features/placement/lib/rounds";

const form = { date: "2026-12-23", start: "10:00", end: "11:30", mode: "on-campus" as const, venue: "Block A, Room 101", meeting_link: "", instructions: "Bring ID" };

test("A complete on-campus round has no problems and becomes India-time fields", () => {
  assert.deepEqual(roundFormProblems(form, "2026-12-17"), {});
  assert.deepEqual(scheduleBody(form, 2), {
    starts_at: "2026-12-23T10:00", ends_at: "2026-12-23T11:30", mode: "on-campus",
    venue: "Block A, Room 101", meeting_link: "", instructions: "Bring ID", revision: 2,
  });
});

test("Each missing or wrong field is named in plain words", () => {
  const problems = roundFormProblems({ ...form, date: "2026-12-01", end: "09:00", venue: " " }, "2026-12-17");
  assert.equal(problems.date, "The date is in the past.");
  assert.equal(problems.end, "The end time must be after the start time.");
  assert.equal(problems.venue, "Enter the venue, for example the block and room.");
  const online = roundFormProblems({ ...form, mode: "online", meeting_link: "meet.example" }, "2026-12-17");
  assert.equal(online.meeting_link, "Enter the meeting link, starting with https://.");
  assert.equal(online.venue, undefined);
});

test("An online round drops the venue; an existing schedule fills the form", () => {
  const body = scheduleBody({ ...form, mode: "online", meeting_link: " https://meet.example/x " });
  assert.deepEqual([body.venue, body.meeting_link, "revision" in body], ["", "https://meet.example/x", false]);
  const filled = formFor({ id: "s", round_number: 1, starts_local: "2026-12-23T14:00", ends_local: "2026-12-23T15:30", mode: "online", venue: "", meeting_link: "https://m", instructions: "", revision: 3, text: "" });
  assert.deepEqual([filled.date, filled.start, filled.end, filled.mode], ["2026-12-23", "14:00", "15:30", "online"]);
});

import { usnsFrom } from "../src/features/placement/lib/rounds";
test("USNs are read from a pasted sheet, skipping headers, names and phone numbers", () => {
  const sheet = "USN,Name,Phone\neng23cs0001,Asha Rao,9876543210\nENG23CS0002 , Bharath,\nENG23CS0001\n";
  assert.deepEqual(usnsFrom(sheet), ["ENG23CS0001", "ENG23CS0002"]);
  assert.deepEqual(usnsFrom("  \n"), []);
});
