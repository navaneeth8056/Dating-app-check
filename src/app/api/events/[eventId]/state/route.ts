import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
// DEPRECATED. Replaced by GET /api/p/:token/state (token-gated participant view).
export async function GET() {
  return NextResponse.json({ error: "Use /api/p/:token/state with your access token." }, { status: 410 });
}
