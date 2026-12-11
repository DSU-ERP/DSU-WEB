// Pure helpers shared by the server engine and the browser component.
// Deliberately free of "server-only" so they can be unit tested directly.

export type Usage = {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
};

export type ToolCallFragment = {
  index: number;
  id?: string | undefined;
  function?: { name?: string | undefined; arguments?: string | undefined } | undefined;
};

export type AssembledCall = { id: string; name: string; args: string };

/** Parse a comma-separated provider setting into an ordered, de-duplicated list. */
export function parseProviders(value: string | undefined, fallback: string[]): string[] {
  const list = (value ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const unique = [...new Set(list)];
  return unique.length ? unique : [...fallback];
}

/**
 * Provider routing for a request. Providers are tried in the configured order
 * and nothing outside the list is ever eligible: `only` restricts the set,
 * `order` sets the sequence, and fallbacks to other providers stay disabled.
 * Rebuilt per call so every turn in the tool loop carries the same list.
 */
export function providerRouting(providers: readonly string[]) {
  return {
    order: [...providers],
    only: [...providers],
    allowFallbacks: false as const,
  };
}

/**
 * Streamed tool calls arrive fragmented: the name and the JSON arguments are
 * split across chunks and identified only by index. Concatenate per index in
 * arrival order.
 */
export function assembleToolCalls(
  fragments: Iterable<ToolCallFragment>,
): AssembledCall[] {
  const slots = new Map<number, AssembledCall>();
  for (const f of fragments) {
    const slot = slots.get(f.index) ?? { id: "", name: "", args: "" };
    if (f.id) slot.id = f.id;
    if (f.function?.name) slot.name += f.function.name;
    if (f.function?.arguments) slot.args += f.function.arguments;
    slots.set(f.index, slot);
  }
  // A call without an id or name cannot be answered and is dropped.
  return [...slots.values()].filter((s) => s.id && s.name);
}

/** Parse assembled arguments, rejecting anything that is not a JSON object. */
export function parseToolArguments(
  raw: string,
): { ok: true; args: Record<string, unknown> } | { ok: false } {
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      return { ok: true, args: parsed as Record<string, unknown> };
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

/**
 * Absent usage is unavailable, never zero. A zero would read as a real
 * measurement rather than a missing one.
 */
export function normalizeUsage(u: {
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
}): Usage {
  const n = (v: number | null | undefined) =>
    typeof v === "number" && Number.isFinite(v) ? v : null;
  return {
    promptTokens: n(u.promptTokens),
    completionTokens: n(u.completionTokens),
    totalTokens: n(u.totalTokens),
  };
}

/**
 * Strip Markdown, code blocks and URLs so speech synthesis never reads
 * punctuation or link text aloud.
 */
export function speakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*[#>-]+\s*/gm, "")
    .replace(/\|/g, " ")
    .replace(/[*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split into whole sentences so queued audio plays in order. */
export function sentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]*/g) ?? [text])
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Explain an upstream HTTP failure in words an officer can act on. The raw
 * OpenRouter body carries the real cause in error.metadata; the SDK's class
 * name ("TooManyRequestsResponseError") does not.
 */
export function explainUpstream(
  status: number,
  body: string,
  provider: string,
): string {
  let source = "";
  try {
    const parsed: unknown = JSON.parse(body);
    const meta =
      parsed && typeof parsed === "object"
        ? (parsed as { error?: { metadata?: { limit_source?: unknown } } })
            .error?.metadata
        : undefined;
    if (typeof meta?.limit_source === "string") source = meta.limit_source;
  } catch {
    // Non-JSON bodies (HTML error pages) fall through to the status message.
  }
  switch (status) {
    case 429:
      return source === "upstream_provider_shared_pool"
        ? `The model provider (${provider}) is out of capacity for this model right now. This is a shared limit across all OpenRouter users, not a problem with this account. Try again in a few minutes.`
        : "The model provider is rate-limiting requests. Wait a minute and try again.";
    case 402:
      return "The OpenRouter account has run out of credit. Add credit at openrouter.ai, then try again.";
    case 401:
    case 403:
      return "The OpenRouter key was rejected. Check OPENROUTER_API_KEY on the server.";
    case 404:
      return `The configured provider (${provider}) is not currently serving this model.`;
    case 408:
    case 502:
    case 503:
    case 504:
      return "The model provider did not respond in time. Try again shortly.";
    default:
      return `The model provider request failed with status ${status}.`;
  }
}

/**
 * Recognise an OpenRouter HTTP failure by shape rather than `instanceof`.
 * Bundlers can load the SDK's error classes more than once, and then an
 * instanceof check silently fails and the officer sees a raw class name
 * such as "UnauthorizedResponseError: User not found." instead of an
 * explanation. Every SDK HTTP error carries a numeric statusCode and the raw
 * response body, which is what the explanation actually needs.
 */
export function upstreamFailure(
  error: unknown,
): { status: number; body: string } | null {
  if (!(error instanceof Error)) return null;
  const e = error as Error & { statusCode?: unknown; body?: unknown };
  if (typeof e.statusCode !== "number") return null;
  return { status: e.statusCode, body: typeof e.body === "string" ? e.body : "" };
}

const PROFILE_UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

/** A student profile the server resolved from tool output in this turn. */
export type ProfileLink = { id: string; usn: string; name: string; url: string };

/** At most this many profile buttons are shown under one answer. */
export const MAX_PROFILE_LINKS = 3;

const label = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t && t.length <= max ? t : null;
};

/**
 * Build the profile action for a student id taken from a tool result. The URL
 * is always constructed here from a validated UUID and never taken from model
 * text, so the button can only open the officer's own student profile page.
 */
export function profileLink(input: { id: unknown; usn: unknown; name: unknown }): ProfileLink | null {
  if (typeof input.id !== "string" || !PROFILE_UUID.test(input.id)) return null;
  const id = input.id.toLowerCase();
  const usn = label(input.usn, 50);
  const name = label(input.name, 200);
  if (!usn || !name) return null;
  return { id, usn, name, url: `/placement/students/${id}` };
}

/**
 * Strictly validate a profile_link stream event in the browser. Anything that
 * is not exactly { type, id, usn, name, url } with a UUID id and the matching
 * /placement/students/<id> URL is rejected.
 */
export function parseProfileLink(event: unknown): ProfileLink | null {
  if (!event || typeof event !== "object" || Array.isArray(event)) return null;
  const e = event as Record<string, unknown>;
  if (e.type !== "profile_link") return null;
  const keys = Object.keys(e).sort().join(",");
  if (keys !== "id,name,type,url,usn") return null;
  const link = profileLink({ id: e.id, usn: e.usn, name: e.name });
  if (!link || e.id !== link.id || e.url !== link.url) return null;
  return link;
}

/**
 * An email FRIDAY prepared for the officer: it fills the "Draft email" panel
 * and is never sent by the model. The officer still reviews and confirms it,
 * and the server re-validates the draft and the recipient at that point.
 */
export type EmailSuggestion = { student_id: string; subject: string; body: string };

export function emailSuggestion(input: { student_id: unknown; subject: unknown; body: unknown }): EmailSuggestion | null {
  if (typeof input.student_id !== "string" || !PROFILE_UUID.test(input.student_id)) return null;
  if (typeof input.subject !== "string" || typeof input.body !== "string") return null;
  const subject = input.subject.replace(/\s+/g, " ").trim();
  const body = input.body.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!subject || subject.length > 180 || !body || body.length > 10000) return null;
  return { student_id: input.student_id.toLowerCase(), subject, body };
}

