import type { Branch, Profile, Shift } from "@/lib/database.types";
import { isValidCalendarDate, isValidEmploymentDate } from "@/lib/validation";

/**
 * Reads a CSV file or rows pasted from a spreadsheet and checks each person
 * before anything is created. Pure functions, shared by the import page and
 * its route.
 */

export const MAX_IMPORT_ROWS = 500;
/** People created per request, so a long list can't hit the host's time limit. */
export const IMPORT_BATCH = 5;

export const IMPORT_COLUMNS = [
  { key: "full_name", label: "Name", required: true, names: ["fullname", "employeename"] },
  { key: "email", label: "Email", required: true, names: ["emailaddress", "emailid", "workemail"] },
  { key: "employee_code", label: "Employee code", required: true, names: ["code", "empcode", "employeeid", "empid"] },
  { key: "phone", label: "Phone", names: ["phonenumber", "mobile", "mobilenumber"] },
  { key: "branch", label: "Branch", names: ["branchname"] },
  { key: "shift", label: "Shift", names: ["shiftname"] },
  { key: "manager", label: "Manager", names: ["managercode", "manageremail", "reportsto", "reportingmanager"] },
  { key: "start_date", label: "Start date", names: ["joiningdate", "dateofjoining", "doj"] },
  { key: "punch_type", label: "Punch type", names: ["punchintype"] },
  { key: "location_check", label: "Location check", names: ["locationrequired"] },
  { key: "field_visits", label: "Field visits", names: ["fieldvisit"] },
] as const satisfies ReadonlyArray<{ key: string; label: string; required?: boolean; names: string[] }>;

export type ImportKey = (typeof IMPORT_COLUMNS)[number]["key"];
/** One person as typed. `line` is the row number in their spreadsheet. */
export type ImportRow = { line: number } & Record<ImportKey, string>;

const headerKey = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "");

/** File bytes to text. Null when it is an Excel workbook rather than a CSV. */
export function decodeImportFile(bytes: Uint8Array): string | null {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return null; // "PK": a zip, which is what .xlsx is
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return null; // older .xls
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Excel's plain "CSV" option on Windows.
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Splits CSV, semicolon or tab separated text into cells, following quotes. */
export function parseTable(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.trimStart().split(/\r\n|\r|\n/, 1)[0];
  const count = (separator: string) => firstLine.split(separator).length;
  const separator = ["\t", ";", ","].reduce((best, s) => (count(s) > count(best) ? s : best), ",");

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell.replace(/\s+/g, " ").trim());
    cell = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (c === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (c === separator) {
      endCell();
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      endRow();
    } else {
      cell += c;
    }
  }
  if (cell !== "" || row.length > 0) endRow();
  return rows;
}

export type ReadResult = { ok: true; rows: ImportRow[]; ignored: string[] } | { ok: false; msg: string };

export function readImport(text: string): ReadResult {
  const table = parseTable(text);
  const headerAt = table.findIndex((cells) => cells.some(Boolean));
  if (headerAt === -1) return { ok: false, msg: "There is nothing to import" };

  const header = table[headerAt];
  const ignored: string[] = [];
  const columnOf = new Map<ImportKey, number>();
  for (const [index, name] of header.entries()) {
    if (!name) continue;
    const wanted = headerKey(name);
    const column = IMPORT_COLUMNS.find(
      (c) => headerKey(c.label) === wanted || headerKey(c.key) === wanted || (c.names as readonly string[]).includes(wanted)
    );
    if (!column) ignored.push(name);
    else if (columnOf.has(column.key)) return { ok: false, msg: `There is more than one ${column.label} column` };
    else columnOf.set(column.key, index);
  }

  const missing = IMPORT_COLUMNS.filter((c) => "required" in c && !columnOf.has(c.key)).map((c) => c.label);
  if (missing.length > 0) {
    return { ok: false, msg: `The first row must be the column names. Missing: ${missing.join(", ")}` };
  }

  const rows = table.flatMap((cells, index): ImportRow[] => {
    if (index <= headerAt || !cells.some(Boolean)) return [];
    const values = IMPORT_COLUMNS.map((c) => [c.key, cells[columnOf.get(c.key) ?? -1] ?? ""]);
    return [{ line: index + 1, ...(Object.fromEntries(values) as Record<ImportKey, string>) }];
  });
  if (rows.length === 0) return { ok: false, msg: "There are column names but no people under them" };
  if (rows.length > MAX_IMPORT_ROWS) {
    return { ok: false, msg: `That is ${rows.length} people. Import up to ${MAX_IMPORT_ROWS} at a time` };
  }
  return { ok: true, rows, ignored };
}

