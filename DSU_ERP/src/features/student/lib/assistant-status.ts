export type AssistantService = {
  state: "checking" | "ready" | "unavailable" | "unconfigured";
  researchReady?: boolean;
  message?: string;
};

/**
 * Reads GET assistant/status. A response without a boolean `chatReady` is
 * treated as unavailable (so the banner offers Reconnect) rather than leaving
 * the chat stuck on "checking".
 */
export function assistantService(status: unknown): AssistantService {
  const value = status && typeof status === "object" ? (status as Record<string, unknown>) : {};
  if (typeof value.chatReady !== "boolean")
    return { state: "unavailable", message: "F.R.I.D.A.Y. sent an unexpected status. Try reconnecting." };
  return {
    state: value.chatReady ? "ready" : "unconfigured",
    researchReady: typeof value.researchReady === "boolean" ? value.researchReady : undefined,
  };
}
