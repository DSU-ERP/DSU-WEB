import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

// Tests compile to .qa/unit/tests; the app root is three levels up.
const root = join(__dirname, "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) out.push(...sources(path));
    else if (/\.(ts|tsx)$/.test(name)) out.push(path.split(sep).join("/"));
  }
  return out;
}
const all = sources("src");

// The only student mail path is the support request, which always goes to
// the fixed placement inbox and never to an address a student chooses.
const SUPPORT = "src/features/student/lib/support-actions.ts";

test("only placement-officer code and the student support request can send email", () => {
  const senders = all.filter((f) => /from "nodemailer"|smtpSettings\(/.test(read(f)) && !f.endsWith("shared/email/smtp.ts"));
  assert.deepEqual(senders.sort(), [
    "src/app/placement/company-actions.ts",
    "src/features/placement/lib/assistant.ts",
    SUPPORT,
  ]);
});

test("a student support request only reaches the placement inbox", () => {
  const action = read(SUPPORT);
  const sendMail = action.slice(action.indexOf(".sendMail("), action.indexOf("});", action.indexOf(".sendMail(")));
  assert.match(sendMail, /to: process\.env\.SUPPORT_EMAIL\?\.trim\(\) \|\| "erpdsu@gmail\.com"/);
  assert.doesNotMatch(sendMail, /input\.|request\.(to|email)/, "no recipient comes from the form");
  assert.ok(action.indexOf("await Promise.all([userSession(), studentProfile()])") < action.indexOf(".sendMail("), "the student is identified before sending");
  assert.match(action, /if \(!allow\(session\.user\.id\)\)/, "sending is rate limited per student");
});

test("student pages and components have no other path to email", () => {
  const studentFiles = all.filter((f) => (f.startsWith("src/app/student/") || f.startsWith("src/features/student/")) && f !== SUPPORT);
  assert.ok(studentFiles.length > 10, "student sources were found");
  for (const f of studentFiles)
    assert.doesNotMatch(read(f), /assistant-api|EmailDraft|nodemailer|smtpSettings|proposeEmail|confirmEmail|operation:\s*"(draft|confirm)"/, relative(root, f));
});

test("every email action re-checks the placement officer session", () => {
  const lib = read("src/features/placement/lib/assistant.ts");
  for (const fn of ["proposeEmail", "confirmEmail"]) {
    const body = lib.slice(lib.indexOf(`export async function ${fn}(`));
    const firstAwait = body.match(/await [A-Za-z]+\(/)?.[0];
    assert.equal(firstAwait, "await officerSession(", `${fn} checks the officer first`);
  }
  const route = read("src/app/placement/assistant-api/route.ts");
  const post = route.slice(route.indexOf("export async function POST"));
  assert.ok(post.indexOf("await officerSession()") < post.indexOf('operation === "confirm"'), "the API checks the officer before any email operation");
});

test("FRIDAY never claims to send email itself", () => {
  const prompt = read("src/features/assistant/lib/prompt.ts");
  assert.match(prompt, /must never say or imply that you sent/);
  assert.match(prompt, /"Draft email" button/);
});

test("a FRIDAY-prepared email is validated before it can fill the draft panel", async () => {
  const { emailSuggestion, parseEmailSuggestion } = await import("../src/features/assistant/lib/protocol");
  const id = "3F2B8C1E-9A4D-4E21-8B7C-0D5E6F7A8B9C";
  const ok = emailSuggestion({ student_id: id, subject: "  Report to campus\n tomorrow ", body: "Dear Shreyas,\r\n\r\n\r\n\r\nPlease come.\r\n" });
  assert.deepEqual(ok, { student_id: id.toLowerCase(), subject: "Report to campus tomorrow", body: "Dear Shreyas,\n\nPlease come." });
  assert.equal(emailSuggestion({ student_id: "not-a-uuid", subject: "s", body: "b" }), null);
  assert.equal(emailSuggestion({ student_id: id, subject: "x".repeat(181), body: "b" }), null);
  assert.equal(emailSuggestion({ student_id: id, subject: "s", body: " " }), null);
  assert.equal(emailSuggestion({ student_id: id, subject: "s", body: "x".repeat(10001) }), null);
  const event = { type: "email_draft", student_id: id, subject: "Hello", body: "Dear X," };
  assert.ok(parseEmailSuggestion(event));
  assert.equal(parseEmailSuggestion({ ...event, to: "someone@else.com" }), null, "no extra fields such as a recipient");
  assert.equal(parseEmailSuggestion({ ...event, type: "profile_link" }), null);
});

test("prepare_email only fills the panel and cannot target an unopened student", () => {
  const tools = read("src/features/assistant/lib/tools.ts");
  const handler = tools.slice(tools.indexOf('case "prepare_email": {'), tools.indexOf('case "eligibility_rules": {'));
  assert.match(handler, /ctx\.profiles\.some\(/, "student must have been opened in this answer");
  assert.doesNotMatch(handler, /nodemailer|confirmEmail|proposeEmail|placementMutate|backendApi/, "the tool never sends or records anything");
});

test("closing the panel after sending never cancels the sent draft", () => {
  const panel = read("src/features/assistant/components/friday/EmailDraft.tsx");
  const approve = panel.slice(panel.indexOf('operation: "confirm"'), panel.indexOf("Approve and send"));
  assert.match(approve, /setProposal\(undefined\)/, "the used draft is forgotten after a successful send");
  // From the moment it is confirmed the draft is no longer the panel's to cancel.
  const confirm = panel.slice(panel.indexOf("const confirm = "), panel.indexOf('operation: "confirm"'));
  assert.match(confirm, /owned\.current = null;/, "a draft being sent is never cancelled on close or unmount");
  assert.match(panel, /if \(!id \|\| sent\) return;/, "discard is a no-op once the email was sent");
});
