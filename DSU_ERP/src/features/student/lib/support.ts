/** Student support requests: topics, validation and the email sent to the placement inbox. */

export const SUPPORT_TOPICS = [
  "Placement drive or application",
  "Correct my profile details",
  "Skills profile (GitHub or LeetCode)",
  "Documents or resume",
  "Sign-in or account access",
  "Something else",
] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export const SUPPORT_MESSAGE_MIN = 10;
export const SUPPORT_MESSAGE_MAX = 3000;

export type SupportResult = { ok: true } | { ok: false; error: string };

/** Checks and normalises what the student typed. */
export function supportRequest(input: { topic?: unknown; message?: unknown }): { topic: SupportTopic; message: string } | { error: string } {
  const topic = SUPPORT_TOPICS.find((item) => item === input.topic);
  if (!topic) return { error: "Choose what your request is about." };
  const message = typeof input.message === "string" ? input.message.replace(/\r\n?/g, "\n").trim() : "";
  if (message.length < SUPPORT_MESSAGE_MIN) return { error: "Describe what you need in a few words (at least 10 characters)." };
  if (message.length > SUPPORT_MESSAGE_MAX) return { error: `Keep your message under ${SUPPORT_MESSAGE_MAX} characters.` };
  return { topic, message };
}

const oneLine = (value: string) => value.replace(/[\r\n\t]+/g, " ").trim();

/** Plain-text email for the placement inbox. Student identity comes from their account. */
export function supportEmail({
  request,
  student,
  at,
}: {
  request: { topic: SupportTopic; message: string };
  student: { name: string; usn: string; department: string; email: string; phone: string };
  at: Date;
}) {
  const when = at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  return {
    subject: oneLine(`Student support: ${request.topic} - ${student.name} (${student.usn})`).slice(0, 200),
    text: [
      "A student sent a support request from the DSU placement portal.",
      "",
      `Topic: ${request.topic}`,
      `Name: ${oneLine(student.name)}`,
      `USN: ${oneLine(student.usn)}`,
      `Department: ${oneLine(student.department) || "Not recorded"}`,
      `Email: ${oneLine(student.email) || "Not recorded"}`,
      `Phone: ${oneLine(student.phone) || "Not recorded"}`,
      `Sent: ${when} IST`,
      "",
      "Message:",
      request.message,
      "",
      "Reply to this email to answer the student directly.",
    ].join("\n"),
  };
}
