import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { joinInstant, joinByCode } from "@/lib/eventModes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/events/:eventId/join
//   INSTANT event -> body { name }  : self-join, returns { token }
//   PLANNED event -> body { code }  : resolve access code, returns { token }
export async function POST(req: NextRequest, { params }: { params: { eventId: string } }) {
  try {
    const body = await req.json().catch(() => ({}));
    const event = await prisma.event.findUnique({ where: { id: params.eventId } });
    if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

    const result =
      event.mode === "INSTANT"
        ? await joinInstant(params.eventId, String(body.name ?? ""))
        : await joinByCode(params.eventId, String(body.code ?? ""));

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
