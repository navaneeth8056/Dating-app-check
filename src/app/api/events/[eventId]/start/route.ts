import { NextResponse } from "next/server";
import { startEvent } from "@/lib/eventEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: { eventId: string } }) {
  try {
    await startEvent(params.eventId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
