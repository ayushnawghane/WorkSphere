import { describe, expect, test } from "bun:test";
import {
  checkImport,
  checkImportRow,
  decodeImportFile,
  parseImportDate,
  parseTable,
  readImport,
  temporaryPassword,
  type ImportRow,
} from "@/lib/import-employees";

const options = {
  branches: [{ id: "b1", name: "Pune office" }, { id: "b2", name: "Twin" }, { id: "b3", name: "twin" }],
  shifts: [{ id: "s1", name: "Night" }],
  today: "2026-12-23",
};
const people = [
  { id: "p1", employee_code: "BOSS", email: "boss@x.com", is_active: true },
  { id: "p2", employee_code: "GONE", email: "gone@x.com", is_active: false },
];
const emailsInUse = new Set(["boss@x.com", "gone@x.com", "elsewhere@y.com"]);

const row = (line: number, over: Partial<ImportRow> = {}): ImportRow => ({
  line,
  full_name: `Person ${line}`,
  email: `p${line}@x.com`,
  employee_code: `E${line}`,
  phone: "",
  branch: "Pune office",
  shift: "",
  manager: "",
  start_date: "",
  punch_type: "",
  location_check: "",
  field_visits: "",
  ...over,
});
const check = (...rows: ImportRow[]) => checkImport(rows, { ...options, people, emailsInUse });
const problems = (over: Partial<ImportRow>) => check(row(2, over))[0].problems;
const read = (text: string) => {
  const result = readImport(text);
  if (!result.ok) throw new Error(result.msg);
  return result;
};

describe("reading the file", () => {
  test("commas, quotes and doubled quotes", () => {
    expect(parseTable('a,"b, c","say ""hi""",5" pipe\r\nd,,\n')).toEqual([["a", "b, c", 'say "hi"', '5" pipe'], ["d", "", ""]]);
  });
  test("rows pasted from a spreadsheet, and semicolons", () => {
    expect(parseTable("Name\tEmail\nRao, Asha\ta@x.com")).toEqual([["Name", "Email"], ["Rao, Asha", "a@x.com"]]);
    expect(parseTable("Name;Email\nAsha;a@x.com")).toEqual([["Name", "Email"], ["Asha", "a@x.com"]]);
  });
  test("a line break inside a quoted cell stays in the cell", () => {
    expect(parseTable('"Asha\nRao",x\ny,z')).toEqual([["Asha Rao", "x"], ["y", "z"]]);
  });
  test("columns in any order, under other names, with extras listed", () => {
    const { rows, ignored } = read("\uFEFFEmp Code,E-mail,Full Name,Blood group,Date of joining\nE1,A@x.com,Asha,O+,1/4/2026");
    expect(ignored).toEqual(["Blood group"]);
    expect(rows).toEqual([
      { ...row(2), full_name: "Asha", email: "A@x.com", employee_code: "E1", branch: "", start_date: "1/4/2026" },
    ]);
  });
  test("row numbers match the spreadsheet, blank rows and all", () => {
    expect(read("\nName,Email,Employee code\nA,a@x.com,1\n,,\nB,b@x.com,2\n").rows.map((r) => r.line)).toEqual([3, 5]);
  });
  test("what stops it", () => {
    const msg = (text: string) => (readImport(text) as { msg: string }).msg;
    expect(msg("  \n")).toContain("nothing");
    expect(msg("Asha,a@x.com,E1")).toContain("Missing: Name, Email, Employee code");
    expect(msg("Name,Email,Employee code\n")).toContain("no people");
    expect(msg("Name,Email,Employee code,Full name\nA,b,c,d")).toContain("more than one Name");
    const many = (n: number) => `Name,Email,Employee code\n${"A,a@x.com,1\n".repeat(n)}`;
    expect(read(many(500)).rows).toHaveLength(500);
    expect(msg(many(501))).toContain("501 people");
  });
  test("file encodings", () => {
    const utf8 = new TextEncoder().encode("\uFEFFZoë आशा");
    expect(decodeImportFile(utf8)).toBe("Zoë आशा");
    expect(decodeImportFile(new Uint8Array([0x5a, 0x6f, 0xeb]))).toBe("Zoë");
    expect(decodeImportFile(new Uint8Array([0xff, 0xfe, 0x41, 0, 0x42, 0]))).toBe("AB");
    expect(decodeImportFile(new Uint8Array([0x50, 0x4b, 3, 4]))).toBeNull();
  });
  test("dates are day first", () => {
    expect(parseImportDate("2026-12-31")).toBe("2026-12-31");
    expect(parseImportDate("31/12/2026")).toBe("2026-12-31");
    expect(parseImportDate("1-4-2026")).toBe("2026-04-01");
    expect(parseImportDate("12/31/2026")).toBeNull();
    expect(parseImportDate("31/02/2026")).toBeNull();
    expect(parseImportDate("31/12/26")).toBeNull();
  });
});

