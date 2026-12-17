import { test } from "node:test";
import assert from "node:assert/strict";
import { SUPPORT_TOPICS, supportEmail, supportRequest } from "../src/features/student/lib/support";

test("a support request needs a known topic and a real message", () => {
  assert.deepEqual(supportRequest({ topic: "nope", message: "Please help me with this" }), { error: "Choose what your request is about." });
  assert.deepEqual(supportRequest({ topic: SUPPORT_TOPICS[0], message: "   " }), { error: "Type your query." });
  assert.deepEqual(supportRequest({ topic: SUPPORT_TOPICS[0], message: " hi " }), { topic: SUPPORT_TOPICS[0], message: "hi" });
  assert.ok("error" in supportRequest({ topic: SUPPORT_TOPICS[0], message: "x".repeat(3001) }));
  assert.ok("error" in supportRequest({ topic: SUPPORT_TOPICS[0], message: 42 }));
  assert.deepEqual(supportRequest({ topic: SUPPORT_TOPICS[1], message: "  My phone number is wrong\r\nplease fix  " }), {
    topic: SUPPORT_TOPICS[1],
    message: "My phone number is wrong\nplease fix",
  });
});

test("the support email names the student from their account and cannot be header-injected", () => {
  const mail = supportEmail({
    request: { topic: SUPPORT_TOPICS[0], message: "I cannot register for the drive." },
    student: { name: "Asha\r\nBcc: someone@example.com", usn: "ENG22CS0001", department: "", email: "asha@example.edu", phone: "" },
    at: new Date("2026-12-03T06:30:00Z"),
  });
  assert.doesNotMatch(mail.subject, /[\r\n]/);
  assert.match(mail.subject, /^Student support: Placement drive or application - Asha Bcc: someone@example\.com \(ENG22CS0001\)$/);
  assert.match(mail.text, /USN: ENG22CS0001/);
  assert.match(mail.text, /Department: Not recorded/);
  assert.match(mail.text, /Email: asha@example\.edu/);
  assert.match(mail.text, /Sent: .*12:00.*IST/i);
  assert.match(mail.text, /Message:\nI cannot register for the drive\./);
});
