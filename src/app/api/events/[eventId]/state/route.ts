import { NextRequest, NextResponse } from "next/server";
import { getParticipantView } from "@/lib/eventManager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/events/:eventId/state?participantId=...  -> per-participant view
export async function GET(
  req: NextRequest,
  { params }: { params: { eventId: string } }
) {
  const participantId = req.nextUrl.searchParams.get("participantId");
  if (!participantId) {
    return NextResponse.json({ error: "participantId required" }, { status: 400 });
  }
  try {
    return NextResponse.json(getParticipantView(params.eventId, participantId));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
