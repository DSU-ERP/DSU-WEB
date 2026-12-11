/** Today's date in India, so "yesterday" and "this week" resolve correctly. */
export function fridayDateLine(now = new Date()): string {
  const day = new Date(now.getTime() + 330 * 60000);
  const iso = day.toISOString().slice(0, 10);
  const weekday = day.toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" });
  return `Today is ${weekday}, ${iso} (India time).`;
}
