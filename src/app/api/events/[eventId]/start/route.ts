import { NextResponse } from "next/server";
import { startEvent } from "@/lib/eventManager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/events/:eventId/start  -> generate schedule and begin round 0
export async function POST(
  _req: Request,
  { params }: { params: { eventId: string } }
) {
  try {
    await startEvent(params.eventId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
