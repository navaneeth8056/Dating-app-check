import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { parseParticipantRows } from "@/lib/participantImport";
import { importParticipants } from "@/lib/eventAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/events/:eventId/participants/upload  (multipart form-data, field "file")
export async function POST(
  req: NextRequest,
  { params }: { params: { eventId: string } }
) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded (field 'file')." }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const wb = XLSX.read(buf, { type: "buffer" });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (!sheet) return NextResponse.json({ error: "The spreadsheet has no sheets." }, { status: 400 });

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
    const { valid, errors } = parseParticipantRows(rows);

    const result = valid.length
      ? await importParticipants(params.eventId, valid)
      : { created: 0, skipped: 0, total: 0 };

    return NextResponse.json({ parsed: valid.length, errors, ...result });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
