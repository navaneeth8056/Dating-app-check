import { NextRequest, NextResponse } from "next/server";
import { generateRotation } from "@/lib/eventAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/events/:eventId/generate  { rounds? }  (dates per person, default 5)
export async function POST(
  req: NextRequest,
  { params }: { params: { eventId: string } }
) {
  try {
    let rounds = 5;
    try {
      const body = await req.json();
      if (Number.isFinite(Number(body.rounds))) rounds = Math.max(1, Math.min(20, Number(body.rounds)));
    } catch {
      /* default 5 */
    }
    return NextResponse.json(await generateRotation(params.eventId, rounds));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
