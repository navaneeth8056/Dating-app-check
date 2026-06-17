import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/events  { name?, mode?, roundSeconds?, breakSeconds? } -> create event
export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    /* empty body ok */
  }
  const mode = body.mode === "INSTANT" ? "INSTANT" : "PLANNED";
  const event = await prisma.event.create({
    data: {
      name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : "Untitled event",
      mode,
      roundSeconds: Number(body.roundSeconds ?? process.env.ROUND_SECONDS ?? 420),
      breakSeconds: Number(body.breakSeconds ?? process.env.BREAK_SECONDS ?? 60),
    },
  });
  return NextResponse.json({ id: event.id, mode });
}
