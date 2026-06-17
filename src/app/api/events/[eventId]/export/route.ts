import { exportPairingsCsv } from "@/lib/eventAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/events/:eventId/export -> CSV download of the full pairing schedule
export async function GET(
  _req: Request,
  { params }: { params: { eventId: string } }
) {
  try {
    const csv = await exportPairingsCsv(params.eventId);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="pairings-${params.eventId}.csv"`,
      },
    });
  } catch (err) {
    return new Response((err as Error).message, { status: 404 });
  }
}
