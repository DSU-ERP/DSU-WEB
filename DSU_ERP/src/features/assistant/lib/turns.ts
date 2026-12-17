/**
 * Pure state rules for the officer FRIDAY chat stream. Kept free of React and
 * path aliases so they can be unit tested.
 */
export type TurnState = "streaming" | "complete" | "interrupted";

/** Notice shown under an answer that streamed fully but was not stored. */
export const UNSAVED_NOTICE =
  "This answer was not saved to your conversation history.";

/**
 * Any answer still streaming when its stream is abandoned (stopped, a history
 * conversation opened, a new conversation started) is marked interrupted, so
 * it can never stay "streaming" forever.
 */
export function interruptStreaming<T extends { state: TurnState }>(turns: T[]): T[] {
  return turns.some((t) => t.state === "streaming")
    ? turns.map((t) => (t.state === "streaming" ? { ...t, state: "interrupted" as const } : t))
    : turns;
}

/**
 * How the browser treats an `error` event. Before `done` the answer failed
 * and the turn is interrupted. After `done` the answer is complete and on
 * screen; the only thing that can still fail is saving it, so the error is a
 * notice on that answer, not an interruption.
 */
export function streamError(
  finished: boolean,
  message: string,
): { kind: "unsaved"; notice: string } | { kind: "fatal"; message: string } {
  if (finished) return { kind: "unsaved", notice: UNSAVED_NOTICE };
  return { kind: "fatal", message: message.trim() || "The assistant failed." };
}
