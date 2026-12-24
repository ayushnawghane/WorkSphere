"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Download, FileUp, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import {
  decodeImportFile,
  IMPORT_BATCH,
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  parseImportDate,
  readImport,
  type CheckedRow,
  type ImportResult,
  type ImportRow,
} from "@/lib/import-employees";
import { cn, downloadCsv, todayLocalDate } from "@/lib/utils";
import { csvCell } from "@/lib/validation";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

const COLUMN_HELP: Array<[string, string]> = [
  ["Name, Email, Employee code", "Required. The email is what they sign in with."],
  ["Branch, Shift", "The name exactly as it is in WorkSphere. Without a shift, branch hours apply."],
  ["Manager", "The manager's employee code or email. They can be in the same list."],
  ["Start date", "31/12/2026 or 2026-12-31. Empty means today."],
  ["Punch type", "app or selfie. Empty means app."],
  ["Location check", "yes or no. Empty means yes: they must be at the branch to punch."],
  ["Field visits", "yes or no. Empty means no."],
];

interface Checked {
  rows: Array<{ raw: ImportRow; check: CheckedRow }>;
  ignored: string[];
}

interface Added {
  line: number;
  id: string;
  full_name: string;
  email: string;
  employee_code: string;
  password: string;
}

interface Outcome {
  added: Added[];
  failed: Array<{ line: number; full_name: string; msg: string }>;
  /** Rows sent when the connection dropped, so nobody knows if they went in. */
  unsure: number;
  warnings: string[];
}

