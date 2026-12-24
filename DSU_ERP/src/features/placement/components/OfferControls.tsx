import { ChangeForm } from "./Controls";
import { offerDecisions } from "@/features/placement/lib/registration-actions";
import type { Row } from "@/features/placement/lib/types";

/** What an officer can do with one offer: record a decision, or correct a mistake. */
export function OfferControls({ offer: r }: { offer: Row }) {
  const decisions = offerDecisions(r.status);
  const reason = (
    <label>
      Reason for the correction
      <textarea name="reason" required minLength={5} maxLength={500} />
    </label>
  );
  return (
    <>
      {decisions.length > 0 && (
        <ChangeForm
          action="offer.decide"
          base={{ id: r.id, revision: r.revision }}
          submit="Record decision"
          confirm={{
            title: "Record this decision for the student?",
            body: "You are deciding on the student's behalf. Recording Accepted releases the student's lower offers and ends those applications; any decision notifies the student.",
            yes: "Record decision",
          }}
        >
          <label>
            Decision
            <select name="status">
              {decisions.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </ChangeForm>
      )}
      {r.status === "offered" && (
        <ChangeForm
          action="correct.package"
          base={{ id: r.id, revision: r.revision }}
          submit="Correct the package"
          confirm={{
            title: "Correct the package?",
            body: "The offer keeps its reply-by date. The student is told the corrected package in their dashboard and by email.",
            yes: "Correct and notify",
          }}
        >
          <label>
            Correct package (LPA)
            <input name="package_lpa" type="number" min="0.01" max="10000" step="any" defaultValue={String(r.package_lpa ?? "")} required />
          </label>
          {reason}
        </ChangeForm>
      )}
      {r.status === "released" && (
        <ChangeForm
          action="correct.offer"
          base={{ id: r.id, revision: r.revision }}
          submit="Restore this offer"
          confirm={{
            title: "Restore this released offer?",
            body: "The offer becomes open again with a 7-day reply-by date and its application is restored. The student is notified in their dashboard and by email.",
            yes: "Restore and notify",
          }}
        >
          <p className="po-note">
            This offer was released when the student accepted a higher one. Restore it only if that was a mistake.
          </p>
          {reason}
        </ChangeForm>
      )}
      {!decisions.length && r.status !== "released" && <p>This offer is kept as inactive history.</p>}
    </>
  );
}
