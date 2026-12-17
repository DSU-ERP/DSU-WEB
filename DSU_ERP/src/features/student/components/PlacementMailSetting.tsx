"use client";
import { useState } from "react";
import { studentFetch } from "../lib/client";

export type PlacementMail = { placementUpdates: boolean; email: string | null };

// Email for important placement updates (round results, schedules, offers).
// The in-app notice is always kept; this only switches the email copy.
export function PlacementMailSetting({ initial }: { initial: PlacementMail }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = async (enabled: boolean) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      setState(await studentFetch<PlacementMail>("settings/placement-mail", { method: "POST", body: { enabled } }));
    } catch (e) {
      setError((e as Error).message || "The setting could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="st-dash-card st-mail-setting" aria-labelledby="st-mail-setting-title">
      <div>
        <h2 id="st-mail-setting-title">Placement update emails</h2>
        <p className="st-muted">
          {state.email
            ? `Round results, round schedules and offers are also emailed to ${state.email}. They always appear in the app.`
            : "No email address is on record for you, so updates appear in the app only. Ask the placement office to add one."}
        </p>
        {error && <p className="st-offer-error" role="alert">{error}</p>}
      </div>
      <label className="st-mail-toggle">
        <input
          type="checkbox"
          checked={state.placementUpdates}
          disabled={busy || !state.email}
          onChange={(e) => void change(e.target.checked)}
        />
        <span>{state.placementUpdates ? "On" : "Off"}</span>
      </label>
    </section>
  );
}
