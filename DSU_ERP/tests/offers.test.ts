import { test } from "node:test";
import assert from "node:assert/strict";
import { OFFER_STATUS, replyByText } from "../src/features/student/lib/offers";

test("The reply-by line counts the days left and turns urgent near the end", () => {
  assert.deepEqual(replyByText("2026-12-24", "2026-12-17"), { text: "Reply by 24 Dec 2026 (in 7 days)", urgent: false, left: 7 });
  assert.equal(replyByText("2026-12-18", "2026-12-17")?.text, "Reply by 18 Dec 2026 (tomorrow)");
  assert.equal(replyByText("2026-12-18", "2026-12-17")?.urgent, true);
  assert.equal(replyByText("2026-12-17T00:00:00", "2026-12-17")?.text, "Reply by 17 Dec 2026 (today is the last day)");
  assert.equal(replyByText("2026-12-10", "2026-12-17")?.text, "Reply by 10 Dec 2026 (the date has passed)");
  assert.equal(replyByText(null), null, "imported offers have no reply-by date");
});

test("Every offer status has plain words", () => {
  for (const status of ["offered", "accepted", "declined", "revoked", "released", "expired"]) assert.ok(OFFER_STATUS[status]);
  assert.equal(OFFER_STATUS.offered, "Awaiting your reply");
});
