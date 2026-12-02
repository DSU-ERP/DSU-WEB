/**
 * Outgoing email settings shared by FRIDAY and company invitations.
 *
 * Providers like Brevo or Amazon SES log in with one identity and send from
 * another (a verified sender), so the two are separate settings:
 *   SMTP_USER            login (falls back to SMTP_EMAIL)
 *   SMTP_APP_PASSWORD    password or SMTP key
 *   SMTP_FROM            sender address recipients see (falls back to SMTP_EMAIL)
 *   SMTP_FROM_NAME       optional display name, e.g. "DSU Placements"
 * A Gmail-style setup with only SMTP_EMAIL + SMTP_APP_PASSWORD keeps working.
 *
 * On the VPS, SMTP_HOST is the internal mail relay (e.g. "mailrelay"), which
 * holds the provider passwords and fails over from Gmail to Brevo. Traffic to
 * an internal host stays on the private network, so no login or TLS is used.
 */
import { isInternalHost } from "../config/env";

type Env = Record<string, string | undefined>;

const address = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

export type SmtpSettings = {
  transport: {
    host: string; port: number; secure: boolean; requireTLS: boolean; ignoreTLS?: boolean;
    auth?: { user: string; pass: string };
    tls: { rejectUnauthorized: true };
    connectionTimeout: number; greetingTimeout: number; socketTimeout: number;
    disableFileAccess: true; disableUrlAccess: true; logger: false; debug: false;
  };
  from: { name: string; address: string } | string;
  /** Domain for Message-ID headers: the sender's, so replies thread correctly. */
  messageDomain: string;
};

export function smtpSettings(env: Env = process.env): SmtpSettings | null {
  const host = env.SMTP_HOST?.trim();
  const user = (env.SMTP_USER || env.SMTP_EMAIL || "").trim();
  const pass = env.SMTP_APP_PASSWORD || "";
  const sender = (env.SMTP_FROM || env.SMTP_EMAIL || "").trim();
  const internal = !!host && isInternalHost(host);
  if (!host || (!internal && (!user || !pass)) || !address.test(sender)) return null;
  const name = (env.SMTP_FROM_NAME || "").replace(/["<>\r\n]/g, "").trim().slice(0, 80);
  return {
    transport: {
      host,
      port: Number(env.SMTP_PORT || 587),
      secure: !internal && env.SMTP_SECURE === "true",
      requireTLS: !internal,
      ...(internal ? { ignoreTLS: true } : {}),
      ...(user && pass ? { auth: { user, pass } } : {}),
      tls: { rejectUnauthorized: true },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      disableFileAccess: true,
      disableUrlAccess: true,
      logger: false,
      debug: false,
    },
    from: name ? { name, address: sender } : sender,
    messageDomain: sender.split("@")[1],
  };
}