/** Strictly validate an email_draft stream event in the browser. */
export function parseEmailSuggestion(event: unknown): EmailSuggestion | null {
  if (!event || typeof event !== "object" || Array.isArray(event)) return null;
  const e = event as Record<string, unknown>;
  if (e.type !== "email_draft") return null;
  if (Object.keys(e).sort().join(",") !== "body,student_id,subject,type") return null;
  return emailSuggestion({ student_id: e.student_id, subject: e.subject, body: e.body });
}

/** Strictly validate a bulk_email stream event in the browser: just an id. */
export function parseBulkEmail(event: unknown): string | null {
  if (!event || typeof event !== "object" || Array.isArray(event)) return null;
  const e = event as Record<string, unknown>;
  if (e.type !== "bulk_email" || Object.keys(e).sort().join(",") !== "id,type") return null;
  return typeof e.id === "string" && PROFILE_UUID.test(e.id) ? e.id.toLowerCase() : null;
}

/**
 * A file FRIDAY generated for the officer (PDF, PowerPoint or Excel). The
 * download URL is built here from a validated UUID, never taken from model
 * text, so the card can only fetch the officer's own document through the
 * officer-only download route (the backend re-checks ownership).
 */
export const DOCUMENT_FORMATS = ["pdf", "pptx", "xlsx"] as const;
export type DocumentFormat = (typeof DOCUMENT_FORMATS)[number];
export type DocumentLink = {
  id: string;
  title: string;
  format: DocumentFormat;
  filename: string;
  size: number;
  contacts: boolean;
  url: string;
};

export function documentLink(input: {
  id: unknown; title: unknown; format: unknown; filename: unknown; size: unknown; contacts: unknown;
}): DocumentLink | null {
  if (typeof input.id !== "string" || !PROFILE_UUID.test(input.id)) return null;
  if (!DOCUMENT_FORMATS.includes(input.format as DocumentFormat)) return null;
  const title = label(input.title, 200);
  const filename = label(input.filename, 200);
  if (!title || !filename || !filename.toLowerCase().endsWith(`.${input.format}`)) return null;
  if (typeof input.size !== "number" || !Number.isInteger(input.size) || input.size < 1 || input.size > 15728640) return null;
  const id = input.id.toLowerCase();
  return {
    id, title, filename, size: input.size, format: input.format as DocumentFormat,
    contacts: input.contacts === true, url: `/placement/documents/${id}/download`,
  };
}

/** Strictly validate a document stream event in the browser. */
export function parseDocumentLink(event: unknown): DocumentLink | null {
  if (!event || typeof event !== "object" || Array.isArray(event)) return null;
  const e = event as Record<string, unknown>;
  if (e.type !== "document") return null;
  if (Object.keys(e).sort().join(",") !== "contacts,filename,format,id,size,title,type,url") return null;
  const link = documentLink(e as Parameters<typeof documentLink>[0]);
  if (!link || e.id !== link.id || e.url !== link.url) return null;
  return link;
}
