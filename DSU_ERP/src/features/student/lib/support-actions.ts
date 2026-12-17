"use server";
import nodemailer from "nodemailer";
import { smtpSettings } from "@/shared/email/smtp";
import { userSession } from "@/shared/auth/session";
import { studentProfile } from "./server";
import { supportEmail, supportRequest, type SupportResult } from "./support";

// At most this many requests per student per hour, so the inbox cannot be
// flooded. The website runs as one process, so memory is enough.
const LIMIT = 5;
const WINDOW_MS = 60 * 60 * 1000;
const sent = new Map<string, number[]>();

/** One log line per request outcome, without personal details. */
function log(outcome: string, detail?: unknown) {
  const reason = detail instanceof Error ? `${detail.name}: ${detail.message}`.slice(0, 300) : detail === undefined ? undefined : String(detail).slice(0, 300);
  console.warn(JSON.stringify({ event: "student_support_request", outcome, ...(reason ? { reason } : {}) }));
}

function allow(userId: string, now = Date.now()) {
  const recent = (sent.get(userId) || []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  sent.set(userId, recent);
  return true;
}

/**
 * Sends a student's support request to the placement inbox (SUPPORT_EMAIL,
 * default erpdsu@gmail.com). Who is asking comes from the signed-in student
 * account, never from the form, and replies go to the student's own email.
 */
export async function sendSupportRequest(input: { topic: string; message: string }): Promise<SupportResult> {
  const request = supportRequest(input);
  if ("error" in request) { log("invalid"); return { ok: false, error: request.error }; }
  let session, profile;
  try {
    [session, profile] = await Promise.all([userSession(), studentProfile()]);
  } catch (error) {
    log("no_session", error);
    return { ok: false, error: "Your session expired. Sign in again and resend." };
  }
  const smtp = smtpSettings();
  if (!smtp) log("mail_not_configured");
  if (!smtp) return { ok: false, error: "Support email is not available right now. Contact the placement office directly." };
  if (!allow(session.user.id)) {
    log("rate_limited");
    return { ok: false, error: `You can send ${LIMIT} support requests an hour. Please wait before sending another.` };
  }
  const mail = supportEmail({
    request,
    student: {
      name: profile.official.full_name,
      usn: profile.official.enrollment_no,
      department: profile.official.department_name || "",
      email: session.user.email || "",
      phone: typeof profile.details?.phone === "string" ? profile.details.phone : "",
    },
    at: new Date(),
  });
  try {
    const info = await nodemailer.createTransport(smtp.transport).sendMail({
      from: smtp.from,
      to: process.env.SUPPORT_EMAIL?.trim() || "erpdsu@gmail.com",
      ...(session.user.email ? { replyTo: session.user.email } : {}),
      subject: mail.subject,
      text: mail.text,
    });
    if (!info.accepted?.length) throw new Error("not accepted");
  } catch (error) {
    log("send_failed", error);
    // A failed send does not use up the student's allowance.
    sent.get(session.user.id)?.pop();
    return { ok: false, error: "Your request could not be sent. Please try again in a few minutes." };
  }
  log("sent");
  return { ok: true };
}
