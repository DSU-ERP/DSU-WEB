// Pure validation of a document plan (no server imports, so it is unit-tested).

export const DATASETS = [
  "summary", "branch_status", "package_categories", "package_stats", "highest_packages", "companies_visited",
  "zero_select_companies", "selected_students", "unplaced_eligible", "period_kpis", "period_offers",
  "period_drives", "upcoming_drives", "outreach_pipeline", "outreach_by_officer",
] as const;
type Dataset = (typeof DATASETS)[number];

export type PlannedSection = {
  dataset: Dataset;
  params: { batch?: string; branch?: string; from?: string; to?: string };
  title?: string;
  note?: string;
  chart?: false;
};
export type DocumentPlan = { title: string; subtitle?: string; sections: PlannedSection[] };

const NEEDS: Record<Dataset, ("batch" | "from" | "to")[]> = {
  summary: ["batch"], branch_status: ["batch"], package_categories: ["batch"], package_stats: ["batch"],
  highest_packages: ["batch"], companies_visited: ["batch"], zero_select_companies: ["batch"],
  selected_students: ["batch"], unplaced_eligible: ["batch"], period_kpis: ["from", "to"],
  period_offers: ["from", "to"], period_drives: ["from", "to"], upcoming_drives: ["to"],
  outreach_pipeline: [], outreach_by_officer: [],
};

const text = (v: unknown, max: number) => {
  if (typeof v === "number" && Number.isFinite(v)) v = String(v);
  if (typeof v !== "string") return undefined;
  const t = v.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : undefined;
};
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Validates the planner's JSON. Returns the plan or an error FRIDAY can explain. */
export function readPlan(raw: unknown): { plan: DocumentPlan } | { error: string } {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const title = text(o?.title, 160);
  if (!o || !title) return { error: "The document plan had no title." };
  const list = Array.isArray(o.sections) ? o.sections.slice(0, 12) : [];
  const sections: PlannedSection[] = [];
  for (const value of list) {
    const s = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
    if (!DATASETS.includes(s.dataset as Dataset)) continue;
    const dataset = s.dataset as Dataset;
    const params: PlannedSection["params"] = {};
    const batch = text(s.batch, 4);
    if (batch && /^20\d{2}$/.test(batch)) params.batch = batch;
    const branch = text(s.branch, 60);
    if (branch && (dataset === "selected_students" || dataset === "unplaced_eligible")) params.branch = branch;
    for (const key of ["from", "to"] as const) {
      const day = text(s[key], 10);
      if (day && DAY.test(day)) params[key] = day;
    }
    if (NEEDS[dataset].some((k) => !params[k])) continue; // incomplete section: drop it
    sections.push({
      dataset, params,
      ...(text(s.title, 160) ? { title: text(s.title, 160) } : {}),
      ...(text(s.note, 400) ? { note: text(s.note, 400) } : {}),
      ...(s.chart === false ? { chart: false as const } : {}),
    });
  }
  if (!sections.length) return { error: "The document plan had no usable sections. Ask the officer what the file should contain." };
  const subtitle = text(o.subtitle, 240);
  return { plan: { title, ...(subtitle ? { subtitle } : {}), sections } };
}
