// Pure parsing/validation of uploaded participant rows.
//
// The route reads the .xlsx into row objects (via SheetJS) and hands them here.
// Keeping this pure makes it unit-testable without a spreadsheet or a DB.

export type NewParticipant = {
  name: string;
  email: string;
  age: number;
  gender: string;
  phone?: string;
  details: Record<string, unknown>; // any extra columns, stored for future use
};

export type ParseResult = {
  valid: NewParticipant[];
  errors: string[]; // human-readable, row-numbered
};

// Recognized columns (case/space/underscore-insensitive). Everything else is
// preserved in `details`.
const KNOWN = new Set(["name", "email", "age", "gender", "phone"]);

function norm(key: string): string {
  return key.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function pick(row: Record<string, unknown>, target: string): unknown {
  for (const k of Object.keys(row)) {
    if (norm(k) === target) return row[k];
  }
  return undefined;
}

export function parseParticipantRows(rows: Record<string, unknown>[]): ParseResult {
  const valid: NewParticipant[] = [];
  const errors: string[] = [];
  const seenEmails = new Set<string>();

  rows.forEach((row, i) => {
    const rowNum = i + 2; // assuming row 1 is the header in the sheet

    const name = String(pick(row, "name") ?? "").trim();
    const email = String(pick(row, "email") ?? "").trim().toLowerCase();
    const ageRaw = pick(row, "age");
    const gender = String(pick(row, "gender") ?? "").trim();
    const phone = String(pick(row, "phone") ?? "").trim();

    // Skip fully blank rows silently.
    if (!name && !email && (ageRaw === undefined || ageRaw === "") && !gender) return;

    const rowErrors: string[] = [];
    if (!name) rowErrors.push("missing name");
    if (!email) rowErrors.push("missing email");
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) rowErrors.push(`invalid email "${email}"`);
    else if (seenEmails.has(email)) rowErrors.push(`duplicate email "${email}"`);

    const age = Number(ageRaw);
    if (ageRaw === undefined || ageRaw === "" || Number.isNaN(age)) rowErrors.push("missing/invalid age");
    else if (age < 18 || age > 120) rowErrors.push(`age out of range (${age})`);

    if (!gender) rowErrors.push("missing gender");

    if (rowErrors.length) {
      errors.push(`Row ${rowNum}: ${rowErrors.join(", ")}`);
      return;
    }

    seenEmails.add(email);

    // Collect unknown columns into details.
    const details: Record<string, unknown> = {};
    for (const k of Object.keys(row)) {
      if (!KNOWN.has(norm(k)) && row[k] !== "" && row[k] !== undefined) {
        details[k.trim()] = row[k];
      }
    }

    valid.push({ name, email, age, gender, phone: phone || undefined, details });
  });

  return { valid, errors };
}
