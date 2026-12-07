// DeepSeek models sometimes write tool calls as text in their own markup
// ("<｜DSML｜function_calls> <｜DSML｜invoke name=…> <｜DSML｜parameter …>")
// instead of returning structured tool calls. FRIDAY holds such text back from
// the stream and turns it into real tool calls, so the officer never sees it.

const BAR = "[｜|]";
const MARKER = /<[｜|]\s*DSML\s*[｜|]/;
const INVOKE = new RegExp(
  `<${BAR}\\s*DSML\\s*${BAR}\\s*invoke\\s+name\\s*=\\s*"([^"]+)"\\s*>([\\s\\S]*?)</${BAR}\\s*DSML\\s*${BAR}\\s*invoke\\s*>`,
  "g",
);
const PARAMETER = new RegExp(
  `<${BAR}\\s*DSML\\s*${BAR}\\s*parameter\\s+name\\s*=\\s*"([^"]+)"(?:\\s+string\\s*=\\s*"(true|false)")?\\s*>([\\s\\S]*?)</${BAR}\\s*DSML\\s*${BAR}\\s*parameter\\s*>`,
  "g",
);
// The longest prefix of "<｜DSML｜" that may still be arriving at the end of a chunk.
const OPENERS = ["<｜DSML｜", "<|DSML|"];

export type TextToolCall = { name: string; args: string };

/** Characters of `text` that are safe to stream now (no markup can start in them). */
export function safeLength(text: string): number {
  const found = text.search(MARKER);
  if (found >= 0) return found;
  for (let keep = Math.min(text.length, 8); keep > 0; keep--) {
    const tail = text.slice(-keep);
    if (OPENERS.some((o) => o.startsWith(tail))) return text.length - keep;
  }
  return text.length;
}

function value(raw: string, isString: string | undefined): unknown {
  const text = raw.trim();
  if (isString === "true") return raw;
  try {
    return JSON.parse(text);
  } catch {
    return raw;
  }
}

/** Splits markup tool calls out of the model's text. */
export function extractTextToolCalls(text: string): { text: string; calls: TextToolCall[] } {
  const start = text.search(MARKER);
  if (start < 0) return { text, calls: [] };
  const calls: TextToolCall[] = [];
  for (const invoke of text.slice(start).matchAll(INVOKE)) {
    const args: Record<string, unknown> = {};
    for (const p of invoke[2].matchAll(PARAMETER)) args[p[1]] = value(p[3], p[2]);
    calls.push({ name: invoke[1].trim(), args: JSON.stringify(args) });
  }
  return { text: text.slice(0, start).trimEnd(), calls };
}
