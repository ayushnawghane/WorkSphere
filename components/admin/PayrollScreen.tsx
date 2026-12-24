"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, Download, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { formatMinutes, MAX_OVERTIME_LIMIT, payrollCsv, type PayrollRow } from "@/lib/payroll";
import { cn, downloadCsv, formatDate, MONTH_NAMES, todayLocalDate } from "@/lib/utils";
import type { Branch } from "@/lib/database.types";

interface Payroll {
  year: number;
  month: number;
  cutoff: string | null;
  month_complete: boolean;
  overtime_min_minutes: number;
  people: PayrollRow[];
}

const showDay = (date: string) => formatDate(`${date}T00:00:00+05:30`);

export function PayrollScreen() {
  const { show } = useToast();
  const [today] = useState(todayLocalDate);
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [branchId, setBranchId] = useState("");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [payroll, setPayroll] = useState<Payroll | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    fetch("/api/admin/branches")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setBranches(data?.branches ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ year: String(year), month: String(month) });
    if (branchId) params.set("branch_id", branchId);

    fetch(`/api/admin/payroll?${params}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.msg);
        if (!cancelled) setPayroll(data);
      })
      .catch((err) => {
        if (cancelled) return;
        setPayroll(null);
        show((err instanceof Error && err.message) || "Could not load payroll.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [year, month, branchId, version, show]);

  const people = payroll?.people ?? [];
  const toCheck = people.filter((p) => p.checks.length > 0).length;

  const exportCsv = () => {
    if (!payroll) return;
    const warnings = [
      !payroll.month_complete && `This month isn't over. Days are counted up to ${showDay(payroll.cutoff!)}.`,
      toCheck > 0 && `${toCheck} ${toCheck === 1 ? "person has" : "people have"} something to check.`,
    ].filter(Boolean);
    if (warnings.length > 0 && !confirm(`${warnings.join("\n")}\n\nExport anyway?`)) return;
    downloadCsv(
      `payroll-${payroll.year}-${String(payroll.month).padStart(2, "0")}${payroll.month_complete ? "" : "-so-far"}.csv`,
      payrollCsv(people, showDay)
    );
  };

  return (
    <div className="flex flex-col gap-4 px-5 pt-6">
      <PageHeader
        title="Payroll"
        subtitle="Days to pay and overtime, one row per person."
        backHref="/admin"
        tourTarget="admin-payroll-header"
        action={
          <Button size="sm" onClick={exportCsv} disabled={loading || people.length === 0}>
            <Download className="size-3.5" /> Export CSV
          </Button>
        }
      />

      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <select className={inputClass} aria-label="Month" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {MONTH_NAMES.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
        <select className={inputClass} aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[thisYear - 1, thisYear].map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        {branches.length > 1 && (
          <select
            className={cn(inputClass, "col-span-2")}
            aria-label="Branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36 w-full rounded-2xl" />)
      ) : !payroll ? null : people.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Nothing to count"
          description={payroll.cutoff ? "Nobody was working here that month." : "No full day of this month has passed yet."}
        />
      ) : (
        <>
          {!payroll.month_complete && (
            <p className="text-xs font-medium text-[var(--text-muted)]">
              This month isn&apos;t over. Counted up to {showDay(payroll.cutoff!)}.
            </p>
          )}
          {people.map((person) => (
            <PayrollCard key={person.user_id} person={person} />
          ))}
        </>
      )}

      {payroll && (
        <OvertimeLimit
          key={payroll.overtime_min_minutes}
          saved={payroll.overtime_min_minutes}
          onSaved={() => setVersion((v) => v + 1)}
        />
      )}
    </div>
  );
}

function PayrollCard({ person }: { person: PayrollRow }) {
  const [open, setOpen] = useState(false);
  const facts = [
    { label: "Absent", value: person.absentDays },
    { label: "Paid leave", value: person.paidLeaveDays },
    { label: "Unpaid leave", value: person.unpaidLeaveDays },
    { label: "Late marks", value: person.lateDays },
    { label: "Worked", value: formatMinutes(person.workedMinutes) },
    { label: "Overtime", value: formatMinutes(person.overtimeMinutes) },
  ];
  const checks = person.checks.length;

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--text)]">{person.employee_name}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {person.employee_code}
            {person.branch_name ? ` · ${person.branch_name}` : ""}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display tabular-nums text-2xl font-semibold leading-none text-[var(--text)]">
            {person.payableDays}
            <span className="text-sm font-medium text-[var(--text-muted)]"> / {person.countedDays}</span>
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Payable days</p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2.5 border-t border-[var(--border)] pt-3">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-[11px] text-[var(--text-muted)]">{fact.label}</dt>
            <dd className="font-display tabular-nums text-sm font-semibold text-[var(--text)]">{fact.value}</dd>
          </div>
        ))}
      </dl>

      {checks > 0 && (
        <div className="mt-3 border-t border-[var(--border)] pt-2">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex w-full items-center gap-1.5 rounded-lg py-1 text-left text-xs font-semibold text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] dark:text-amber-300"
          >
            <AlertTriangle className="size-3.5 shrink-0" />
            <span className="flex-1">{checks} to check</span>
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </button>
          {open && (
            <ul className="mt-1 flex flex-col gap-1.5 pb-1">
              {person.checks.map((c) => (
                <li key={`${c.date}${c.reason}`} className="text-xs leading-relaxed text-[var(--text-muted)]">
                  {c.date && <span className="font-semibold text-[var(--text)]">{showDay(c.date)}: </span>}
                  {c.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

function OvertimeLimit({ saved, onSaved }: { saved: number; onSaved: () => void }) {
  const { show } = useToast();
  const [minutes, setMinutes] = useState(String(saved));
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/payroll-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overtime_min_minutes: minutes }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Something went wrong.", "error");
        return;
      }
      show("Overtime limit saved", "success");
      onSaved();
    } catch {
      show("Network error, please try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-4">
      <form onSubmit={save} className="flex flex-col gap-3">
        <Field
          label="Overtime starts after (minutes)"
          hint="Extra time below this is ignored. Once it's reached, all of it counts. Every hour on a day off or holiday counts."
        >
          <input
            className={inputClass}
            type="number"
            min={0}
            max={MAX_OVERTIME_LIMIT}
            step={1}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            required
          />
        </Field>
        <Button type="submit" variant="secondary" fullWidth loading={saving} disabled={minutes === String(saved)}>
          Save limit
        </Button>
        <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
          Payable days are every day of the month, less absences and unpaid leave. Shift length includes breaks, which
          aren&apos;t recorded. Late marks don&apos;t change pay.
        </p>
      </form>
    </Card>
  );
}
