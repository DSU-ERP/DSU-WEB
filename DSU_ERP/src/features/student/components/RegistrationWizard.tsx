"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveRegistration } from "@/app/onboarding/actions";
import type { ProfileDetails } from "../lib/types";
import type {
  RegistrationState,
  RegistrationAcademic,
} from "../lib/registration-types";
import { usnFacts } from "../lib/usn";
const STEPS = ["Your profile", "Education", "Profiles", "Review & finish"];
const LAST = STEPS.length - 1;
const YEAR_LABEL: Record<string, string> = { "1": "1st year", "2": "2nd year", "3": "3rd year", "4": "4th year", Graduated: "Graduated" };
export function RegistrationWizard({
  initial,
}: {
  initial: RegistrationState;
}) {
  const router = useRouter(),
    official = initial.official;
  const [step, setStep] = useState(Math.min(initial.draft?.step || 0, LAST)),
    [revision, setRevision] = useState(initial.draft?.revision || 0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(""),
    [consent, setConsent] = useState(false),
    [pending, setPending] = useState(initial.draft?.status === "pending");
  const [details, setDetails] = useState<ProfileDetails>({
    fullName: initial.name || "",
    phone: "",
    city: "",
    university: "Dayananda Sagar University",
    campus: "",
    school: "",
    department: "",
    program: "",
    specialization: "",
    semester: "",
    graduationYear: "",
    dreamRoles: "",
    bio: "",
    attendanceGoal: 85,
    goals: [],
    voiceStyle: "mentor",
    focus: "",
    linkedin: "",
    portfolio: "",
    github: "",
    leetcode: "",
    platform: "LinkedIn",
    placementProfile: "",
    certifications: "",
    notifications: true,
    interests: [],
    skills: "",
    internshipPreference: "",
    ...initial.profile?.details,
    ...initial.draft?.details,
    ...(official
      ? {
          fullName: official.full_name,
          // The record's phone is used when it has one; otherwise the student adds it.
          phone: official.phone || initial.draft?.details.phone || "",
          city: initial.draft?.details.city || official.city || "",
          department: official.department_name || "",
          program: official.course_name || "",
          semester: official.current_semester || "",
          graduationYear: official.source_batch,
        }
      : {}),
  });
  const [academic, setAcademic] = useState<RegistrationAcademic>({
    enrollmentNo: "",
    yearOfStudy: "",
    cgpa: "",
    ...initial.draft?.academic,
    ...(official
      ? { enrollmentNo: official.enrollment_no, cgpa: official.cgpa ?? "" }
      : {}),
  });
  // What the USN says is filled in and locked: batch, year of study, branch.
  const usn = usnFacts(academic.enrollmentNo);
  const shown = {
    graduationYear: (official?.source_batch || usn?.graduationYear || details.graduationYear) ?? "",
    yearOfStudy: usn?.yearOfStudy || academic.yearOfStudy,
    specialization: usn?.specialization || details.specialization,
  };
  const nameLocked = !!official;
  const phoneLocked = !!official?.phone;
  const change = <K extends keyof ProfileDetails>(
    key: K,
    value: ProfileDetails[K],
  ) => setDetails((current) => ({ ...current, [key]: value }));
  const field = (
    key: keyof ProfileDetails,
    label: string,
    type = "text",
    readonly = false,
    required = false,
  ) => (
    <label key={key}>
      {label}
      <input
        type={type}
        value={String(details[key] ?? "")}
        readOnly={readonly}
        required={required}
        maxLength={type === "url" ? 1000 : 300}
        onChange={(e) => change(key, e.target.value)}
      />
    </label>
  );
  const save = async (nextStep: number, complete = false) => {
    if (details.fullName.trim().length < 2) {
      setError("Enter your full name before saving.");
      return;
    }
    if (complete && !consent) {
      setError("Confirm your details before continuing.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const result = await saveRegistration({
        details: {
          ...details,
          ...(usn?.school ? { school: usn.school } : {}),
          specialization: shown.specialization,
          graduationYear: shown.graduationYear,
        },
        academic: { ...academic, yearOfStudy: shown.yearOfStudy },
        step: nextStep,
        revision,
        complete,
        consent,
      });
      if (!result.data) throw Error(result.error);
      setRevision(result.data.revision);
      setSaved("Progress saved.");
      if (result.data.home) {
        router.replace(result.data.home);
        router.refresh();
        return;
      }
      if (result.data.status === "pending" && complete) setPending(true);
      else setStep(nextStep);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (pending)
    return (
      <section className="st-panel">
        <p className="st-eyebrow">DETAILS RECEIVED</p>
        <h1>Your profile is saved for verification.</h1>
        <p>
          We could not safely connect this email to one available university
          record. The campus team must verify your details before academic
          records and placement access are enabled.
        </p>
        <p className="st-muted">
          Your details are saved. You can correct them below.
        </p>
        <button className="st-button" onClick={() => setPending(false)}>
          Review my details
        </button>
      </section>
    );
  return (
    <div className="st-registration-grid">
      <aside>
        <p className="st-eyebrow">YOUR DSU START</p>
        <h1>
          One account.
          <br />
          Your next chapter.
        </h1>
        <p className="st-muted">
          Four short steps to connect your university record.
        </p>
        <ol className="st-registration-steps">
          {STEPS.map((label, index) => (
            <li key={label} aria-current={index === step ? "step" : undefined}>
              <span>{index < step ? "✓" : index + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      </aside>
      <section className="st-panel">
        <p className="st-eyebrow">STEP {step + 1} OF {STEPS.length}</p>
        <h2>{STEPS[step]}</h2>
        <p className="st-muted st-registration-match">
          {official
            ? "Your verified email matches your university record. Recorded details are filled in below."
            : initial.state === "review"
              ? "Your email match needs campus review. Fill in your details; no other student’s record will be shown."
              : "No university record matches your verified email yet. Add your details for campus verification."}
        </p>
        <form
          className="st-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save(Math.min(step + 1, LAST), step === LAST);
          }}
        >
          {step === 0 && (
            <>
              <div className="st-form-grid">
                {field(
                  "fullName",
                  nameLocked ? "Full name · university record" : "Full name",
                  "text",
                  nameLocked,
                  true,
                )}
                <label>
                  Verified email
                  <input type="email" value={initial.email || ""} readOnly />
                </label>
                {field("phone", phoneLocked ? "Phone number · university record" : "Phone number", "tel", phoneLocked)}
                {field("city", "City")}
              </div>
              {(nameLocked || phoneLocked) && (
                <p className="st-muted">Details from your university record cannot be changed here. Contact the placement office to correct them.</p>
              )}
            </>
          )}
          {step === 1 && (
            <>
              <div className="st-form-grid">
                <label>
                  {official
                    ? "Official USN / enrollment number"
                    : "USN / enrollment number"}
                  <input
                    value={academic.enrollmentNo}
                    readOnly={!!official}
                    required
                    maxLength={80}
                    onChange={(e) =>
                      setAcademic({ ...academic, enrollmentNo: e.target.value })
                    }
                  />
                </label>
                {field("department", "Department", "text", !!official, true)}
                {field("program", "Program", "text", !!official, true)}
                {field("semester", "Current semester", "text", !!official)}
                <label>
                  Year of study{usn?.yearOfStudy ? " · from your USN" : ""}
                  {usn?.yearOfStudy ? (
                    <input value={YEAR_LABEL[usn.yearOfStudy] ?? usn.yearOfStudy} readOnly />
                  ) : (
                    <select
                      value={academic.yearOfStudy}
                      onChange={(e) =>
                        setAcademic({ ...academic, yearOfStudy: e.target.value })
                      }
                    >
                      <option value="">Select year</option>
                      {["1", "2", "3", "4", "Graduated"].map((year) => (
                        <option key={year} value={year}>{YEAR_LABEL[year]}</option>
                      ))}
                    </select>
                  )}
                </label>
                <label>
                  Graduating batch{official?.source_batch || usn ? " · from your record" : ""}
                  <input
                    value={shown.graduationYear}
                    readOnly={!!(official?.source_batch || usn)}
                    inputMode="numeric"
                    maxLength={4}
                    onChange={(e) => change("graduationYear", e.target.value)}
                  />
                </label>
                <label>
                  Specialization{usn?.specialization ? " · from your USN" : ""}
                  <input
                    value={shown.specialization}
                    readOnly={!!usn?.specialization}
                    maxLength={300}
                    onChange={(e) => change("specialization", e.target.value)}
                  />
                </label>
                <label>
                  {official ? "Official CGPA" : "CGPA · self-reported"}
                  <input
                    value={academic.cgpa}
                    readOnly={!!official}
                    inputMode="decimal"
                    pattern="([0-9](\.[0-9]{1,3})?|10(\.0{1,3})?)?"
                    onChange={(e) =>
                      setAcademic({ ...academic, cgpa: e.target.value })
                    }
                    placeholder="Not recorded"
                  />
                </label>
              </div>
              <p className="st-muted">
                Recorded academics are protected. Contact the campus team for
                corrections. Self-reported details do not determine placement
                eligibility.
              </p>
            </>
          )}
          {step === 2 && (
            <>
              <div className="st-form-grid">
                {field("linkedin", "LinkedIn profile", "url")}
                {field("github", "GitHub profile", "url")}
                {field("leetcode", "LeetCode profile", "url")}
              </div>
              <p className="st-muted">
                All optional: add only the ones you have. Never paste passwords or access tokens here.
              </p>
            </>
          )}
          {step === LAST && (
            <>
              <dl className="st-details">
                {[
                  ["Name", details.fullName],
                  ["Verified email", initial.email],
                  ["USN", academic.enrollmentNo],
                  ["Phone", details.phone],
                  ["Program", details.program],
                  ["Department", details.department],
                  ["Specialization", shown.specialization],
                  ["Year of study", YEAR_LABEL[shown.yearOfStudy] ?? shown.yearOfStudy],
                  ["Graduating batch", shown.graduationYear],
                  ["LinkedIn", details.linkedin],
                  ["GitHub", details.github],
                  ["LeetCode", details.leetcode],
                  [
                    "Record status",
                    official
                      ? "Matched university record"
                      : "Campus verification required",
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value || "Not added"}</dd>
                  </div>
                ))}
              </dl>
              <label className="st-registration-check">
                <input
                  type="checkbox"
                  required
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                I confirm these details are accurate and agree to use them to
                set up my student workspace.
              </label>
            </>
          )}
          {error && (
            <p className="st-error" role="alert">
              {error}
            </p>
          )}
          {saved && (
            <p className="st-success" role="status">
              {saved}
            </p>
          )}
          <div className="st-actions">
            {step > 0 && (
              <button
                type="button"
                className="st-button st-button-secondary"
                disabled={busy}
                onClick={() => {
                  setStep(step - 1);
                  setError("");
                }}
              >
                Back
              </button>
            )}
            <button
              type="button"
              className="st-button st-button-secondary"
              disabled={busy}
              onClick={() => void save(step)}
            >
              Save draft
            </button>
            <button className="st-button" disabled={busy}>
              {busy
                ? "Saving…"
                : step === 4
                  ? official
                    ? "Finish & open workspace"
                    : "Submit for verification"
                  : "Save & continue →"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
