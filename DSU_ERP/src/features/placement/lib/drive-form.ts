/** A problem with one field of a form, shown beside the field and in a list above Save. */
export type FieldProblem = { field: string; label: string; message: string };
export type FormValues = Record<string, string | string[] | undefined>;

/**
 * The academic year of a passing-out batch: batch 2027 is "2026-27". The
 * company portal uses the same rule, so officers never type it.
 */
export function academicYearFor(batch: string) {
  if (!/^20\d{2}$/.test(batch)) return "";
  const year = Number(batch);
  return `${year - 1}-${String(year).slice(2)}`;
}

const one = (v: FormValues[string]) => (Array.isArray(v) ? v[0] ?? "" : v ?? "").trim();

function numberRule(
  problems: FieldProblem[], values: FormValues, field: string, label: string,
  { required = false, min, max, whole = false }: { required?: boolean; min: number; max: number; whole?: boolean },
) {
  const raw = one(values[field]);
  if (!raw) {
    if (required) problems.push({ field, label, message: "Enter a value." });
    return;
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) problems.push({ field, label, message: "Enter a number." });
  else if (whole && !Number.isInteger(n)) problems.push({ field, label, message: "Enter a whole number." });
  else if (n < min || n > max)
    problems.push({ field, label, message: `Enter a value from ${min.toLocaleString("en-IN")} to ${max.toLocaleString("en-IN")}.` });
}

/** Every rule the database checks for a drive, in the order the fields appear. */
export function validateDrive(values: FormValues): FieldProblem[] {
  const problems: FieldProblem[] = [];
  if (!one(values.company_id) && !one(values.company_name))
    problems.push({ field: "company_id", label: "Company", message: "Choose the company, or type the new company's name." });
  if (one(values.company_name).length > 200)
    problems.push({ field: "company_name", label: "New company name", message: "Keep it under 200 characters." });
  const title = one(values.title);
  if (!title) problems.push({ field: "title", label: "Job role", message: "Enter the job role." });
  else if (title.length > 200) problems.push({ field: "title", label: "Job role", message: "Keep it under 200 characters." });
  numberRule(problems, values, "openings", "Openings", { min: 1, max: 99999, whole: true });
  numberRule(problems, values, "stipend_monthly", "Stipend per month", { min: 0, max: 10000000 });
  if (one(values.description).length > 12000)
    problems.push({ field: "description", label: "Description", message: "Keep it under 12,000 characters." });
  numberRule(problems, values, "package_lpa", "Salary package (LPA)", { required: true, min: 0, max: 10000 });
  if (!one(values.batch)) problems.push({ field: "batch", label: "Passing-out batch", message: "Choose the batch." });
  numberRule(problems, values, "min_cgpa", "Minimum CGPA", { required: true, min: 0, max: 10 });
  numberRule(problems, values, "max_backlogs", "Maximum current backlogs", { required: true, min: 0, max: 100, whole: true });
  numberRule(problems, values, "min_attendance", "Minimum attendance %", { min: 0, max: 100 });
  const driveDate = one(values.drive_date), deadline = one(values.registration_deadline);
  if (driveDate && deadline && deadline > driveDate)
    problems.push({ field: "registration_deadline", label: "Registration deadline", message: "Must be on or before the drive date." });
  const branches = values.branches;
  if (one(values._branches_mode) === "only" && !(Array.isArray(branches) ? branches.length : one(branches)))
    problems.push({ field: "branches", label: "Permitted branches", message: "Pick at least one branch, or choose All branches." });
  const url = one(values.original_pdf_url);
  if (url && !/^https:\/\/\S+$/.test(url))
    problems.push({ field: "original_pdf_url", label: "Original drive PDF URL", message: "Use a full link starting with https://." });
  const rounds = one(values.rounds).split("\n").map((r) => r.trim()).filter(Boolean);
  if (!rounds.length) problems.push({ field: "rounds", label: "Rounds", message: "Add at least one selection round." });
  else if (rounds.length > 20) problems.push({ field: "rounds", label: "Rounds", message: "Use at most 20 rounds." });
  else if (new Set(rounds.map((r) => r.toLowerCase())).size !== rounds.length)
    problems.push({ field: "rounds", label: "Rounds", message: "Give each round a different name." });
  return problems;
}
