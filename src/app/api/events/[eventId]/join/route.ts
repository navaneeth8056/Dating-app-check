import { NextRequest, NextResponse } from "next/server";
import { addParticipant } from "@/lib/eventManager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/events/:eventId/join  { name } -> add a participant to the lobby
export async function POST(
  req: NextRequest,
  { params }: { params: { eventId: string } }
) {
  try {
    const { name } = await req.json();
    const participant = addParticipant(params.eventId, String(name ?? ""));
    return NextResponse.json({ participantId: participant.id, name: participant.name });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
