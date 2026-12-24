// Admin Metrics page: the snapshot the backend returns, and value formatting.

export type MetricUnit = "percent" | "bytes" | "bytesRate" | "rate" | "seconds" | "count" | "updown";
export type MetricsRange = "1h" | "6h" | "24h" | "7d";
export const METRIC_RANGES: { key: MetricsRange; label: string }[] = [
  { key: "1h", label: "1 hour" },
  { key: "6h", label: "6 hours" },
  { key: "24h", label: "24 hours" },
  { key: "7d", label: "7 days" },
];

export type MetricStat = { group: string; key: string; label: string; note?: string; unit: MetricUnit; value: number | null; warn?: number; bad?: number; error?: boolean };
export type MetricSeries = { name: string; points: [number, number | null][] };
export type MetricChart = { section: string; key: string; title: string; unit: MetricUnit; max?: number; series: MetricSeries[]; error?: boolean };
export type MetricsSnapshot = { range: MetricsRange; start: number; end: number; step: number; generatedAt: string; stats: MetricStat[]; charts: MetricChart[] };

export type Health = "ok" | "warn" | "bad" | "unknown";

/** Headline numbers by group, in the order the backend sends them. */
export function statGroups(stats: MetricStat[]): { name: string; stats: MetricStat[] }[] {
  const groups = new Map<string, MetricStat[]>();
  for (const s of stats) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
  return [...groups].map(([name, list]) => ({ name, stats: list }));
}

/** Plain counts (people, emails, bandwidth) show their period; only numbers with a limit show a health. */
export const showsHealth = (s: MetricStat) => s.value === null || !s.note;

/** Health of a headline number from its thresholds (higher is worse). */
export function health(stat: MetricStat): Health {
  if (stat.value === null) return "unknown";
  if (stat.unit === "updown") return stat.value >= 1 ? "ok" : "bad";
  if (stat.bad !== undefined && stat.value >= stat.bad) return "bad";
  if (stat.warn !== undefined && stat.value >= stat.warn) return "warn";
  return "ok";
}

export const HEALTH_LABEL: Record<Health, string> = { ok: "Normal", warn: "High", bad: "Critical", unknown: "No data" };

const BYTES = ["B", "KB", "MB", "GB", "TB"];
function bytes(n: number) {
  let i = 0;
  while (Math.abs(n) >= 1024 && i < BYTES.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${BYTES[i]}`;
}
const trim = (n: number, digits: number) => Number(n.toFixed(digits)).toLocaleString("en-IN");

/** Human text for a value in its unit. */
export function formatValue(value: number | null, unit: MetricUnit): string {
  if (value === null || !Number.isFinite(value)) return "No data";
  switch (unit) {
    case "percent":
      return `${trim(value, value < 10 ? 1 : 0)}%`;
    case "bytes":
      return bytes(value);
    case "bytesRate":
      return `${bytes(value)}/s`;
    case "rate":
      return `${trim(value, value < 10 ? 2 : 1)}/s`;
    case "seconds":
      return value < 1 ? `${Math.round(value * 1000)} ms` : `${trim(value, 2)} s`;
    case "updown":
      return value >= 1 ? "Up" : "Down";
    default:
      return trim(value, value < 10 && !Number.isInteger(value) ? 1 : 0);
  }
}
