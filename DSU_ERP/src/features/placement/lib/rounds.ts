// Round schedules of a drive, as the officer sees them (placement.round_plan).
export type RoundSchedule = {
  id: string;
  round_number: number;
  starts_local: string; // "YYYY-MM-DDTHH:MM", India time
  ends_local: string;
  mode: "on-campus" | "online";
  venue: string;
  meeting_link: string;
  instructions: string;
  revision: number;
  text: string;
};
export type RoundPlanRow = {
  round: number;
  name: string;
  awaiting: number;
  cleared: number;
  notCleared: number;
  absent: number;
  schedule: RoundSchedule | null;
  /** Marked complete: who passed is recorded and everyone else was not selected. Older backends omit these. */
  completed?: boolean;
  /** Round 1, or the round before is complete: only then can this round be scheduled. */
  previousComplete?: boolean;
  published?: boolean;
  /** Round 1 only: eligible students marked interested but not registered yet. */
  interestedWaiting?: number;
  /** Round 1 only: registered students not yet selected to take it, and those already selected. */
  registeredWaiting?: number;
  registeredSelected?: number;
  /** Round 1 only: eligible students who have not applied. */
  eligibleUnapplied?: number;
};
export type RoundForm = {
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string; // HH:MM
  mode: "on-campus" | "online";
  venue: string;
  meeting_link: string;
  instructions: string;
};

export function formFor(schedule: RoundSchedule | null): RoundForm {
  if (!schedule) return { date: "", start: "10:00", end: "11:00", mode: "on-campus", venue: "", meeting_link: "", instructions: "" };
  return {
    date: schedule.starts_local.slice(0, 10),
    start: schedule.starts_local.slice(11, 16),
    end: schedule.ends_local.slice(11, 16),
    mode: schedule.mode,
    venue: schedule.venue,
    meeting_link: schedule.meeting_link,
    instructions: schedule.instructions,
  };
}

// Field problems in plain words, checked before sending (the server checks again).
export function roundFormProblems(form: RoundForm, today = new Date().toISOString().slice(0, 10)): Partial<Record<keyof RoundForm, string>> {
  const problems: Partial<Record<keyof RoundForm, string>> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) problems.date = "Choose the date of the round.";
  else if (form.date < today) problems.date = "The date is in the past.";
  if (!/^\d{2}:\d{2}$/.test(form.start)) problems.start = "Enter the start time.";
  if (!/^\d{2}:\d{2}$/.test(form.end)) problems.end = "Enter the end time.";
  else if (!problems.start && form.end <= form.start) problems.end = "The end time must be after the start time.";
  if (form.mode === "on-campus" && !form.venue.trim()) problems.venue = "Enter the venue, for example the block and room.";
  if (form.mode === "online" && !/^https:\/\/\S+$/.test(form.meeting_link.trim()))
    problems.meeting_link = "Enter the meeting link, starting with https://.";
  if (form.venue.length > 300) problems.venue = "The venue can be at most 300 characters.";
  if (form.instructions.length > 2000) problems.instructions = "Instructions can be at most 2000 characters.";
  return problems;
}

// The request body for POST /placement/drives/:id/rounds/:round.
export function scheduleBody(form: RoundForm, revision?: number) {
  return {
    starts_at: `${form.date}T${form.start}`,
    ends_at: `${form.date}T${form.end}`,
    mode: form.mode,
    venue: form.mode === "on-campus" ? form.venue.trim() : "",
    meeting_link: form.mode === "online" ? form.meeting_link.trim() : "",
    instructions: form.instructions.trim(),
    ...(revision ? { revision } : {}),
  };
}

// USNs found in a pasted list or a CSV/text file: tokens with both letters and
// digits (so headers, names and phone numbers are skipped), upper-cased, once each.
export function usnsFrom(text: string): string[] {
  const seen = new Set<string>();
  for (const token of text.split(/[^A-Za-z0-9]+/)) {
    if (token.length >= 6 && token.length <= 20 && /[A-Za-z]/.test(token) && /\d/.test(token)) seen.add(token.toUpperCase());
  }
  return [...seen].slice(0, 5000);
}

export type ShortlistMatch = {
  round: number;
  name: string;
  pass: { id: string; usn: string }[];
  rest: { id: string; usn: string }[];
  notAwaiting: { usn: string; status: string; round: number }[];
  unknown: string[];
  applied: boolean;
  completed?: boolean;
  /** Nobody passed the completed round, so the drive was closed. */
  closed?: boolean;
};