/** "2026-12-31" or "31/12/2026" (day first) to YYYY-MM-DD. Null if it is neither. */
export function parseImportDate(text: string): string | null {
  if (isValidCalendarDate(text)) return text;
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (!match) return null;
  const date = `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return isValidCalendarDate(date) ? date : null;
}

export interface ImportOptions {
  branches: Array<Pick<Branch, "id" | "name">>;
  shifts: Array<Pick<Shift, "id" | "name">>;
  today: string;
}

export type ImportValues = Pick<
  Profile,
  | "full_name"
  | "employee_code"
  | "phone"
  | "branch_id"
  | "punch_type"
  | "location_required"
  | "field_visits_enabled"
  | "start_date"
> & { email: string; shift_id: string | null };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Checks what one row says by itself, and turns it into the values to save. */
export function checkImportRow(
  row: ImportRow,
  { branches, shifts, today }: ImportOptions
): { values: ImportValues; problems: string[] } {
  const problems: string[] = [];

  const named = <T extends { id: string; name: string }>(what: string, list: T[], name: string): string | null => {
    if (!name) return null;
    const found = list.filter((item) => same(item.name, name));
    if (found.length === 1) return found[0].id;
    problems.push(found.length === 0 ? `No ${what} called ${name}` : `More than one ${what} is called ${name}`);
    return null;
  };
  const yesNo = (label: string, text: string, whenEmpty: boolean): boolean => {
    if (!text) return whenEmpty;
    if (/^(yes|y|true|1)$/i.test(text)) return true;
    if (!/^(no|n|false|0)$/i.test(text)) problems.push(`${label} must be yes or no, not ${text}`);
    return false;
  };

  const email = row.email.toLowerCase();
  if (!row.full_name) problems.push("Name is missing");
  if (!row.employee_code) problems.push("Employee code is missing");
  if (!email) problems.push("Email is missing");
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push(`${row.email} isn't an email address`);

  // A spreadsheet can turn a long number into 9.87654E+09 and lose the end of it.
  if (row.phone && !/^\+?[\d\s()-]{5,20}$/.test(row.phone)) problems.push(`${row.phone} isn't a phone number`);

  const start_date = row.start_date ? parseImportDate(row.start_date) : today;
  if (!start_date || !isValidEmploymentDate(start_date)) {
    problems.push(`Start date ${row.start_date} isn't a date. Use 31/12/2026 or 2026-12-31`);
  }
  const punch = row.punch_type.toLowerCase() || "app";
  if (punch !== "app" && punch !== "selfie") problems.push(`Punch type must be app or selfie, not ${row.punch_type}`);

  return {
    values: {
      full_name: row.full_name,
      email,
      employee_code: row.employee_code,
      phone: row.phone || null,
      branch_id: named("active branch", branches, row.branch),
      shift_id: named("active shift", shifts, row.shift),
      punch_type: punch === "selfie" ? "selfie" : "app",
      location_required: yesNo("Location check", row.location_check, true),
      field_visits_enabled: yesNo("Field visits", row.field_visits, false),
      start_date: start_date ?? today,
    },
    problems,
  };
}

/** One person as created, or why they weren't. */
export type ImportResult = { line: number } & (
  | { ok: true; id: string; password: string; shift_saved: boolean }
  | { ok: false; msg: string }
);

