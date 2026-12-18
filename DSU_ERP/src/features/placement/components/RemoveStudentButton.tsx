"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserMinus } from "lucide-react";
import { removeRegistration } from "@/app/placement/company-actions";

/**
 * Removes one student from a drive after a confirmation window: their
 * application, round results and any offer on this drive are erased, and they
 * are told. Shown only to the officer who posted the drive and the Chief.
 */
export function RemoveStudentButton({ registrationId, driveId, name, status }: { registrationId: string; driveId: string; name: string; status: string }) {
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
      <dialog ref={dialog} className="po-confirm" aria-labelledby={`po-remove-${registrationId}`}
        onCancel={(e) => (pending ? e.preventDefault() : setError(""))}>
        <h2 id={`po-remove-${registrationId}`}>Remove {name} from this drive?</h2>
        <p>
          Their application, round results{hasOffer ? <strong> and offer</strong> : " and any offer"} on this drive are permanently
          erased, and they are told they were removed. This cannot be undone. To keep the record instead, withdraw the
          application.
        </p>
        {error && <p className="erp-form-error" role="alert">{error}</p>}
        <div className="po-confirm-actions">
          <button type="button" className="erp-secondary" onClick={close} disabled={pending} autoFocus>Cancel</button>
          <button type="button" className="po-danger" disabled={pending}
            onClick={() => start(async () => {
              const result = await removeRegistration(registrationId, driveId);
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
