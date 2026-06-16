import { NextResponse } from "next/server";
import { getHostView } from "@/lib/eventManager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/events/:eventId/host  -> host monitor snapshot
export async function GET(
  _req: Request,
  { params }: { params: { eventId: string } }
) {
  try {
    return NextResponse.json(getHostView(params.eventId));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
