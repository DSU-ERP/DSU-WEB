import { test } from "node:test";
import assert from "node:assert/strict";
import { documentLink, parseDocumentLink } from "../src/features/assistant/lib/protocol";
import { fridayDateLine } from "../src/features/assistant/lib/today";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const ok = {
  type: "document", id: ID, title: "Weekly update", format: "pptx", filename: "Weekly-update-2026-12-11.pptx",
  size: 64000, contacts: false, url: `/placement/documents/${ID}/download`,
};

test("document links are built from a validated id, never from model text", () => {
  const link = documentLink({ id: ID.toUpperCase(), title: " Weekly  update ", format: "pdf", filename: "a.pdf", size: 10, contacts: "yes" });
  assert.deepEqual(link, { id: ID, title: "Weekly update", format: "pdf", filename: "a.pdf", size: 10, contacts: false, url: `/placement/documents/${ID}/download` });
  assert.equal(documentLink({ ...link!, id: "../../etc" }), null);
  assert.equal(documentLink({ ...link!, format: "exe" }), null);
  assert.equal(documentLink({ ...link!, filename: "a.exe" }), null);
  assert.equal(documentLink({ ...link!, size: 0 }), null);
  assert.equal(documentLink({ ...link!, size: 16 * 1024 * 1024 }), null);
});

test("parseDocumentLink accepts exactly the server's event shape", () => {
  assert.deepEqual(parseDocumentLink(ok), { id: ID, title: "Weekly update", format: "pptx", filename: ok.filename, size: 64000, contacts: false, url: ok.url });
  const bad = [
    null, [], "document", { ...ok, type: "bulk_email" },
    { ...ok, url: "https://evil.example/x" },
    { ...ok, url: `/placement/documents/${ID}/download?x=1` },
    { ...ok, extra: 1 },
    (({ contacts: _c, ...rest }) => rest)(ok),
    { ...ok, filename: "Weekly.pdf" },
    { ...ok, id: "not-a-uuid", url: "/placement/documents/not-a-uuid/download" },
  ];
  for (const event of bad) assert.equal(parseDocumentLink(event), null, JSON.stringify(event));
});

test("FRIDAY is told today's date in India time", () => {
  // 20:00 UTC on 13 Dec is already Monday 14 Dec in India.
  assert.equal(fridayDateLine(new Date("2026-12-13T20:00:00Z")), "Today is Monday, 2026-12-14 (India time).");
});

test("document plans keep only complete, known sections", async () => {
  const { readPlan } = await import("../src/features/assistant/lib/document-plan");
  const result = readPlan({
    title: "  Weekly   update ", subtitle: null,
    sections: [
      { dataset: "period_kpis", from: "2026-12-07", to: "2026-12-13", batch: null, branch: null, title: null, note: null, chart: null },
      { dataset: "summary", batch: 2026, branch: "CSE", from: null, to: null, title: "Batch", note: null, chart: false },
      { dataset: "branch_status", batch: "26" }, // bad batch: dropped
      { dataset: "period_offers", from: "yesterday", to: "2026-12-13" }, // bad date: dropped
      { dataset: "drop_table" },
      { dataset: "unplaced_eligible", batch: "2026", branch: "ME" },
    ],
  });
  assert.ok("plan" in result);
  assert.deepEqual(result.plan, {
    title: "Weekly update",
    sections: [
      { dataset: "period_kpis", params: { from: "2026-12-07", to: "2026-12-13" } },
      { dataset: "summary", params: { batch: "2026" }, title: "Batch", chart: false },
      { dataset: "unplaced_eligible", params: { batch: "2026", branch: "ME" } },
    ],
  });
  assert.ok("error" in readPlan({ title: "x", sections: [{ dataset: "summary" }] }));
  assert.ok("error" in readPlan(null));
});
