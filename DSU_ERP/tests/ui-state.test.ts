import test from "node:test";
import assert from "node:assert/strict";
import { inOrder, latestGuard } from "../src/shared/state/latest";
import { submitRetryDelay } from "../src/features/student/lib/assessment";
import { phaseAfter } from "../src/features/student/lib/interview-phase";
import { assistantService } from "../src/features/student/lib/assistant-status";
import { applyPoll, hideRows, restoreRows, type Hidden } from "../src/shared/notifications/reconcile";
import type { NotificationItem, NotificationList } from "../src/shared/notifications/types";
import { stepReachable } from "../src/features/student/lib/skills";
import { actionAllowed, commonRound, offerDecisions, registrationOpen } from "../src/features/placement/lib/registration-actions";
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

test("in-order apply drops a response that arrives after a newer one was applied", () => {
  const order = inOrder();
  const a = order.issue();
  const b = order.issue();
  assert.equal(order.accept(b), true);
  assert.equal(order.accept(a), false, "older count must not replace a newer one");
  const c = order.issue();
  const d = order.issue();
  assert.equal(order.accept(c), true, "an earlier request that answers first still applies");
  assert.equal(order.accept(d), true);
});

test("test runner: time-up submit retries after 2, 5 and 10 seconds, then hands back to Finish", () => {
  assert.deepEqual([1, 2, 3, 4].map(submitRetryDelay), [2000, 5000, 10000, null]);
  assert.equal(submitRetryDelay(0), null);
});

test("interview phase: a released mic only ends listening", () => {
  assert.equal(phaseAfter("listening", { type: "mic-ended" }), "ready");
  for (const phase of ["evaluating", "finishing", "paused", "speaking", "ready"])
    assert.equal(phaseAfter(phase, { type: "mic-ended" }), phase);
});

test("interview phase: voice off never ends an evaluation, finish or pause", () => {
  assert.equal(phaseAfter("speaking", { type: "voice-off" }), "ready");
  assert.equal(phaseAfter("listening", { type: "voice-off" }), "ready");
  for (const phase of ["evaluating", "finishing", "paused"])
    assert.equal(phaseAfter(phase, { type: "voice-off" }), phase);
});

test("interview phase: a settled submission keeps a security pause and an ongoing finish", () => {
  assert.equal(phaseAfter("evaluating", { type: "answer-settled", paused: false }), "ready");
  assert.equal(phaseAfter("paused", { type: "answer-settled", paused: true }), "paused");
  // The pause began while the answer was being evaluated.
  assert.equal(phaseAfter("evaluating", { type: "answer-settled", paused: true }), "paused");
  assert.equal(phaseAfter("finishing", { type: "answer-settled", paused: false }), "finishing");
  assert.equal(phaseAfter("finishing", { type: "finish-failed", paused: true }), "paused");
  assert.equal(phaseAfter("finishing", { type: "finish-failed", paused: false }), "ready");
});

test("student chat: a malformed assistant status is unavailable, never stuck on checking", () => {
  assert.deepEqual(assistantService({ chatReady: true, researchReady: false }), { state: "ready", researchReady: false });
  assert.equal(assistantService({ chatReady: false }).state, "unconfigured");
  for (const raw of [null, undefined, "ok", {}, { chatReady: "yes" }])
    assert.equal(assistantService(raw).state, "unavailable");
});

const notice = (id: string, at: string): NotificationItem => ({ id, source: "personal", title: id, body: null, href: null, created_at: at } as NotificationItem);
const notices = (rows: NotificationItem[], unread = rows.length): NotificationList => ({ audience: "student", unread, rows });

test("notifications: a failed mark restores only its item, keeping newer poll data and other removals", () => {
  const a = notice("a", "2026-12-01T10:00:00Z"), b = notice("b", "2026-12-02T10:00:00Z"), c = notice("c", "2026-12-03T10:00:00Z");
  let list = notices([c, b, a]);
  list = hideRows(list, new Set(["personal-b"])); // marking b
  list = hideRows(list, new Set(["personal-a"])); // marking a (succeeds)
  const d = notice("d", "2026-12-04T10:00:00Z");
  list = { ...list, rows: [d, ...list.rows], unread: list.unread + 1 }; // newer poll data
  list = restoreRows(list, [b]); // b failed
  assert.deepEqual(list.rows.map((r) => r.id), ["d", "c", "b"]);
  assert.equal(list.unread, 3);
  assert.equal(restoreRows(list, [b]), list, "restoring an item already present changes nothing");
});

