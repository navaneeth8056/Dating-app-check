import { NextResponse } from "next/server";
import { createEvent } from "@/lib/eventManager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/events  -> create a new event (lobby state)
export async function POST() {
  const event = createEvent();
  return NextResponse.json({ id: event.id, config: event.config });
}
