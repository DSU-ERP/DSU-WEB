import "server-only";
import { OpenRouter } from "@openrouter/sdk";
import type { ChatMessages, ChatToolCall } from "@openrouter/sdk/models";
import {
  FRIDAY_MODEL,
  FRIDAY_PROVIDER,
  FRIDAY_PROVIDERS,
  openRouterKey,
} from "./config";
import { FRIDAY_SYSTEM_PROMPT, FRIDAY_VOICE_HINT } from "./prompt";
import { fridayDateLine } from "./today";
import { extractTextToolCalls, safeLength } from "./dsml";
import { FRIDAY_TOOLS, FRIDAY_TOOL_NAMES, createToolContext, runTool, toolLabel } from "./tools";
import { toolErrorCategory, type FridayTrace } from "@/features/admin/lib/officer-trace";
import {
  assembleToolCalls,
  explainUpstream,
  upstreamFailure,
  normalizeUsage,
  parseToolArguments,
  MAX_PROFILE_LINKS,
  providerRouting,
  type ToolCallFragment,
  type Usage,
} from "./protocol";

export const MAX_TOOL_ITERATIONS = 6;
// A complete academic/admission/contact profile needs room for every field.
// This is a ceiling; the prompt still keeps narrow answers concise.
const MAX_OUTPUT_TOKENS = 4096;
const FINAL_FALLBACK =
  "I could not complete the lookups for this question. Please ask it again, or ask for a narrower result.";

export type { Usage };

/** Stream protocol. The browser never receives reasoning or raw tool payloads. */
export type FridayEvent =
  | { type: "status"; state: FridayState }
  | { type: "text_delta"; text: string }
  | {
      type: "tool_status";
      label: string;
      state: "running" | "done" | "failed";
    }
  | { type: "usage"; usage: Usage }
  // A student profile resolved by a tool in this turn. The URL is built by
  // the server from a validated UUID, never from model text.
  | { type: "profile_link"; id: string; usn: string; name: string; url: string }
  // An email the officer asked FRIDAY to prepare; it only fills the panel.
  | { type: "email_draft"; student_id: string; subject: string; body: string }
  // A bulk email draft (or one still sending) to show as a panel. Only the
  // id travels; the panel loads the campaign from the server.
  | { type: "bulk_email"; id: string }
  // A generated PDF/PowerPoint/Excel file. The URL is built from a validated id.
  | { type: "document"; id: string; title: string; format: string; filename: string; size: number; contacts: boolean; url: string }
  | { type: "done"; text: string }
  | { type: "error"; message: string; recoverable: boolean };

export type FridayState =
  | "preparing"
  | "retrieving"
  | "responding"
  | "stopped";

export class FridayConfigError extends Error {}

function client(): OpenRouter {
  const apiKey = openRouterKey();
  if (!apiKey)
    throw new FridayConfigError(
      "The assistant is not configured. Set OPENROUTER_API_KEY on the server to enable F.R.I.D.A.Y.",
    );
  return new OpenRouter({ apiKey });
}



/**
 * Runs one assistant turn: streams text, executes any requested tools, feeds
 * results back, and repeats up to MAX_TOOL_ITERATIONS before answering.
 */
