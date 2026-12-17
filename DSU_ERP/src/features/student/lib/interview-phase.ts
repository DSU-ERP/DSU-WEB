/**
 * Phase rules for the interview room. Each rule only moves the phase out of
 * the states it owns, so a late event cannot clobber a newer state (for
 * example a released microphone cannot end an evaluation, and a finished
 * submission cannot lift a security pause).
 */
export type InterviewPhase = "ready" | "speaking" | "listening" | "evaluating" | "finishing" | "paused";

export type PhaseEvent =
  // The microphone was released or failed to start.
  | { type: "mic-ended" }
  // The student switched Maya's voice off.
  | { type: "voice-off" }
  // An answer submission completed or failed.
  | { type: "answer-settled"; paused: boolean }
  // Ending the interview failed and the room is usable again.
  | { type: "finish-failed"; paused: boolean };

export function phaseAfter(phase: string, event: PhaseEvent): string {
  switch (event.type) {
    case "mic-ended":
      return phase === "listening" ? "ready" : phase;
    case "voice-off":
      return phase === "speaking" || phase === "listening" ? "ready" : phase;
    case "answer-settled":
      if (phase === "finishing") return phase;
      return event.paused ? "paused" : "ready";
    case "finish-failed":
      return event.paused ? "paused" : "ready";
  }
}
