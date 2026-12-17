"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { officerSession } from "@/features/placement/lib/server";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

/** Deletes one of the officer's own generated files (scheduled updates cannot be deleted). */
export async function deleteDocument(id: string): Promise<{ error?: string }> {
  if (!UUID.test(id)) return { error: "That file was not found." };
  try {
    await officerSession();
    await backendApi(`/placement/documents/${id.toLowerCase()}/delete`, { method: "POST", body: "{}" });
    revalidatePath("/placement/documents");
    return {};
  } catch (error) {
    unstable_rethrow(error);
    return { error: error instanceof CampusError ? error.message : "The file could not be deleted." };
  }
}
