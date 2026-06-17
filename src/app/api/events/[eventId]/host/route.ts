import { NextResponse } from "next/server";
import { getHostView } from "@/lib/eventEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { eventId: string } }) {
  try {
    return NextResponse.json(await getHostView(params.eventId));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
