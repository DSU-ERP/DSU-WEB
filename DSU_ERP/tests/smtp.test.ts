import { test } from "node:test";
import assert from "node:assert/strict";
import { smtpSettings } from "../src/shared/email/smtp";

test("Gmail-style setup: one address is both the login and the sender", () => {
  const s = smtpSettings({ SMTP_HOST: "smtp.gmail.com", SMTP_EMAIL: "cell@gmail.com", SMTP_APP_PASSWORD: "app-pw" });
  assert.ok(s);
  assert.equal(s.transport.auth?.user, "cell@gmail.com");
  assert.equal(s.from, "cell@gmail.com");
  assert.equal(s.messageDomain, "gmail.com");
  assert.equal(s.transport.port, 587);
  assert.equal(s.transport.requireTLS, true);
});

test("Brevo-style setup: separate login and verified sender with a display name", () => {
  const s = smtpSettings({
    SMTP_HOST: "smtp-relay.brevo.com", SMTP_USER: "c6107a001@smtp-brevo.com", SMTP_APP_PASSWORD: "xsmtpsib-key",
    SMTP_FROM: "placements@dsu.edu.in", SMTP_FROM_NAME: 'DSU "Placements" <x>', SMTP_EMAIL: "ignored@example.com",
  });
  assert.ok(s);
  assert.equal(s.transport.auth?.user, "c6107a001@smtp-brevo.com");
  assert.deepEqual(s.from, { name: "DSU Placements x", address: "placements@dsu.edu.in" });
  assert.equal(s.messageDomain, "dsu.edu.in");
});

test("email stays off unless host, login, password and a valid sender are all set", () => {
  const full = { SMTP_HOST: "smtp.example.com", SMTP_USER: "u", SMTP_APP_PASSWORD: "p", SMTP_FROM: "a@b.co" };
  assert.ok(smtpSettings(full));
  for (const missing of ["SMTP_HOST", "SMTP_USER", "SMTP_APP_PASSWORD", "SMTP_FROM"] as const)
    assert.equal(smtpSettings({ ...full, [missing]: "" }), null, missing);
  assert.equal(smtpSettings({ ...full, SMTP_FROM: "not an address" }), null);
  assert.equal(smtpSettings({ ...full, SMTP_FROM: "a@b.co\r\nBcc: x@y.z" }), null, "header injection rejected");
});

test("the internal mail relay needs no login and no TLS; public hosts still do", () => {
  const relay = smtpSettings({ SMTP_HOST: "mailrelay", SMTP_PORT: "2525", SMTP_FROM: "erpdsu@gmail.com", SMTP_FROM_NAME: "DSU Placements" });
  assert.ok(relay);
  assert.equal(relay.transport.auth, undefined);
  assert.equal(relay.transport.requireTLS, false);
  assert.equal(relay.transport.ignoreTLS, true);
  assert.equal(relay.transport.port, 2525);
  assert.equal(smtpSettings({ SMTP_HOST: "smtp.gmail.com", SMTP_FROM: "erpdsu@gmail.com" }), null, "public host without login stays off");
  const pub = smtpSettings({ SMTP_HOST: "smtp.gmail.com", SMTP_USER: "u@gmail.com", SMTP_APP_PASSWORD: "p", SMTP_FROM: "u@gmail.com", SMTP_SECURE: "true" });
  assert.equal(pub?.transport.requireTLS, true);
  assert.equal(pub?.transport.secure, true);
});