export async function* runFriday(opts: {
  history: Array<{ role: "user" | "assistant"; content: string }>;
  message: string;
  spoken: boolean;
  signal: AbortSignal;
  // Agent workflow trace (Admin portal). Records each model round and tool
  // call as it really runs; never prompts, arguments or results.
  trace?: FridayTrace;
}): AsyncGenerator<FridayEvent> {
  const trace = opts.trace;
  const or = client();

  const messages: ChatMessages[] = [
    { role: "system", content: `${FRIDAY_SYSTEM_PROMPT}\n\n${fridayDateLine()}` },
    ...(opts.spoken
      ? [{ role: "system" as const, content: FRIDAY_VOICE_HINT }]
      : []),
    ...opts.history.map((m) => ({ role: m.role, content: m.content })),
    { role: "user" as const, content: opts.message },
  ];

  let answer = "";
  let usage: Usage | null = null;
  // Ids returned by tools in this request and the profiles they resolved.
  const tools = createToolContext();
  let linked = 0;
  let drafted = 0;
  let bulked = 0;
  let documented = 0;

  for (let iteration = 0; iteration <= MAX_TOOL_ITERATIONS; iteration++) {
    if (opts.signal.aborted) {
      yield { type: "status", state: "stopped" };
      return;
    }

    yield {
      type: "status",
      state: iteration === 0 ? "preparing" : "responding",
    };

    const round = iteration + 1;
    const model = trace?.open("model.call", "model", `Model call ${round}`);
    let response: Awaited<ReturnType<typeof or.chat.send>>;
    try {
      response = await or.chat.send(
      {
        chatRequest: {
          model: FRIDAY_MODEL,
          messages,
          stream: true,
          provider: providerRouting(FRIDAY_PROVIDERS),
          tools: iteration < MAX_TOOL_ITERATIONS ? [...FRIDAY_TOOLS] : undefined,
          toolChoice: iteration < MAX_TOOL_ITERATIONS ? "auto" : "none",
          maxTokens: MAX_OUTPUT_TOKENS,
          temperature: 0.3,
        },
      },
      { signal: opts.signal },
      );
    } catch (error) {
      model?.end("failed", { iteration: round }, opts.signal.aborted ? "cancelled" : "model_provider");
      throw error;
    }

    if (!(Symbol.asyncIterator in response)) {
      model?.end("failed", { iteration: round }, "model_provider");
      yield {
        type: "error",
        message: "The model provider returned a non-streaming response.",
        recoverable: true,
      };
      return;
    }
    const stream = response;

    const fragments: ToolCallFragment[] = [];
    let finish: string | null = null;
    let produced = false;
    // Characters of this round's text already streamed. Text that may be the
    // start of a text-form tool call is held back until it can be checked.
    let emitted = 0;

    for await (const chunk of stream) {
      if (opts.signal.aborted) break;

      if (chunk.error) {
        model?.end("failed", { iteration: round }, "model_provider");
        yield {
          type: "error",
          message: chunk.error.message || "The model provider returned an error.",
          recoverable: true,
        };
        return;
      }

      const choice = chunk.choices?.[0];
      if (choice?.finishReason) finish = choice.finishReason;

      const delta = choice?.delta;
      if (delta?.content) {
        if (!produced) {
          produced = true;
          yield { type: "status", state: "responding" };
        }
        answer += delta.content;
        const safe = safeLength(answer);
        if (safe > emitted) {
          yield { type: "text_delta", text: answer.slice(emitted, safe) };
          emitted = safe;
        }
      }
      // delta.reasoning is deliberately ignored: internal reasoning is never
      // streamed, spoken or stored.

      // Arguments arrive fragmented across chunks, keyed by index.
      for (const call of delta?.toolCalls ?? []) fragments.push(call);

      if (chunk.usage) usage = normalizeUsage(chunk.usage);
    }

    if (opts.signal.aborted) {
      model?.end("failed", { iteration: round }, "cancelled");
      yield { type: "status", state: "stopped" };
      return;
    }

    let assembled = assembleToolCalls(fragments);
    // A tool call written as text markup instead of a structured call.
    const fromText = extractTextToolCalls(answer);
    if (fromText.text !== answer) {
      answer = fromText.text;
      // On the last round tools are off, so markup there is never run.
      if (!assembled.length && iteration < MAX_TOOL_ITERATIONS)
        assembled = fromText.calls.map((c, i) => ({ id: `text_call_${round}_${i}`, name: c.name, args: c.args }));
      if (!assembled.length && !answer.trim()) {
        if (iteration < MAX_TOOL_ITERATIONS) {
          model?.end("failed", { iteration: round }, "model_provider");
          yield { type: "error", message: "The assistant's reply could not be read. Please ask again.", recoverable: true };
          return;
        }
        answer = FINAL_FALLBACK;
      }
    }
    if (!assembled.length && emitted < answer.length) {
      yield { type: "text_delta", text: answer.slice(emitted) };
      emitted = answer.length;
    }
    model?.end("completed", {
      iteration: round,
      toolCalls: assembled.length,
      decision: assembled.length ? "call_tools" : "answer",
      ...(finish ? { reason: finish } : {}),
      ...(typeof usage?.promptTokens === "number" ? { tokensIn: usage.promptTokens } : {}),
      ...(typeof usage?.completionTokens === "number" ? { tokensOut: usage.completionTokens } : {}),
    });
    if (!assembled.length) {
      if (usage) yield { type: "usage", usage };
      if (!answer.trim() && finish === "length") {
        yield {
          type: "error",
          message: "The reply was cut off before any text arrived. Try a narrower question.",
          recoverable: true,
        };
        return;
      }
      yield { type: "done", text: answer };
      return;
    }

    // Replay the assistant's tool request, then append each result.
    const calls: ChatToolCall[] = assembled.map((slot) => ({
      id: slot.id,
      type: "function" as const,
      function: { name: slot.name, arguments: slot.args || "{}" },
    }));

    messages.push({
      role: "assistant",
      content: answer || null,
      toolCalls: calls,
    });

    yield { type: "status", state: "retrieving" };
    const toolRound = trace?.open("tools", "tool", `Tool round ${round}`);

    for (const call of calls) {
      if (opts.signal.aborted) {
        yield { type: "status", state: "stopped" };
        return;
      }
      const label = toolLabel(call.function.name);
      yield { type: "tool_status", label, state: "running" };
      const known = FRIDAY_TOOL_NAMES.includes(call.function.name) || call.function.name.startsWith("competency_");
      const toolStep = trace?.open(known ? `tool:${call.function.name}` : "tool:unknown", "tool", label, toolRound?.seq);

      const parsed = parseToolArguments(call.function.arguments);
      const result = parsed.ok
        ? await runTool(call.function.name, parsed.args, tools)
        : ({ ok: false, error: "The tool arguments were not valid JSON." } as const);
      toolStep?.end(result.ok ? "completed" : "failed", { tool: known ? call.function.name.slice(0, 60) : "unknown", iteration: round },
        result.ok ? undefined : toolErrorCategory(result.error));

      while (linked < tools.profiles.length && linked < MAX_PROFILE_LINKS) {
        const p = tools.profiles[linked++];
        yield { type: "profile_link", id: p.id, usn: p.usn, name: p.name, url: p.url };
      }
      while (drafted < tools.emails.length) {
        const e = tools.emails[drafted++];
        yield { type: "email_draft", student_id: e.student_id, subject: e.subject, body: e.body };
      }
      while (bulked < tools.bulk.length) yield { type: "bulk_email", id: tools.bulk[bulked++] };
      while (documented < tools.documents.length) {
        const d = tools.documents[documented++];
        yield { type: "document", id: d.id, title: d.title, format: d.format, filename: d.filename, size: d.size, contacts: d.contacts, url: d.url };
      }

      yield {
        type: "tool_status",
        label,
        state: result.ok ? "done" : "failed",
      };

      messages.push({
        role: "tool",
        toolCallId: call.id,
        content: JSON.stringify(
          result.ok ? result.data : { error: result.error },
        ).slice(0, 24000),
      });
    }

    toolRound?.end("completed", { count: calls.length, iteration: round });
    trace?.flush();
    // Text produced before a tool call is scaffolding, not the final answer.
    answer = "";
  }

  trace?.record("loop.limit", "guard", "Tool round limit reached", "failed", { count: MAX_TOOL_ITERATIONS }, "loop_limit");
  yield {
    type: "error",
    message:
      "The assistant needed more lookups than allowed for one question. Ask for a narrower result.",
    recoverable: true,
  };
}

