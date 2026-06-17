import { NextRequest, NextResponse } from "next/server";
import { addSampleParticipants } from "@/lib/eventAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/events/:eventId/participants/sample  { n }  — testing helper
export async function POST(
  req: NextRequest,
  { params }: { params: { eventId: string } }
) {
  try {
    let n = 8;
    try {
      const body = await req.json();
      if (Number.isFinite(Number(body.n))) n = Math.max(2, Math.min(50, Number(body.n)));
    } catch {
      /* default */
    }
    return NextResponse.json(await addSampleParticipants(params.eventId, n));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
