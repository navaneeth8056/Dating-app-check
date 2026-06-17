import { NextResponse } from "next/server";
import { getParticipantViewByToken } from "@/lib/eventEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/p/:token/state  -> token-gated participant view
export async function GET(
  _req: Request,
  { params }: { params: { token: string } }
) {
  try {
    return NextResponse.json(await getParticipantViewByToken(params.token));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
