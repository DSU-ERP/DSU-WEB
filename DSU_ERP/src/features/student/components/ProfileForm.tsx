"use client";
import { SupportForm } from "./SupportForm";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, FileText, GraduationCap, LifeBuoy, Link2, Lock, UserRound } from "lucide-react";
import { studentFetch } from "../lib/client";
import type { ProfileDetails, ProfileState } from "../lib/types";
import { ErrorNote, PageTitle, Panel } from "./UI";
import { DocumentUpload, type UploadedDocument } from "./DocumentUpload";
import { enhanceCertifications } from "../lib/enhance-actions";
import { formatDate } from "@/shared/dates/format";

type SavedDocument = Pick<UploadedDocument, "id" | "filename"> & {
  kind: "resume" | "jd" | "attachment";
  created_at: string;
  pageCount?: number | null;
};
const initialsOf = (name: string) =>
  name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join("") || "S";
// Official names arrive in capitals; show them as a person would write them.
const titleCase = (name: string) =>
  name === name.toUpperCase() ? name.toLowerCase().replace(/\b\p{L}/gu, (letter) => letter.toUpperCase()) : name;
const STEPS = [
  "Your student workspace",
  "Your DSU identity",
  "Placement context",
  "Goals & preferences",
  "Review & enter",
];
export function ProfileForm({
  initial,
  onboarding = false,
}: {
  initial: ProfileState;
  onboarding?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0),
    [tab, setTab] = useState("Profile"),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(initial.revision),
    [documents, setDocuments] = useState<SavedDocument[]>([]),
    [documentsLoading, setDocumentsLoading] = useState(false),
    [documentsError, setDocumentsError] = useState(""),
    [tidy, setTidy] = useState<{ busy: boolean; note: string; before: string | null }>({ busy: false, note: "", before: null });
  const [details, setDetails] = useState<ProfileDetails>({
    fullName: initial.official.full_name,
    phone: "",
    city: "",
    university: "Dayananda Sagar University",
    campus: "",
    school: "",
    department: initial.official.department_name || "",
    program: initial.official.course_name || "",
    specialization: "",
    semester: initial.official.current_semester || "",
    graduationYear: initial.official.source_batch,
    dreamRoles: "",
    bio: "",
    attendanceGoal: 85,
    goals: [],
    voiceStyle: "mentor",
    focus: "",
    linkedin: "",
    portfolio: "",
    platform: "LinkedIn",
    placementProfile: "",
    certifications: "",
    notifications: true,
    github:'',interests:[],skills:'',internshipPreference:'',
    ...initial.details,
  });
  const change = (
    key: keyof ProfileDetails,
    value: string | number | boolean | string[],
  ) => setDetails((prev) => ({ ...prev, [key]: value }));
  const loadDocuments = async () => {
    setDocumentsLoading(true);
    setDocumentsError("");
    try {
      setDocuments(await studentFetch<SavedDocument[]>("documents"));
    } catch (e) {
      setDocumentsError((e as Error).message);
    } finally {
      setDocumentsLoading(false);
    }
  };
  useEffect(() => {
    if (!onboarding && tab === "Documents") void loadDocuments();
  }, [onboarding, tab]);
  // Student details on the Profile tab come from the university record and
  // are shown read only; they can be changed only through the campus.
  const locked = !onboarding && tab === "Profile";
  const input = (key: keyof ProfileDetails, title: string, type = "text") => (
    <label key={key}>
      {title}
      <input
        type={type}
        readOnly={locked}
        value={String(details[key])}
        onChange={(e) =>
          change(
            key,
            type === "number" ? Number(e.target.value) : e.target.value,
          )
        }
        maxLength={key === "bio" ? 2000 : 300}
        required={key === "fullName"}
        min={type === "number" ? 0 : undefined}
        max={type === "number" ? 100 : undefined}
      />
    </label>
  );
  const save = async () => {
    if (details.fullName.trim().length < 2) {
      setError("Enter your full name.");
      setStep(1);
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await studentFetch<{ revision: number }>("profile", {
        method: "POST",
        body: { details, revision, complete: onboarding },
      });
      setRevision(result.revision);
      setSuccess("Your profile has been saved.");
      if (onboarding) router.push("/student/dashboard");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle
        eyebrow={onboarding ? undefined : "DSU / PROFILE"}
        title={
          onboarding
            ? "Make this workspace yours."
            : "Your profile"
        }
        description={
          onboarding
            ? "Five small steps. A clearer path to what comes next."
            : "Your student details, career links and documents. Official university records are managed by your campus."
        }
      />
      {!onboarding && (
        <section className="st-dash-card st-pf-hero" aria-label="Student summary">
          <span className="st-pf-avatar" aria-hidden="true">{initialsOf(details.fullName || initial.official.full_name)}</span>
          <div className="st-pf-who">
            <h2>{titleCase(details.fullName || initial.official.full_name)}</h2>
            <p className="st-dash-identity">
              {[initial.official.enrollment_no, initial.official.department_short_name || initial.official.department_name, initial.official.source_batch && `Batch ${initial.official.source_batch}`]
                .filter((item): item is string => !!item)
                .map((item) => <span key={item}>{item}</span>)}
            </p>
          </div>
          <dl className="st-pf-quick">
            <div><dt>Official CGPA</dt><dd>{initial.official.cgpa ?? "Not recorded"}</dd></div>
            <div><dt>Programme</dt><dd>{initial.official.course_name || "Not recorded"}</dd></div>
            <div><dt>Semester</dt><dd>{initial.official.current_semester || "Not recorded"}</dd></div>
          </dl>
        </section>
      )}
      {!onboarding && (
        <div className="st-tabs st-pf-tabs" role="tablist" aria-label="Profile settings">
          {([["Profile", UserRound], ["Career links", Link2], ["Documents", FileText], ["Help & support", LifeBuoy]] as const).map(
            ([item, Icon]) => (
              <button
                key={item}
                role="tab"
                aria-selected={tab === item}
                onClick={() => setTab(item)}
              >
                <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
                {item}
              </button>
            ),
          )}
        </div>
      )}
      <div className={onboarding ? "st-onboarding" : locked ? "st-profile-locked" : ""}>
        {onboarding && (
          <aside className="st-steps">
            {STEPS.map((title, index) => (
              <div className="st-step" data-active={step === index} key={title}>
                <span>{index < step ? "✓" : index + 1}</span>
                {title}
              </div>
            ))}
          </aside>
        )}
        <Panel title={onboarding ? STEPS[step] : tab}>
          <form
            className="st-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (onboarding && step < 4) {
                setError("");
                setStep(step + 1);
              } else void save();
            }}
          >
            {onboarding && step === 0 && (
              <>
                <p className="st-muted">
                  Your account is connected to your student record. Build your preparation and find your next opportunity.
                </p>
              </>
            )}
            {locked && (
              <>
                {([
                  ["Personal details", UserRound, [
                    ["Display name", details.fullName],
                    ["Phone", details.phone],
                    ["City", details.city],
                    ["Campus", details.campus],
                  ]],
                  ["University", GraduationCap, [
                    ["University", details.university],
                    ["School", details.school],
                    ["Department", details.department],
                    ["Program", details.program],
                    ["Specialization", details.specialization],
                  ]],
                  ["Academic record", BookOpen, [
                    ["Official USN", initial.official.enrollment_no],
                    ["Official CGPA", initial.official.cgpa ?? ""],
                    ["Semester", details.semester],
                    ["Graduation year", details.graduationYear],
                    ["Dream roles", details.dreamRoles],
                  ]],
                ] as const).map(([heading, Icon, rows]) => (
                  <section className="st-pf-section" key={heading}>
                    <h3><Icon size={15} strokeWidth={1.8} aria-hidden="true" />{heading}</h3>
                    <dl className="st-pf-grid">
                      {rows.map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd data-empty={!String(value).trim() || undefined}>{String(value).trim() || "Not added"}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))}
                {details.bio.trim() && (
                  <section className="st-pf-section">
                    <h3>Bio</h3>
                    <p className="st-preserve">{details.bio}</p>
                  </section>
                )}
                <p className="st-pf-note">
                  <Lock size={14} aria-hidden="true" />
                  These details are read only. To correct any of them, contact your placement office.
                </p>
              </>
            )}
            {onboarding && step === 1 && (
              <div className="st-form-grid">
                {input("fullName", "Display name")}
                {input("phone", "Phone", "tel")}
                {input("city", "City")}
                {input("campus", "Campus")}
                {input("university", "University")}
                {input("school", "School")}
                {input("department", "Department")}
              </div>
            )}
            {onboarding && step === 2 && (
              <>
                <div className="st-form-grid">
                  <label>
                    Official USN
                    <input value={initial.official.enrollment_no} readOnly />
                  </label>
                  <label>
                    Official CGPA
                    <input
                      value={initial.official.cgpa ?? "Not recorded"}
                      readOnly
                    />
                  </label>
                  {input("program", "Program")}
                  {input("specialization", "Specialization")}
                  {input("semester", "Semester")}
                  {input("graduationYear", "Graduation year")}
                  {input("dreamRoles", "Dream roles")}
                </div>
                <p className="st-muted">
                  Personal preferences do not replace official academic records.
                </p>
              </>
            )}
            {((onboarding && step === 3) ||
              (!onboarding && tab === "Preferences")) && (
              <>
                <div className="st-choice-grid">
                  {[
                    "Interview preparation",
                    "Resume improvement",
                    "Assessments",
                    "Group discussion practice",
                    "Attendance awareness",
                    "Placement tracking",
                  ].map((goal) => (
                    <button
                      className="st-choice"
                      type="button"
                      key={goal}
                      aria-pressed={details.goals.includes(goal)}
                      onClick={() =>
                        change(
                          "goals",
                          details.goals.includes(goal)
                            ? details.goals.filter((item) => item !== goal)
                            : [...details.goals, goal],
                        )
                      }
                    >
                      {goal}
                    </button>
                  ))}
                </div>
                <div className="st-form-grid">
                  <label>
                    AI voice style
                    <select
                      value={details.voiceStyle}
                      onChange={(e) => change("voiceStyle", e.target.value)}
                    >
                      <option value="mentor">Calm mentor</option>
                      <option value="confident">Bold and confident</option>
                      <option value="fast">Fast interviewer</option>
                    </select>
                  </label>
                  <label>
                    Interview focus
                    <select
                      value={details.focus}
                      onChange={(e) => change("focus", e.target.value)}
                    >
                      <option value="">Choose a focus</option>
                      {[
                        "Consulting & business analysis",
                        "Finance & banking",
                        "Marketing & sales",
                        "HR & operations",
                        "Engineering & technology",
                      ].map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  <input
                    type="checkbox"
                    checked={details.notifications}
                    onChange={(e) => change("notifications", e.target.checked)}
                  />
                  Show campus notifications
                </label>
              </>
            )}
            {!onboarding && tab === "Career links" && (
              <>
                <div className="st-form-grid">
                  {input("linkedin", "LinkedIn URL", "url")}
                  {input("github", "GitHub profile URL", "url")}
                  {input("leetcode", "LeetCode profile URL", "url")}
                  {input("portfolio", "Portfolio or personal website", "url")}
                  <label>
                    Career platform
                    <select
                      value={details.platform}
                      onChange={(e) => change("platform", e.target.value)}
                    >
                      {[
                        "LinkedIn",
                        "Naukri",
                        "Internshala",
                        "Unstop",
                        "Coursera",
                      ].map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Case competitions and certifications
                  <textarea
                    value={details.certifications}
                    onChange={(e) => {
                      change("certifications", e.target.value);
                      setTidy({ busy: false, note: "", before: null });
                    }}
                    maxLength={3000}
                    placeholder="e.g. AWS Cloud Practitioner — Amazon (2025)"
                  />
                </label>
                <div className="st-tidy">
                  <button
                    type="button"
                    className="st-button st-button-secondary"
                    disabled={tidy.busy || !details.certifications.trim()}
                    onClick={async () => {
                      const before = details.certifications;
                      setTidy({ busy: true, note: "", before: null });
                      const result = await enhanceCertifications(before);
                      if (result.text) {
                        change("certifications", result.text);
                        setTidy({ busy: false, note: "Tidied by AI: only names, issuers, years and results. Review, then save.", before });
                      } else setTidy({ busy: false, note: result.error ?? "AI tidy-up failed. Try again.", before: null });
                    }}
                  >
                    {tidy.busy ? "Tidying…" : "✨ Tidy with AI"}
                  </button>
                  {tidy.before !== null && (
                    <button
                      type="button"
                      className="st-tidy-undo"
                      onClick={() => {
                        change("certifications", tidy.before ?? "");
                        setTidy({ busy: false, note: "", before: null });
                      }}
                    >
                      Undo
                    </button>
                  )}
                  {tidy.note && <p className="st-muted" role="status">{tidy.note}</p>}
                </div>
                <p className="st-muted">
                  These links are supplied by you. Saving them does not connect
                  or import data from those services.
                </p>
              </>
            )}
            {!onboarding && tab === "Documents" && (
              <section className="st-profile-documents" aria-labelledby="student-documents-title">
                <div>
                  <h3 id="student-documents-title">Career documents</h3>
                  <p className="st-muted">
                    Add your current resume and completed certificates. These files are private to your student workspace.
                  </p>
                </div>
                <div className="st-profile-document-grid">
                  <section>
                    <h4>Resume</h4>
                    <p className="st-muted">Add the version you want F.R.I.D.A.Y. and career tools to use.</p>
                    <DocumentUpload
                      kind="resume"
                      label="Upload your resume"
                      onReady={() => void loadDocuments()}
                    />
                  </section>
                  <section>
                    <h4>Completed certifications</h4>
                    <p className="st-muted">Add each certificate only after you have completed it.</p>
                    <DocumentUpload
                      kind="attachment"
                      label="Upload a completed certificate"
                      onReady={() => void loadDocuments()}
                    />
                  </section>
                </div>
                <section className="st-saved-documents" aria-labelledby="saved-documents-title">
                  <h4 id="saved-documents-title">Saved documents</h4>
                  {documentsLoading ? (
                    <p className="st-muted">Loading your documents…</p>
                  ) : documentsError ? (
                    <ErrorNote message={documentsError} />
                  ) : documents.length ? (
                    <ul>
                      {documents.map((document) => (
                        <li key={document.id}>
                          <strong>{document.filename}</strong>
                          <span>
                            {document.kind === "resume" ? "Resume" : document.kind === "attachment" ? "Certificate" : "Job description"}
                            {" · "}
                            {formatDate(document.created_at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="st-muted">No resume or certification has been added yet.</p>
                  )}
                </section>
              </section>
            )}
            {onboarding && step === 4 && (
              <>
                <p className="st-muted">
                  Here’s what your workspace will use. You can update these
                  details anytime in Settings.
                </p>
                <dl className="st-details">
                  {[
                    ["Name", details.fullName],
                    ["USN", initial.official.enrollment_no],
                    ["Campus", details.campus],
                    ["Program", details.program],
                    ["Specialization", details.specialization],
                    ["Semester", details.semester],
                    ["Dream roles", details.dreamRoles],
                    ["Interview focus", details.focus],
                    ["Goals", details.goals.join(", ")],
                    [
                      "Campus notifications",
                      details.notifications ? "Enabled" : "Disabled",
                    ],
                  ].map(([title, value]) => (
                    <div key={title}>
                      <dt>{title}</dt>
                      <dd>{value || "Not added"}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {!onboarding && tab === "Help & support" ? (
              <SupportForm />
            ) : (
              <>
                <ErrorNote message={error} />
                {success && (
                  <p className="st-success" role="status">
                    {success}
                  </p>
                )}
                <div className="st-form-actions">
                  {onboarding && step > 0 ? (
                    <button
                      className="st-button st-button-secondary"
                      type="button"
                      onClick={() => setStep(step - 1)}
                    >
                      ← Back
                    </button>
                  ) : (
                    <Link href="/student/dashboard" className="st-muted">
                      Back to dashboard
                    </Link>
                  )}
                  {!locked && <button className="st-button" disabled={busy}>
                    {busy
                      ? "Saving…"
                      : onboarding
                        ? step === 4
                          ? "Enter your workspace ↗"
                          : "Continue →"
                        : "Save changes"}
                  </button>}
                </div>
              </>
            )}
          </form>
        </Panel>
      </div>
    </>
  );
}
