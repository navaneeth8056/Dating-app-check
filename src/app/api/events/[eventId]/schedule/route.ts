import { NextResponse } from "next/server";
import { getSchedulePreview } from "@/lib/eventAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/events/:eventId/schedule -> generated rotation preview
export async function GET(
  _req: Request,
  { params }: { params: { eventId: string } }
) {
  try {
    return NextResponse.json(await getSchedulePreview(params.eventId));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
