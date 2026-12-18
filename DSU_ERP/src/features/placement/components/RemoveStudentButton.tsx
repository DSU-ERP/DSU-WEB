"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserMinus } from "lucide-react";
import { removeStudent } from "@/app/placement/company-actions";

/**
 * Takes one student off a drive after a confirmation window. Anything they had
 * on it (application, round results, offer, interest) is erased, and they can
 * no longer see or apply to it. Shown only to the drive's poster and the Chief.
 */
export function RemoveStudentButton({ studentId, driveId, name, status, applied, interested }: {
  studentId: string; driveId: string; name: string; status: string; applied: boolean; interested: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const close = () => {
    if (pending) return;
    dialog.current?.close();
    setError("");
  };
  const hasOffer = status === "placed" || status === "selected";
  return (
    <>
      <button type="button" className="po-row-delete" aria-label={`Remove ${name} from this drive`} title="Remove from drive"
        onClick={() => dialog.current?.showModal()}>
        <UserMinus size={14} aria-hidden="true" />
        Remove
      </button>
      <dialog ref={dialog} className="po-confirm" aria-labelledby={`po-remove-${studentId}`}
        onCancel={(e) => (pending ? e.preventDefault() : setError(""))}>
        <h2 id={`po-remove-${studentId}`}>Remove {name} from this drive?</h2>
        {applied ? (
          <p>
            Their application, round results{hasOffer ? <strong> and offer</strong> : " and any offer"} on this drive are permanently
            erased, and they are told they were removed. To keep the record instead, withdraw the application.
          </p>
        ) : (
          <p>
            They will no longer see this drive or be able to apply, and get no further notices about it.
            {interested ? " They marked interest, so they are told they were removed." : ""}
          </p>
        )}
        <p>To bring them back later, register them again with Add student.</p>
        {error && <p className="erp-form-error" role="alert">{error}</p>}
        <div className="po-confirm-actions">
          <button type="button" className="erp-secondary" onClick={close} disabled={pending} autoFocus>Cancel</button>
          <button type="button" className="po-danger" disabled={pending}
            onClick={() => start(async () => {
              const result = await removeStudent(driveId, studentId);
              if (!result.ok) return setError(result.error);
              dialog.current?.close();
              router.refresh();
            })}>
            {pending ? "Removing…" : "Remove"}
          </button>
        </div>
      </dialog>
    </>
  );
}