test("notifications: a poll cannot resurrect an item whose mark is in flight or stored after the poll began", () => {
  const a = notice("a", "2026-12-01T10:00:00Z"), b = notice("b", "2026-12-02T10:00:00Z");
  const hidden: Hidden = new Map([["personal-a", null], ["personal-b", 4]]);
  // Poll 4 started before b's mark was stored: both stay hidden.
  const early = applyPoll(notices([b, a]), hidden, 4);
  assert.deepEqual(early.list.rows, []);
  assert.equal(early.list.unread, 0);
  assert.deepEqual(early.forget, []);
  // Poll 5 started after b was stored: the server's answer stands for b.
  const late = applyPoll(notices([b, a]), hidden, 5);
  assert.deepEqual(late.list.rows.map((r) => r.id), ["b"]);
  assert.deepEqual(late.forget, ["personal-b"]);
});

test("drive candidates: actions follow the backend registration rules", () => {
  const today = "2026-12-07";
  const open = { status: "ongoing", registration_deadline: "2026-12-10" };
  const cancelled = { status: "cancelled" };
  const reg = (status: string) => ({ registration_id: "r", status, eligible: true });
  // Rounds only while awaiting one.
  assert.equal(actionAllowed("round.record", reg("registered"), open, today), true);
  assert.equal(actionAllowed("round.record", reg("in-progress"), open, today), true);
  for (const s of ["selected", "placed", "rejected", "withdrawn"])
    assert.equal(actionAllowed("round.record", reg(s), open, today), false, s);
  // Offers only for selected.
  assert.equal(actionAllowed("offer.create", reg("selected"), open, today), true);
  assert.equal(actionAllowed("offer.create", reg("placed"), open, today), false);
  assert.equal(actionAllowed("offer.create", reg("selected"), cancelled, today), false);
  // Withdraw from active statuses, also on a cancelled drive; never with an offer (placed).
  for (const s of ["registered", "in-progress", "selected"]) {
    assert.equal(actionAllowed("registration.withdraw", reg(s), open, today), true, s);
    assert.equal(actionAllowed("registration.withdraw", reg(s), cancelled, today), true, s);
  }
  for (const s of ["placed", "rejected", "withdrawn"])
    assert.equal(actionAllowed("registration.withdraw", reg(s), open, today), false, s);
  // Corrections: undo a result where one is recorded and no offer is held; reinstate withdrawn.
  for (const s of ["rejected", "selected", "in-progress"])
    assert.equal(actionAllowed("correct.result", reg(s), open, today), true, s);
  for (const s of ["registered", "placed", "withdrawn"])
    assert.equal(actionAllowed("correct.result", reg(s), open, today), false, s);
  assert.equal(actionAllowed("correct.reinstate", reg("withdrawn"), open, today), true);
  assert.equal(actionAllowed("correct.reinstate", reg("rejected"), open, today), false);
  assert.equal(actionAllowed("correct.reinstate", reg("withdrawn"), cancelled, today), false);
  assert.equal(actionAllowed("round.record", reg("registered"), cancelled, today), false);
  // Registration needs an open drive, eligibility and no registration yet.
  const fresh = { registration_id: null, eligible: true };
  assert.equal(actionAllowed("registration.add", fresh, open, today), true);
  assert.equal(actionAllowed("registration.add", reg("withdrawn"), open, today), false);
  assert.equal(actionAllowed("registration.add", { ...fresh, eligible: false }, open, today), false);
  assert.equal(actionAllowed("registration.add", fresh, { status: "ongoing", registration_deadline: "2026-12-06" }, today), false);
  assert.equal(actionAllowed("interest.record", fresh, { status: "completed" }, today), false);
  assert.equal(registrationOpen({ status: "upcoming", registration_deadline: "2026-12-07" }, today), true, "the deadline day is still open");
});

test("drive candidates: a bulk round needs one common current round; offer decisions by status", () => {
  assert.equal(commonRound([{ current_round: 2 }, { current_round: "2" }]), 2);
  assert.equal(commonRound([{ current_round: 1 }, { current_round: 2 }]), null);
  assert.equal(commonRound([{ current_round: null }]), null);
  assert.deepEqual(offerDecisions("offered"), ["accepted", "declined", "revoked"]);
  assert.deepEqual(offerDecisions("accepted"), ["revoked"]);
  assert.deepEqual(offerDecisions("declined"), []);
  assert.deepEqual(offerDecisions("revoked"), []);
});

test("skills onboarding: the header cannot jump past an incomplete step", () => {
  const done = [true, false, false, false];
  assert.equal(stepReachable(done, 0, 1), true, "back is always allowed");
  assert.equal(stepReachable(done, 1, 0), true, "the first incomplete step is reachable");
  assert.equal(stepReachable(done, 2, 1), false);
  assert.equal(stepReachable(done, 3, 1), false);
  assert.equal(stepReachable([true, true, true, false], 3, 0), true);
});
