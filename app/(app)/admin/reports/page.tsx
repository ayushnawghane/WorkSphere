"use client";

import { useEffect, useState } from "react";
import { Download, CalendarX } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { AttendanceDayCard } from "@/components/AttendanceDayCard";
import { MONTH_NAMES, formatTime, workedHours } from "@/lib/utils";
import { csvCell } from "@/lib/validation";
import type { DayEntry, MonthSummary } from "@/lib/attendance";
import type { Branch } from "@/lib/database.types";
import type { EmployeeWithEmail } from "@/components/admin/EmployeeForm";

interface EmployeeReport {
  user_id: string;
  employee_name: string;
  employee_code: string;
  branch_name: string | null;
  days: DayEntry[];
  summary: MonthSummary;
}

const STATUS_LABEL: Record<DayEntry["status"], string> = {
  present: "Present",
  incomplete: "Incomplete",
  absent: "Absent",
  off: "-",
  holiday: "Holiday",
  leave: "Leave",
};

export default function AdminReportsPage() {
  const { show } = useToast();
  const [initialNow] = useState(() => new Date());
  const yearOptions = [initialNow.getFullYear() - 1, initialNow.getFullYear(), initialNow.getFullYear() + 1];
  const [year, setYear] = useState(initialNow.getFullYear());
  const [month, setMonth] = useState(initialNow.getMonth() + 1);
  const [branchId, setBranchId] = useState("");
  const [employeeId, setEmployeeId] = useState("");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeWithEmail[]>([]);
  const [reports, setReports] = useState<EmployeeReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetch("/api/admin/branches"), fetch("/api/admin/employees")])
      .then(async ([branchRes, empRes]) => {
        if (!branchRes.ok || !empRes.ok) return;
        const branchData = await branchRes.json();
        const empData = await empRes.json();
        setBranches(branchData.branches ?? []);
        setEmployeeOptions(empData.employees ?? []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ year: String(year), month: String(month) });
    if (branchId) params.set("branch_id", branchId);
    if (employeeId) params.set("employee_id", employeeId);

    fetch(`/api/admin/attendance?${params}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.msg || "Could not load reports");
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setReports(data.employees ?? []);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        show(err instanceof Error ? err.message : "Could not load reports", "error");
        setReports([]);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [year, month, branchId, employeeId, show]);

  // Employees whose schedule has nothing to say this month (no branch, or
  // joined after month-end) — every day is "off", so there's nothing to show.
  const visibleReports = reports.filter(
    (r) =>
      r.summary.presentDays +
        r.summary.absentDays +
        r.summary.incompleteDays +
        r.summary.holidayDays +
        r.summary.leaveDays >
      0
  );

  const exportCsv = () => {
    const esc = csvCell;
    const lines: string[] = [];

    for (const emp of visibleReports) {
      const dayNums = emp.days.map((d) => Number(d.date.slice(-2)));
      const statusFor = (d: DayEntry) =>
        d.status === "present" && d.isLate ? "Late" : STATUS_LABEL[d.status];

      lines.push(
        [esc(emp.employee_code), esc(emp.employee_name), esc(emp.branch_name ?? ""), esc(""), esc("Date"), ...dayNums.map(esc)].join(",")
      );
      lines.push(["", "", "", "", esc("Status"), ...emp.days.map((d) => esc(statusFor(d)))].join(","));
      lines.push(
        [
          "",
          "",
          "",
          "",
          esc("Punch In"),
          ...emp.days.map((d) => esc(d.attendance?.punch_in ? formatTime(d.attendance.punch_in) : "")),
        ].join(",")
      );
      lines.push(
        [
          "",
          "",
          "",
          "",
          esc("Punch Out"),
          ...emp.days.map((d) => esc(d.attendance?.punch_out ? formatTime(d.attendance.punch_out) : "")),
        ].join(",")
      );
      lines.push(
        [
          "",
          "",
          "",
          "",
          esc("Worked Hrs"),
          ...emp.days.map((d) => esc(workedHours(d.attendance?.punch_in ?? null, d.attendance?.punch_out ?? null))),
        ].join(",")
      );
      lines.push(["", "", "", "", esc("Present Days"), esc(emp.summary.presentDays)].join(","));
      lines.push(["", "", "", "", esc("Absent Days"), esc(emp.summary.absentDays)].join(","));
      lines.push(["", "", "", "", esc("Late Days"), esc(emp.summary.lateDays)].join(","));
      lines.push(["", "", "", "", esc("Holiday Days"), esc(emp.summary.holidayDays)].join(","));
      lines.push(["", "", "", "", esc("Leave Days"), esc(emp.summary.leaveDays)].join(","));
      lines.push(["", "", "", "", esc("Total Hours"), esc(emp.summary.totalHours)].join(","));
      lines.push("");
    }

    const csv = lines.join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${MONTH_NAMES[month - 1]}-${year}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <div className="flex items-center justify-between">
        <h1 data-tour="admin-reports-header" className="text-2xl font-bold text-[var(--text)]">
          Reports
        </h1>
        <button
          onClick={exportCsv}
          disabled={visibleReports.length === 0}
          className="flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
        >
          <Download className="size-3.5" /> Export CSV
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="flex-1 rounded-xl border border-black/10 bg-[var(--bg-elevated)] px-3 py-2 text-sm font-medium text-[var(--text)] outline-none focus:border-brand-500 dark:border-white/10"
          >
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24 rounded-xl border border-black/10 bg-[var(--bg-elevated)] px-3 py-2 text-sm font-medium text-[var(--text)] outline-none focus:border-brand-500 dark:border-white/10"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="flex-1 rounded-xl border border-black/10 bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-brand-500 dark:border-white/10"
          >
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className="flex-1 rounded-xl border border-black/10 bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-brand-500 dark:border-white/10"
          >
            <option value="">All employees</option>
            {employeeOptions.map((e) => (
              <option key={e.id} value={e.id}>
                {e.full_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col gap-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : visibleReports.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <CalendarX className="size-10 text-slate-300 dark:text-slate-600" />
          <p className="text-sm text-[var(--text-muted)]">No attendance records for these filters.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {visibleReports.map((emp) => (
            <div key={emp.user_id} className="flex flex-col gap-2.5">
              <Card className="flex items-center justify-between p-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--text)]">{emp.employee_name}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {emp.employee_code}
                    {emp.branch_name ? ` · ${emp.branch_name}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-x-3 gap-y-1.5 text-center text-xs">
                  <div>
                    <p className="font-semibold text-emerald-600 dark:text-emerald-400">{emp.summary.presentDays}</p>
                    <p className="text-[var(--text-muted)]">Present</p>
                  </div>
                  <div>
                    <p className="font-semibold text-rose-600 dark:text-rose-400">{emp.summary.absentDays}</p>
                    <p className="text-[var(--text-muted)]">Absent</p>
                  </div>
                  <div>
                    <p className="font-semibold text-orange-600 dark:text-orange-400">{emp.summary.lateDays}</p>
                    <p className="text-[var(--text-muted)]">Late</p>
                  </div>
                  {emp.summary.holidayDays > 0 && (
                    <div>
                      <p className="font-semibold text-violet-600 dark:text-violet-400">{emp.summary.holidayDays}</p>
                      <p className="text-[var(--text-muted)]">Holiday</p>
                    </div>
                  )}
                  {emp.summary.leaveDays > 0 && (
                    <div>
                      <p className="font-semibold text-sky-600 dark:text-sky-400">{emp.summary.leaveDays}</p>
                      <p className="text-[var(--text-muted)]">Leave</p>
                    </div>
                  )}
                  <div>
                    <p className="font-semibold text-brand-600 dark:text-brand-300">{emp.summary.totalHours}h</p>
                    <p className="text-[var(--text-muted)]">Hours</p>
                  </div>
                </div>
              </Card>
              {emp.days
                .filter((d) => d.status !== "off")
                .reverse()
                .map((entry) => (
                  <AttendanceDayCard key={entry.date} entry={entry} />
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