async function post<T>(body: object): Promise<T> {
  const res = await fetch("/api/admin/employees/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.msg || "Something went wrong.");
  return data;
}

const chunks = <T,>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

const csv = (rows: string[][]) => rows.map((cells) => cells.map(csvCell).join(",")).join("\n");

export function ImportScreen() {
  const { show } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [saved, setSaved] = useState(false);

  // The passwords exist only on this page, so leaving early loses them.
  const wouldLose = progress !== null || (outcome !== null && outcome.added.length > 0 && !saved);
  useEffect(() => {
    if (!wouldLose) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [wouldLose]);

  const check = async (source: string) => {
    const read = readImport(source);
    if (!read.ok) {
      show(read.msg, "error");
      return;
    }
    setChecking(true);
    try {
      const { rows } = await post<{ rows: CheckedRow[] }>({ step: "check", rows: read.rows });
      setChecked({ rows: read.rows.map((raw, i) => ({ raw, check: rows[i] })), ignored: read.ignored });
      window.scrollTo({ top: 0 });
    } catch (err) {
      show((err instanceof Error && err.message) || "Could not check the list.", "error");
    } finally {
      setChecking(false);
    }
  };

  const readFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      show("That file is too large. Use a CSV under 2 MB.", "error");
      return;
    }
    const content = decodeImportFile(new Uint8Array(await file.arrayBuffer()));
    if (content === null) {
      show("That is an Excel workbook. Save it as CSV, or copy the rows and paste them here.", "error");
      return;
    }
    await check(content);
  };

  const ready = checked?.rows.filter((r) => r.check.problems.length === 0) ?? [];

  const run = async () => {
    const result: Outcome = { added: [], failed: [], unsure: 0, warnings: [] };
    setProgress({ done: 0, total: ready.length });

    for (const batch of chunks(ready, IMPORT_BATCH)) {
      let results: ImportResult[];
      try {
        ({ results } = await post<{ results: ImportResult[] }>({ step: "create", rows: batch.map((r) => r.raw) }));
      } catch {
        // Carrying on could leave more people in doubt.
        result.unsure = batch.length;
        break;
      }
      for (const [i, r] of results.entries()) {
        const { full_name, email, employee_code } = batch[i].check;
        if (!r.ok) result.failed.push({ line: r.line, full_name, msg: r.msg });
        else {
          result.added.push({ line: r.line, id: r.id, full_name, email, employee_code, password: r.password });
          if (!r.shift_saved) result.warnings.push(`${full_name}'s shift wasn't saved. Set it in Employees.`);
        }
      }
      setProgress({ done: result.added.length + result.failed.length, total: ready.length });
    }

    const idByLine = new Map(result.added.map((a) => [a.line, a.id]));
    const teams = new Map<string, string[]>();
    for (const { check } of ready) {
      const id = idByLine.get(check.line);
      if (!id || !check.manager) continue;
      const managerId = "id" in check.manager ? check.manager.id : idByLine.get(check.manager.line);
      if (managerId) teams.set(managerId, [...(teams.get(managerId) ?? []), id]);
      else result.warnings.push(`${check.full_name}'s manager wasn't added, so they have none yet.`);
    }
    const links = [...teams].flatMap(([manager_id, ids]) =>
      chunks(ids, 100).map((employee_ids) => ({ manager_id, employee_ids }))
    );
    try {
      for (const batch of chunks(links, IMPORT_BATCH)) await post({ step: "managers", links: batch });
    } catch {
      result.warnings.push("Some managers weren't set. Check them in Employees.");
    }

    setProgress(null);
    setChecked(null);
    setText("");
    setOutcome(result);
    window.scrollTo({ top: 0 });
  };

  const downloadPasswords = () => {
    if (!outcome) return;
    downloadCsv(
      `worksphere-logins-${todayLocalDate()}.csv`,
      csv([
        ["Name", "Employee code", "Email", "Temporary password"],
        ...outcome.added.map((a) => [a.full_name, a.employee_code, a.email, a.password]),
      ])
    );
    setSaved(true);
  };

  return (
    <div className="flex flex-col gap-4 px-5 pt-6">
      <PageHeader
        title="Import employees"
        subtitle="Add many people at once from a spreadsheet."
        backHref={wouldLose ? undefined : "/admin/employees"}
      />

      {outcome ? (
        <Done
          outcome={outcome}
          saved={saved}
          onDownload={downloadPasswords}
          onAgain={() => {
            setOutcome(null);
            setSaved(false);
          }}
        />
      ) : progress ? (
        <Card className="flex flex-col gap-3 p-5" role="status">
          <p className="text-sm font-semibold text-[var(--text)]">
            Adding {progress.done} of {progress.total}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-brand-600 transition-[width] dark:bg-white"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
          </div>
          <p className="text-xs text-[var(--text-muted)]">Keep this page open until it finishes.</p>
        </Card>
      ) : checked ? (
        <Preview checked={checked} ready={ready.length} onImport={run} onBack={() => setChecked(null)} />
      ) : (
        <>
          <Card className="flex flex-col gap-3 p-4">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,.tsv,text/csv"
              className="hidden"
              aria-label="CSV file"
              onChange={(e) => readFile(e.target.files?.[0])}
            />
            <Button fullWidth onClick={() => fileRef.current?.click()} loading={checking}>
              <FileUp className="size-4" /> Choose a CSV file
            </Button>
            <Button
              variant="ghost"
              fullWidth
              onClick={() => downloadCsv("employees-template.csv", csv([IMPORT_COLUMNS.map((c) => c.label)]))}
            >
              <Download className="size-4" /> Download the template
            </Button>
          </Card>

          <Card className="p-4">
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                check(text);
              }}
            >
              <Field label="Or paste rows from Excel or Google Sheets" hint="Include the row of column names.">
                <textarea
                  className={cn(inputClass, "min-h-32 resize-y font-mono text-xs")}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  spellCheck={false}
                  required
                />
              </Field>
              <Button type="submit" variant="secondary" fullWidth loading={checking}>
                Check the list
              </Button>
            </form>
          </Card>

          <Card className="p-4">
            <h2 className="font-serif text-base font-bold text-[var(--text)]">Columns</h2>
            <dl className="mt-2 flex flex-col gap-2.5">
              {COLUMN_HELP.map(([name, help]) => (
                <div key={name}>
                  <dt className="text-xs font-semibold text-[var(--text)]">{name}</dt>
                  <dd className="text-xs leading-relaxed text-[var(--text-muted)]">{help}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 border-t border-[var(--border)] pt-3 text-xs leading-relaxed text-[var(--text-muted)]">
              Up to {MAX_IMPORT_ROWS} people at a time, all added as employees. You see every row before anything is
              saved. People already in WorkSphere are never changed.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

function Preview({
  checked,
  ready,
  onImport,
  onBack,
}: {
  checked: Checked;
  ready: number;
  onImport: () => void;
  onBack: () => void;
}) {
  const total = checked.rows.length;
  // Problems first: those are what needs reading.
  const sorted = [...checked.rows].sort(
    (a, b) => Number(b.check.problems.length > 0) - Number(a.check.problems.length > 0)
  );
  const today = todayLocalDate();
  const startedEarlier = checked.rows.some(
    ({ raw, check }) => check.problems.length === 0 && (parseImportDate(raw.start_date) ?? today) < today
  );

  return (
    <>
      <Card className="flex flex-col gap-3 p-4">
        <p className="text-sm font-semibold text-[var(--text)]">
          {ready} of {total} ready to import
        </p>
        {ready < total && (
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Rows with a problem are left out. You can fix them in your spreadsheet and import the same list again.
          </p>
        )}
        {checked.ignored.length > 0 && (
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Columns not used: {checked.ignored.join(", ")}.
          </p>
        )}
        {startedEarlier && (
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Some start dates are in the past. Working days since then show as absent, as there are no punches for them.
          </p>
        )}
        <Button fullWidth onClick={onImport} disabled={ready === 0}>
          Import {ready} {ready === 1 ? "person" : "people"}
        </Button>
        <Button variant="ghost" fullWidth onClick={onBack}>
          Choose another list
        </Button>
      </Card>

      <ul className="flex flex-col gap-2">
        {sorted.map(({ check }) => {
          const bad = check.problems.length > 0;
          return (
            <li key={check.line}>
              <Card className="p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text)]">{check.full_name || "No name"}</p>
                    <p className="truncate text-xs text-[var(--text-muted)]">
                      {[check.employee_code, check.email].filter(Boolean).join(" · ") || "No code or email"}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge tone={bad ? "danger" : "success"}>{bad ? "Problem" : "Ready"}</Badge>
                    <span className="text-[11px] text-[var(--text-muted)]">Row {check.line}</span>
                  </div>
                </div>
                {bad ? (
                  <ul className="mt-2 flex flex-col gap-1 border-t border-[var(--border)] pt-2">
                    {check.problems.map((problem) => (
                      <li key={problem} className="text-xs leading-relaxed text-rose-700 dark:text-rose-300">
                        {problem}
                      </li>
                    ))}
                  </ul>
                ) : (
                  check.note && (
                    <p className="mt-2 border-t border-[var(--border)] pt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                      {check.note}.
                    </p>
                  )
                )}
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Done({
  outcome,
  saved,
  onDownload,
  onAgain,
}: {
  outcome: Outcome;
  saved: boolean;
  onDownload: () => void;
  onAgain: () => void;
}) {
  const { added, failed, unsure, warnings } = outcome;
  const count = added.length;

  return (
    <>
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2.5">
          {count > 0 ? (
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <XCircle className="size-5 shrink-0 text-rose-600 dark:text-rose-400" />
          )}
          <p className="text-sm font-semibold text-[var(--text)]">
            {count === 0 ? "Nobody was added" : `${count} ${count === 1 ? "person" : "people"} added`}
          </p>
        </div>
        {count > 0 && (
          <>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Download their temporary passwords now and pass them on. They aren&apos;t kept or emailed, so you
              can&apos;t get this list again.
            </p>
            <Button fullWidth onClick={onDownload}>
              <Download className="size-4" /> {saved ? "Download again" : "Download passwords"}
            </Button>
          </>
        )}
        {(saved || count === 0) && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={onAgain}>
              Import more
            </Button>
            <Link
              href="/admin/employees"
              className="inline-flex h-11 items-center justify-center rounded-full text-sm font-semibold text-[var(--text)] hover:bg-[var(--bg-subtle)]"
            >
              See employees
            </Link>
          </div>
        )}
      </Card>

      {(unsure > 0 || failed.length > 0 || warnings.length > 0) && (
        <Card className="flex flex-col gap-2 p-4 text-xs leading-relaxed text-[var(--text-muted)]">
          <p className="text-sm font-semibold text-[var(--text)]">Needs your attention</p>
          {unsure > 0 && (
            <p>
              The connection dropped, so the import stopped. {unsure === 1 ? "One person" : `Up to ${unsure} people`} may
              have been added without a password in this list. Import the same list again to add everyone who is
              missing, and use Reset password for anyone it says is already in use.
            </p>
          )}
          {failed.map((f) => (
            <p key={f.line}>
              Row {f.line}, {f.full_name}: {f.msg}.
            </p>
          ))}
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </Card>
      )}
    </>
  );
}