export interface ExistingPerson {
  id: string;
  employee_code: string;
  email: string | null;
  is_active: boolean;
}

export interface CheckedRow {
  line: number;
  full_name: string;
  email: string;
  employee_code: string;
  problems: string[];
  /** Fine to import, but worth knowing. */
  note: string | null;
  /** Someone already here, or another row of the same file. */
  manager: { id: string } | { line: number } | null;
}

/**
 * Checks every row, including against each other and the people already
 * here. `emailsInUse` covers every organization, since a login can only
 * belong to one.
 */
export function checkImport(
  rows: ImportRow[],
  options: ImportOptions & { people: ExistingPerson[]; emailsInUse: ReadonlySet<string> }
): CheckedRow[] {
  const linesBy = (key: "email" | "employee_code") => {
    const lines = new Map<string, number[]>();
    for (const row of rows) {
      const value = row[key].toLowerCase();
      if (value) lines.set(value, [...(lines.get(value) ?? []), row.line]);
    }
    return lines;
  };
  const emailLines = linesBy("email");
  const codeLines = linesBy("employee_code");
  const codesInUse = new Set(options.people.map((p) => p.employee_code.toLowerCase()));

  const checked = rows.map((row): CheckedRow => {
    const { values, problems } = checkImportRow(row, options);
    const code = row.employee_code.toLowerCase();

    if (values.email && options.emailsInUse.has(values.email)) problems.push("That email is already in use");
    if (code && codesInUse.has(code)) problems.push("That employee code is already in use");
    const repeated = (what: string, lines: number[] = []) => {
      const others = lines.filter((line) => line !== row.line);
      if (others.length > 0) problems.push(`Same ${what} as row ${others.join(", ")}`);
    };
    repeated("email", emailLines.get(values.email));
    repeated("employee code", codeLines.get(code));

    let manager: CheckedRow["manager"] = null;
    if (row.manager) {
      const wanted = row.manager;
      const here = options.people.find((p) => same(p.employee_code, wanted) || (p.email && same(p.email, wanted)));
      const inFile = rows.find((r) => same(r.employee_code, wanted) || same(r.email, wanted));
      if (here && !here.is_active) problems.push(`Manager ${wanted} has been deactivated`);
      else if (here) manager = { id: here.id };
      else if (inFile && inFile.line === row.line) problems.push("They can't be their own manager");
      else if (inFile) manager = { line: inFile.line };
      else problems.push(`No one has the employee code or email ${wanted}, given as manager`);
    }

    return {
      line: row.line,
      full_name: row.full_name,
      email: values.email,
      employee_code: row.employee_code,
      problems,
      note:
        !row.branch && values.location_required
          ? "No branch, so they can't punch in until you add one or switch off the location check"
          : null,
      manager,
    };
  });

  // A row can't go in ahead of a manager who isn't going in. Repeats until
  // nothing changes, as that may in turn hold up the people under them.
  const byLine = new Map(checked.map((row) => [row.line, row]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const row of checked) {
      if (row.problems.length > 0 || !row.manager || !("line" in row.manager)) continue;
      if (byLine.get(row.manager.line)!.problems.length > 0) {
        row.problems.push(`Their manager's row (${row.manager.line}) needs fixing first`);
        changed = true;
      }
    }
  }
  return checked;
}

// No 0/O, 1/l/I: these get read out and typed by hand.
const PASSWORD_CHARACTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function temporaryPassword(): string {
  while (true) {
    let password = "";
    while (password.length < 10) {
      // Drop the top of the range so every character is equally likely.
      const [byte] = crypto.getRandomValues(new Uint8Array(1));
      if (byte < 256 - (256 % PASSWORD_CHARACTERS.length)) password += PASSWORD_CHARACTERS[byte % PASSWORD_CHARACTERS.length];
    }
    if (/[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password)) return password;
  }
}
