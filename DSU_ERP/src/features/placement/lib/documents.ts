import "server-only";
import { backendApi } from "@/shared/http/backend";
import { officerSession } from "./server";

export type DocumentItem = {
  id: string;
  kind: "custom" | "daily" | "weekly";
  format: "pdf" | "pptx" | "xlsx";
  title: string;
  filename: string;
  size: number;
  includesContacts: boolean;
  periodStart: string | null;
  periodEnd: string | null;
  createdAt: string;
  mine: boolean;
};

/** The officer's own generated files plus the shared daily/weekly updates. */
export async function documents(): Promise<DocumentItem[]> {
  await officerSession();
  return (await backendApi<{ data: DocumentItem[] }>("/placement/documents?limit=200")).data;
}

/** One file's bytes (the backend re-checks that the officer may read it). */
export async function documentFile(id: string) {
  await officerSession();
  return (await backendApi<{ data: { filename: string; mime: string; size: number; base64: string } }>(
    `/placement/documents/${encodeURIComponent(id)}`,
    { timeoutMs: 30000 },
  )).data;
}
