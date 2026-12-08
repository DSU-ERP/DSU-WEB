import { NextRequest, NextResponse } from "next/server";
import { officerSession } from "@/features/placement/lib/server";
import { sameOrigin } from "@/features/placement/lib/request";
import { backendApi } from "@/shared/http/backend";
import { CampusError } from "@/shared/http/errors";

/**
 * Bulk email panel (FRIDAY): read one campaign, send a reviewed draft, or
 * stop one. The campus backend re-checks officer access and decides who may
 * confirm; nothing here can widen the recipient list.
 */
export const runtime = "nodejs";
const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
function failure(error: unknown) {
  if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) return reply({ error: "Sign in to continue." }, 401);
  if (error instanceof CampusError) return reply({ error: error.message }, error.status);
  return reply({ error: "The request could not be completed." }, 502);
}

export async function GET(req: NextRequest) {
  try {
    await officerSession();
    const id = req.nextUrl.searchParams.get("id") ?? "";
    if (!UUID.test(id)) return reply({ error: "Invalid bulk email." }, 400);
    return reply(await backendApi<{ data: unknown }>(`/placement/mail-campaigns/${id.toLowerCase()}`));
  } catch (e) {
    return failure(e);
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return reply({ error: "Invalid request origin." }, 403);
  try {
    await officerSession();
    const input = await req.json().catch(() => null);
    const id = typeof input?.id === "string" ? input.id.toLowerCase() : "";
    const operation = input?.operation;
    if (!UUID.test(id) || (operation !== "confirm" && operation !== "stop"))
      return reply({ error: "Invalid request." }, 400);
    return reply(
      await backendApi<{ data: unknown }>(`/placement/mail-campaigns/${id}/${operation}`, { method: "POST", body: "{}" }),
    );
  } catch (e) {
    return failure(e);
  }
}
