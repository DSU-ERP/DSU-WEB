// One date format across the platform: dd/mm/yyyy (India time for instants).

const pad = (n: number) => String(n).padStart(2, "0");
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The India (IST) calendar parts of an instant. */
function istParts(date: Date) {
  const ist = new Date(date.getTime() + 5.5 * 3600e3);
  return { y: ist.getUTCFullYear(), m: ist.getUTCMonth() + 1, d: ist.getUTCDate(), h: ist.getUTCHours(), min: ist.getUTCMinutes() };
}

/**
 * dd/mm/yyyy. A plain day ("2026-12-19") is shown as that day; an instant
 * (timestamp or Date) is shown as its day in India. Anything unreadable gives
 * `fallback` (an empty value too).
 */
export function formatDate(value: unknown, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "string") {
    const day = DAY.exec(value.slice(0, 10));
    if (day && value.length === 10) return `${day[3]}/${day[2]}/${day[1]}`;
  }
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return fallback;
  const p = istParts(date);
  return `${pad(p.d)}/${pad(p.m)}/${p.y}`;
}

/** dd/mm/yyyy, h:mm am/pm in India time. */
export function formatDateTime(value: unknown, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return fallback;
  const p = istParts(date);
  const hour = p.h % 12 || 12;
  return `${pad(p.d)}/${pad(p.m)}/${p.y}, ${hour}:${pad(p.min)} ${p.h < 12 ? "am" : "pm"}`;
}

/** "19/12/2026" → "2026-12-19"; null when it is not a real calendar day. */
export function parseDate(text: string): string | null {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(text);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}
