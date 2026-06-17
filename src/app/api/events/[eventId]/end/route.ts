import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/events/:eventId/end -> end the event for everyone immediately.
// Participants poll FINISHED and their call frames leave automatically.
export async function POST(_req: Request, { params }: { params: { eventId: string } }) {
  try {
    const event = await prisma.event.findUnique({ where: { id: params.eventId } });
    if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
    await prisma.event.update({
      where: { id: params.eventId },
      data: { status: "FINISHED", phase: "FINISHED" },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
