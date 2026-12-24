import { number, type Row } from "./types";
// "2026-03-14" -> "Mar 2026". The month is read from the text, so time zones never shift it.
export function driveMonth(value: unknown) {
  const match = /^(\d{4})-(\d{2})/.exec(String(value ?? ""));
  if (!match) return "—";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[Number(match[2]) - 1] ?? ""} ${match[1]}`.trim();
}
// The CTC offered to the drive's selected students: one figure, or a range when it varies.
export function selectedCtc(r: Row) {
  const low = r.selected_ctc_min, high = r.selected_ctc_max;
  if (low == null || low === "") return "—";
  return Number(low) === Number(high) ? number(low, 2) : `${number(low, 2)} – ${number(high, 2)}`;
}
// A company's drive months, e.g. ["2026-03", "2026-07"] -> "Mar 2026, Jul 2026".
export function driveMonths(value: unknown) {
  const months = Array.isArray(value) ? value.map(driveMonth).filter((m) => m !== "—") : [];
  return months.length ? months.join(", ") : "—";
}
// One figure, or "low – high" when a company's drives differ.
export function range(low: unknown, high: unknown, precision = 2, prefix = "") {
  if (low == null || low === "") return "—";
  const lo = `${prefix}${number(low, precision)}`;
  return high == null || high === "" || Number(low) === Number(high) ? lo : `${lo} – ${prefix}${number(high, precision)}`;
}
// What an offer pays: a yearly package, or the monthly stipend of an internship.
export function offerPay(r: Row) {
  if (r.category !== "internship" && r.employment_type !== "internship") return number(r.package_lpa, 2);
  const stipend = r.stipend ?? r.stipend_monthly;
  return stipend == null ? "Stipend not recorded" : `${range(stipend, stipend, 0, "₹")} / month`;
}
// The latest value of a company's drives and how many others there are: "Data Analyst +2 more".
export function andMore(value: unknown, others: unknown) {
  if (value == null || value === "") return "—";
  return Number(others) > 0 ? `${value} +${number(others)} more` : String(value);
}