describe("checking a row", () => {
  test("defaults, and every column filled in", () => {
    expect(checkImportRow(row(2), options)).toEqual({
      problems: [],
      values: {
        full_name: "Person 2",
        email: "p2@x.com",
        employee_code: "E2",
        phone: null,
        branch_id: "b1",
        shift_id: null,
        punch_type: "app",
        location_required: true,
        field_visits_enabled: false,
        start_date: "2026-12-23",
      },
    });
    const full = row(2, {
      email: "P2@X.com",
      phone: "+91 98765-43210",
      branch: "PUNE OFFICE",
      shift: "night",
      punch_type: "Selfie",
      location_check: "No",
      field_visits: "YES",
      start_date: "01/04/2026",
    });
    expect(checkImportRow(full, options)).toMatchObject({
      problems: [],
      values: {
        email: "p2@x.com",
        phone: "+91 98765-43210",
        branch_id: "b1",
        shift_id: "s1",
        punch_type: "selfie",
        location_required: false,
        field_visits_enabled: true,
        start_date: "2026-04-01",
      },
    });
  });
  test("each mistake is named", () => {
    expect(problems({ full_name: "", email: "", employee_code: "" })).toHaveLength(3);
    expect(problems({ email: "asha" })).toEqual(["asha isn't an email address"]);
    expect(problems({ phone: "9.87654E+09" })).toEqual(["9.87654E+09 isn't a phone number"]);
    expect(problems({ branch: "Mumbai" })).toEqual(["No active branch called Mumbai"]);
    expect(problems({ branch: "Twin" })).toEqual(["More than one active branch is called Twin"]);
    expect(problems({ shift: "Day" })).toEqual(["No active shift called Day"]);
    expect(problems({ start_date: "12/31/2026" })[0]).toContain("isn't a date");
    expect(problems({ start_date: "0202-01-01" })[0]).toContain("isn't a date");
    expect(problems({ punch_type: "card" })[0]).toContain("app or selfie");
    expect(problems({ location_check: "maybe" })[0]).toContain("yes or no");
  });
  test("already here, whatever the case, and in another organization", () => {
    expect(problems({ email: "BOSS@x.com" })).toEqual(["That email is already in use"]);
    expect(problems({ employee_code: "boss" })).toEqual(["That employee code is already in use"]);
    expect(problems({ email: "elsewhere@y.com" })).toEqual(["That email is already in use"]);
  });
  test("repeated in the file", () => {
    const [a, b, c] = check(row(2), row(3, { email: "P2@x.com" }), row(4, { employee_code: "e2" }));
    expect(a.problems).toEqual(["Same email as row 3", "Same employee code as row 4"]);
    expect(b.problems).toEqual(["Same email as row 2"]);
    expect(c.problems).toEqual(["Same employee code as row 2"]);
  });
  test("no branch with the location check on is allowed, with a note", () => {
    expect(check(row(2, { branch: "" }))[0]).toMatchObject({ problems: [], note: expect.stringContaining("No branch") });
    expect(check(row(2, { branch: "", location_check: "no" }))[0].note).toBeNull();
  });
});

describe("managers", () => {
  test("by code or email, already here or in the file, in any order", () => {
    const rows = check(row(2, { manager: "boss" }), row(3, { manager: "BOSS@x.com" }), row(4, { manager: "E5" }), row(5));
    expect(rows.map((r) => r.manager)).toEqual([{ id: "p1" }, { id: "p1" }, { line: 5 }, null]);
    expect(rows.flatMap((r) => r.problems)).toEqual([]);
  });
  test("unknown, deactivated, or themselves", () => {
    expect(problems({ manager: "Asha" })[0]).toContain("Asha, given as manager");
    expect(problems({ manager: "GONE" })).toEqual(["Manager GONE has been deactivated"]);
    expect(problems({ manager: "E2" })).toEqual(["They can't be their own manager"]);
  });
  test("a bad row holds up everyone under it", () => {
    const rows = check(row(2, { manager: "E3" }), row(3, { manager: "E4" }), row(4, { email: "" }), row(5));
    expect(rows.map((r) => r.problems.length)).toEqual([1, 1, 1, 0]);
    expect(rows[0].problems[0]).toContain("row (3)");
  });
});

test("temporary passwords", () => {
  const made = Array.from({ length: 200 }, temporaryPassword);
  expect(new Set(made).size).toBe(200);
  for (const password of made) {
    expect(password).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z2-9]{10}$/);
    expect(password).not.toMatch(/[0O1lI]/);
  }
});
