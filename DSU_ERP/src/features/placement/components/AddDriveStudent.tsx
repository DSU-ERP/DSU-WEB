"use client";
import { useState } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { searchStudents } from "@/app/placement/company-actions";
import type { AudienceStudent } from "@/features/placement/lib/company-types";
import { ChangeForm } from "./Controls";

/**
 * Register one student for a drive: find them by name or USN, then register
 * them. The backend applies the drive's eligibility, deadline and offer rules
 * and names the reason when a student cannot be registered.
 */
export function AddDriveStudent({ driveId }: { driveId: string }) {
  const [term, setTerm] = useState("");
  const [found, setFound] = useState<AudienceStudent[] | null>(null);
  const [chosen, setChosen] = useState<AudienceStudent | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const search = async (event: React.FormEvent) => {
    event.preventDefault();
    if (searching) return;
    if (term.trim().length < 2) return setError("Type at least two letters of a name or USN.");
    setSearching(true);
    setError("");
    setChosen(null);
    try {
      const result = await searchStudents(term.trim());
      if (result.ok) setFound(result.data);
      else setError(result.error);
    } catch {
      setError("Search failed. Try again.");
    } finally {
      setSearching(false);
    }
  };
  return (
    <div className="po-add-student">
      <h3 id="po-add-student-title">Add a student</h3>
      <p className="erp-muted">Register one student for this drive by name or USN. Eligibility, deadline and offer rules still apply.</p>
      <form className="cp-search" onSubmit={search} role="search" aria-labelledby="po-add-student-title">
        <Search size={15} aria-hidden="true" />
        <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Name or USN" maxLength={100} aria-label="Find a student by name or USN" />
        <button className="erp-secondary" disabled={searching}>{searching ? "Searching…" : "Find"}</button>
      </form>
      {error && <p className="erp-form-error" role="alert">{error}</p>}
      {found && !chosen && (
        found.length ? (
          <ul className="cp-found">
            {found.map((student) => (
              <li key={student.id}>
                <div>
                  <strong>{student.name}</strong>
                  <span>{student.usn} · {student.department || "No branch"} · {student.batch} · CGPA {student.cgpa ?? "missing"}</span>
                </div>
                <button type="button" className="erp-secondary" onClick={() => setChosen(student)}>
                  <UserPlus size={14} aria-hidden="true" /> Choose
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="erp-muted">No student matches &ldquo;{term.trim()}&rdquo;.</p>
        )
      )}
      {chosen && (
        <div className="po-add-student-chosen">
          <p>
            <strong>{chosen.name}</strong> ({chosen.usn}, {chosen.department || "no branch"}, {chosen.batch})
            <button type="button" className="erp-secondary po-add-student-clear" onClick={() => setChosen(null)} aria-label={`Choose someone other than ${chosen.name}`}>
              <X size={13} aria-hidden="true" /> Change
            </button>
          </p>
          <ChangeForm
            key={chosen.id}
            action="registration.add"
            // The officer adding a student by name is the go-ahead; no Interested response is needed.
            base={{ drive_id: driveId, student_ids: [chosen.id], override_interest: true }}
            submit={`Register ${chosen.name}`}
            onSaved={() => { setChosen(null); setFound(null); setTerm(""); }}
            confirm={{
              title: `Register ${chosen.name}?`,
              body: (
                <>
                  <strong>{chosen.name}</strong> ({chosen.usn}) will be registered for this drive and notified in their
                  dashboard and by email.
                </>
              ),
              yes: "Register and notify",
            }}
          >
            <p className="po-note">The student is notified in their dashboard and by email.</p>
          </ChangeForm>
        </div>
      )}
    </div>
  );
}
