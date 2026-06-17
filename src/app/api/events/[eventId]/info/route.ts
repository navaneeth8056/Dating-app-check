import { NextResponse } from "next/server";
import { getEventInfo } from "@/lib/eventModes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/events/:eventId/info -> { id, name, mode, status } (public, for join page)
export async function GET(_req: Request, { params }: { params: { eventId: string } }) {
  try {
    return NextResponse.json(await getEventInfo(params.eventId));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
