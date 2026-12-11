import { unstable_rethrow } from "next/navigation";
import { documentFile } from "@/features/placement/lib/documents";
import { CampusError } from "@/shared/http/errors";

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const MIME = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

// Officer-only download of a generated PDF/PowerPoint/Excel file. The backend
// decides access (own files plus the shared daily/weekly updates).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: "Document not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const file = await documentFile(id.toLowerCase());
    if (!MIME.has(file.mime)) throw new CampusError(502, "That file could not be read.");
    const bytes = Buffer.from(file.base64, "base64");
    // RFC 6266: an ASCII fallback plus the exact UTF-8 name.
    const ascii = file.filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    return new Response(bytes, {
      headers: {
        "Content-Type": file.mime,
        "Content-Length": String(bytes.length),
        "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    unstable_rethrow(error);
    const status = error instanceof CampusError ? error.status : 500;
    return Response.json(
      { error: status === 404 ? "That file no longer exists or is not yours." : error instanceof CampusError ? error.message : "Download failed" },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
