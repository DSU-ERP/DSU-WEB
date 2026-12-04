import { CampusError } from "@/shared/http/errors";
import { adminMetrics } from "@/features/admin/lib/server";
import { MetricsBoard } from "@/features/admin/components/MetricsBoard";
import type { MetricsRange, MetricsSnapshot } from "@/features/admin/lib/metrics";

export const metadata = { title: "Metrics · Admin" };

export default async function AdminMetrics({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).range;
  const range = (["1h", "6h", "24h", "7d"].includes(String(raw)) ? String(raw) : "1h") as MetricsRange;
  let initial: MetricsSnapshot | null = null;
  let error = "";
  try {
    initial = await adminMetrics(range);
  } catch (e) {
    if (!(e instanceof CampusError)) throw e;
    error = e.message;
  }
  return <MetricsBoard initial={initial} initialRange={range} initialError={error} />;
}
