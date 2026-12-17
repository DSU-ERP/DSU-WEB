import { officerSession } from "@/features/placement/lib/server";
import { documents } from "@/features/placement/lib/documents";
import { Documents } from "@/features/placement/components/Documents";
import "../performance.css";
import "./documents.css";

export const metadata = { title: "Reports & files · DSU Placements" };

// Every placement officer (junior and Chief): scheduled updates and their own FRIDAY files.
export default async function DocumentsPage() {
  await officerSession();
  return <Documents items={await documents()} />;
}