/**
 * Turn an upstream failure into something the officer can act on. The real
 * provider message is preserved, with anything resembling a credential
 * stripped so a misconfigured key can never be echoed back to the browser.
 */
export function describeError(error: unknown): string {
  if (error instanceof FridayConfigError) return error.message;
  if (error instanceof Error && error.name === "AbortError")
    return "Generation stopped.";
  const upstream = upstreamFailure(error);
  if (upstream)
    return explainUpstream(upstream.status, upstream.body, FRIDAY_PROVIDER);
  const raw =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : "Unknown upstream failure.";
  const scrubbed = raw
    .replace(/sk-or-v1-[A-Za-z0-9_-]+/g, "[redacted key]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .slice(0, 400);
  return `The model provider request failed. ${scrubbed}`;
}

/**
 * Minimal live call used by the configuration check. Deliberately tiny: no
 * tools, few tokens, same pinned model and provider as a real request, so a
 * failure here isolates credentials and routing from the rest of the feature.
 */
export async function probeModel(): Promise<
  | { ok: true; model: string; provider: string; reply: string }
  | { ok: false; model: string; provider: string; error: string }
> {
  try {
    const or = client();
    const response = await or.chat.send(
      {
        chatRequest: {
          model: FRIDAY_MODEL,
          messages: [{ role: "user", content: "Reply with the single word: ready" }],
          stream: false,
          provider: providerRouting(FRIDAY_PROVIDERS),
          maxTokens: 16,
        },
      },
      { signal: AbortSignal.timeout(30000) },
    );
    if (Symbol.asyncIterator in response)
      return {
        ok: false,
        model: FRIDAY_MODEL,
        provider: FRIDAY_PROVIDER,
        error: "Expected a single response but the provider streamed one.",
      };
    const reply = response.choices?.[0]?.message?.content;
    return {
      ok: true,
      model: FRIDAY_MODEL,
      provider: FRIDAY_PROVIDER,
      reply: typeof reply === "string" ? reply.trim().slice(0, 120) : "(empty)",
    };
  } catch (error) {
    return {
      ok: false,
      model: FRIDAY_MODEL,
      provider: FRIDAY_PROVIDER,
      error: describeError(error),
    };
  }
}
