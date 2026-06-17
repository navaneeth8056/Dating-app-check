import { NextRequest, NextResponse } from "next/server";
import { getParticipantsAdmin } from "@/lib/eventAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/events/:eventId/participants -> admin list with links + scheduled dates
export async function GET(
  req: NextRequest,
  { params }: { params: { eventId: string } }
) {
  try {
    const origin = new URL(req.url).origin;
    return NextResponse.json(await getParticipantsAdmin(params.eventId, origin));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
