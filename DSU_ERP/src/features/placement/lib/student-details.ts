import type { Json, Row } from "./types";

type Entry = [label: string, value: Json];
const blank = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length);

// Records an officer does not need on a profile: internal ids and import bookkeeping.
const INTERNAL = new Set([
  "id", "student_id", "source_hash", "created_at", "updated_at", "sheet_synced_at", "display_no",
  // Shown in the heading, or the same fact under another name.
  "full_name", "enrollment_no", "course_name", "department_name", "source_batch", "current_batch",
]);

const PERSONAL: [string, string][] = [
  ["phoneStudent1", "Phone"],
  ["whatsappNo", "WhatsApp"],
  ["email", "Email"],
  ["gender", "Gender"],
  ["fatherName", "Father's name"],
  ["fatherMobile", "Father's mobile"],
  ["motherName", "Mother's name"],
  ["motherMobile", "Mother's mobile"],
  ["presentCity", "City"],
  ["presentDistrictName", "District"],
  ["presentStateName", "State"],
  ["presentCountryName", "Country"],
  ["region", "Region"],
  ["motherTongueLanguageName", "Mother tongue"],
];
const COURSE: [string, string][] = [
  ["course_short_name", "Course"],
  ["department_short_name", "Branch code"],
  ["current_semester", "Current semester"],
  ["exam_semester", "Exam semester"],
  ["current_division", "Division"],
  ["admission_academic_year", "Admission year (academic)"],
  ["admission_year", "Admission year"],
  ["admission_type", "Admission type"],
  ["admission_quota", "Admission quota"],
  ["status", "Status"],
];
const MARKS: [string, string][] = [
  ["percentage", "Percentage"],
  ["attendance", "Attendance %"],
  ["achievements", "Achievements"],
];

/** "motherTongueLanguageName" or "current_batch" as words, for fields without a set label. */
export const fieldLabel = (key: string) =>
  key.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`).replace(/^./, (c) => c.toUpperCase());

/** The known fields in order, then anything else recorded, so nothing in the database is left out. */
function entries(source: unknown, known: [string, string][], skip: Set<string> = INTERNAL): Entry[] {
  const row = (source && typeof source === "object" ? source : {}) as Row;
  const named = new Set(known.map(([key]) => key));
  return [
    ...known.map(([key, label]): Entry => [label, row[key] ?? null]),
    ...Object.entries(row)
      .filter(([key, value]) => !named.has(key) && !skip.has(key) && !blank(value))
      .map(([key, value]): Entry => [fieldLabel(key), value]),
  ];
}

/** Everything recorded about a student, in reading order. Fees are never sent by the backend. */
export function studentDetails(student: Row): { personal: Entry[]; academic: Entry[] } {
  const profile = (student.profile ?? {}) as Row;
  const academic = (student.academic ?? {}) as Row;
  return {
    personal: [["Full name", student.name ?? null], ["USN", student.usn ?? null], ...entries(student.contact, PERSONAL)],
    academic: [
      ["Course name", profile.course_name ?? null],
      ["Branch", profile.department_name ?? student.department ?? null],
      ["Passing-out batch", profile.source_batch ?? student.batch ?? null],
      ["CGPA", student.cgpa ?? null],
      ["SGPA", student.sgpa ?? null],
      ["Current backlogs", academic.current_backlog ?? null],
      ["Total backlogs", academic.total_backlog ?? null],
      ["Placement eligibility", student.eligible === null || student.eligible === undefined ? "Unclassified" : student.eligible ? "Eligible" : "Not eligible"],
      ...entries(academic, MARKS, new Set([...INTERNAL, "cgpa", "sgpa", "current_backlog", "total_backlog"])),
      ...entries(profile, COURSE),
    ],
  };
}
