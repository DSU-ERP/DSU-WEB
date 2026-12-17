import { test } from "node:test";
import assert from "node:assert/strict";
import { extractTextToolCalls, safeLength } from "../src/features/assistant/lib/dsml";

// The exact shape DeepSeek returned to an officer as visible text.
const LEAKED = `<｜DSML｜ calls>
<｜DSML｜ invoke name="find_students">
<｜DSML｜ parameter name="gender" string="true">other</｜DSML｜ parameter>
<｜DSML｜ parameter name="batch" string="true">2026</｜DSML｜ parameter>
<｜DSML｜ parameter name="limit" string="false">10</｜DSML｜ parameter>
</｜DSML｜ invoke>
<｜DSML｜ invoke name="query_database">
<｜DSML｜ parameter name="sql" string="true">SELECT usn, name FROM students WHERE cgpa < 2</｜DSML｜ parameter>
</｜DSML｜ invoke>
</｜DSML｜ calls>`;

test("text-form DeepSeek tool calls become real tool calls and are hidden", () => {
  const { text, calls } = extractTextToolCalls("Let me check.\n" + LEAKED);
  assert.equal(text, "Let me check.");
  assert.deepEqual(calls, [
    { name: "find_students", args: JSON.stringify({ gender: "other", batch: "2026", limit: 10 }) },
    { name: "query_database", args: JSON.stringify({ sql: "SELECT usn, name FROM students WHERE cgpa < 2" }) },
  ]);
  assert.deepEqual(extractTextToolCalls("A plain answer."), { text: "A plain answer.", calls: [] });
  // ASCII bars and function_calls wrapper are also recognised.
  const ascii = extractTextToolCalls('<|DSML|function_calls><|DSML|invoke name="list_drives"></|DSML|invoke></|DSML|function_calls>');
  assert.deepEqual(ascii.calls, [{ name: "list_drives", args: "{}" }]);
});

test("streaming holds back text that may be the start of a tool-call block", () => {
  assert.equal(safeLength("Hello there"), 11);
  assert.equal(safeLength("Hello <"), 6);
  assert.equal(safeLength("Hello <｜DS"), 6);
  assert.equal(safeLength("Hello <｜DSML｜ calls> ..."), 6);
  assert.equal(safeLength("a < b"), 5);
});
