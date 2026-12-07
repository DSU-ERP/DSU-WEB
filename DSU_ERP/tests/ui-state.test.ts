import test from "node:test";
import assert from "node:assert/strict";
import { latestGuard } from "../src/shared/state/latest";
import { interruptStreaming, streamError, UNSAVED_NOTICE } from "../src/features/assistant/lib/turns";
import { confirmFailure } from "../src/features/assistant/lib/email-draft";

test("latest guard drops responses from requests that were overtaken or invalidated", () => {
  const guard = latestGuard();
  const first = guard.next();
  const second = guard.next();
  assert.equal(guard.isCurrent(first), false);
  assert.equal(guard.isCurrent(second), true);
  guard.invalidate();
  assert.equal(guard.isCurrent(second), false);
});

test("FRIDAY: an error after done is an unsaved notice, before done it is fatal", () => {
  assert.deepEqual(streamError(true, "The answer was produced but could not be saved."), { kind: "unsaved", notice: UNSAVED_NOTICE });
  assert.deepEqual(streamError(false, "Model unavailable"), { kind: "fatal", message: "Model unavailable" });
  assert.deepEqual(streamError(false, "  "), { kind: "fatal", message: "The assistant failed." });
});

test("FRIDAY: abandoning a stream marks only streaming turns interrupted", () => {
  const turns = [
    { id: "q", state: "complete" as const },
    { id: "a", state: "streaming" as const },
  ];
  assert.deepEqual(interruptStreaming(turns), [
    { id: "q", state: "complete" },
    { id: "a", state: "interrupted" },
  ]);
  const settled = [{ id: "q", state: "complete" as const }];
  assert.equal(interruptStreaming(settled), settled, "no streaming turn keeps the same array");
});

test("email draft: only failures known to precede the server claim allow another approve", () => {
  assert.equal(confirmFailure(429), "retry");
  assert.equal(confirmFailure(401), "retry");
  assert.equal(confirmFailure(403), "retry");
  // No response (timeout/connection) or a send failure may already have mailed it.
  assert.equal(confirmFailure(0), "spent");
  assert.equal(confirmFailure(400), "spent");
  assert.equal(confirmFailure(500), "spent");
});
