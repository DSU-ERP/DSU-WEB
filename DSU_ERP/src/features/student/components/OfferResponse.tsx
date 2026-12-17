"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { studentFetch } from "../lib/client";
import { replyByText } from "../lib/offers";

type Offer = { id: string; revision: number; company: string; package_lpa: string | number; respond_by: string | null; releases: string[] };

// Accept or decline an offer. Accepting asks once more and names any lower
// offer that will be released, so nothing happens by surprise.
export function OfferResponse({ offer }: { offer: Offer }) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "accept" | "decline">("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const send = async (decision: "accept" | "decline") => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await studentFetch<{ status: string; released: number }>(`offers/${offer.id}/respond`, {
        method: "POST",
        body: { decision, revision: offer.revision, confirmed: true },
      });
      setDone(
        decision === "accept"
          ? `You accepted the ${offer.company} offer.${result.released ? ` ${result.released} earlier offer${result.released === 1 ? " was" : "s were"} released.` : ""} The placement office has been told.`
          : `You declined the ${offer.company} offer. The placement office has been told.`,
      );
      setStep("idle");
      router.refresh();
    } catch (e) {
      setError((e as Error).message || "Your answer could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (done) return <p className="st-offer-done" role="status">{done}</p>;
  const due = replyByText(offer.respond_by);
  return (
    <div className="st-offer-answer">
      {due && <p className={`st-offer-due${due.urgent ? " is-urgent" : ""}`}>{due.text}</p>}
      {step === "idle" && (
        <div className="st-offer-buttons">
          <button type="button" className="st-button" onClick={() => setStep("accept")}>Accept offer</button>
          <button type="button" className="st-button st-button-secondary" onClick={() => setStep("decline")}>Decline</button>
        </div>
      )}
      {step !== "idle" && (
        <div className="st-offer-confirm" role="group" aria-label={step === "accept" ? "Confirm acceptance" : "Confirm decline"}>
          <p>
            {step === "accept"
              ? `Accept the ${offer.package_lpa} LPA offer from ${offer.company}?`
              : `Decline the ${offer.package_lpa} LPA offer from ${offer.company}? You cannot undo this yourself.`}
          </p>
          {step === "accept" && offer.releases.length > 0 && (
            <p className="st-offer-warning">
              This releases your earlier offer{offer.releases.length === 1 ? "" : "s"} from {offer.releases.join(", ")}. A released offer
              cannot be taken back.
            </p>
          )}
          <div className="st-offer-buttons">
            <button type="button" className={step === "accept" ? "st-button" : "st-button st-button-danger"} disabled={busy} onClick={() => void send(step)}>
              {busy ? "Saving…" : step === "accept" ? "Yes, accept" : "Yes, decline"}
            </button>
            <button type="button" className="st-button st-button-secondary" disabled={busy} onClick={() => setStep("idle")}>Back</button>
          </div>
        </div>
      )}
      {error && <p className="st-offer-error" role="alert">{error}</p>}
    </div>
  );
}
