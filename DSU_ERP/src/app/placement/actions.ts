"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { activeCompanies, placementMutate, placementRead, officerSession } from "@/features/placement/lib/server";
import { CampusError } from "@/shared/http/errors";
import type { Row } from "@/features/placement/lib/types";
export type MutationState = {
  error: string;
  success?: string;
  id?: string;
  /** The save needs the company owner's approval: what can be submitted instead. */
  approval?: { driveId: string; changes: Row };
};
export async function changePlacement(
  _previous: MutationState,
  form: FormData,
): Promise<MutationState> {
  await officerSession();
  // Deletions leave the record's page: navigate on the server, because
  // re-rendering the deleted record's page would only show its error view.
  const leaveTo = String(form.get("redirect") || "");
  const safeLeave = /^\/placement(?:\/[a-z0-9-]+)*$/i.test(leaveTo) ? leaveTo : "";
  let state: MutationState;
  const action = String(form.get("action") || ""),
    requestId = String(form.get("request_id") || ""),
    serialized = String(form.get("payload") || "{}");
  try {
    if (serialized.length > 260000 || !/^[0-9a-f-]{36}$/i.test(requestId))
      return { error: "Invalid request. Reload and try again." };
    const result = await placementMutate<Row>(
      action,
      JSON.parse(serialized),
      requestId,
    );
    revalidatePath("/placement", "layout");
    // Publishing a drive of a company another officer owns saves it as a
    // draft and sends the owner a publish request (the backend decides).
    const sentToOwner = action === "drive.save" && JSON.parse(serialized)?.published === true && result.published === false;
    // A draft reaches no student: say so, so nobody waits for notifications that never go out.
    const draft = action === "drive.save" && JSON.parse(serialized)?.published === false;
    state = {
      error: "",
      success: sentToOwner
        ? "Saved, and sent to the company's owner for approval. It goes live once they approve; you'll be notified."
        : draft
          ? "Saved as a draft. Students are not notified until you tick \"Publish\" and save."
          : "Changes saved.",
      id: typeof result.id === "string" ? result.id : undefined,
    };
  } catch (error) {
    // A live drive of a company another officer owns: offer to send the edit
    // to the owner as a change request instead (the backend decides).
    if (error instanceof CampusError && error.code === "APPROVAL_REQUIRED" && action === "drive.save") {
      const payload = JSON.parse(serialized) as Row;
      if (typeof payload.id === "string" && payload.published === true) {
        const { id, revision: _revision, published: _published, request_id: _request, ...changes } = payload;
        return { error: error.message, approval: { driveId: id, changes } };
      }
    }
    return {
      error:
        error instanceof CampusError
          ? error.message
          : "Unable to save. Check your entries and try again.",
    };
  }
  if (safeLeave) redirect(safeLeave);
  return state;
}

/** The company choices for the drive editor, read when an officer opens it. */
export async function companyChoices(): Promise<{ companies: { id: string; name: string }[]; error: string }> {
  await officerSession();
  try {
    const { rows } = await activeCompanies();
    return { companies: rows.map((c) => ({ id: String(c.id), name: String(c.name ?? "") })), error: "" };
  } catch (error) {
    if (error instanceof CampusError) return { companies: [], error: error.message };
    throw error;
  }
}

/**
 * Deletes a company or drive from its list row, after the officer confirmed in
 * a dialog. Reads the current record first, so the delete always names the
 * record's current title and revision (the database still checks both).
 */
export async function deleteFromList(
  kind: "company" | "drive",
  id: string,
): Promise<MutationState> {
  await officerSession();
  if (!["company", "drive"].includes(kind) || !/^[0-9a-f-]{36}$/i.test(id))
    return { error: "Invalid request. Reload and try again." };
  try {
    const record =
      kind === "company"
        ? await placementRead<Row>("company", { id })
        : ((await placementRead<Row>("drive", { id })).drive as Row);
    const name = String((kind === "company" ? record?.name : record?.title) ?? "");
    if (!record || !name) return { error: `This ${kind} no longer exists. Reload the list.` };
    await placementMutate(
      `${kind}.delete`,
      { id, revision: record.revision ?? null, confirmation: name },
      randomUUID(),
    );
  } catch (error) {
    return {
      error:
        error instanceof CampusError
          ? error.message
          : `Unable to delete this ${kind}. Reload and try again.`,
    };
  }
  revalidatePath("/placement", "layout");
  return { error: "", success: `${kind === "company" ? "Company" : "Drive"} deleted.` };
}
