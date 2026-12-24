"use client";

import { useEffect, useState } from "react";
import { Download, CalendarX } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { EmployeeReportCard, hasAttendance } from "@/components/EmployeeReportCard";
import { MONTH_NAMES, downloadCsv, formatTime, workedHours } from "@/lib/utils";
import { csvCell } from "@/lib/validation";
import type { DayEntry } from "@/lib/attendance";
import type { EmployeeReport } from "@/lib/attendance-report";
import type { Branch } from "@/lib/database.types";
import type { EmployeeWithEmail } from "@/components/admin/EmployeeForm";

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

  const visibleReports = reports.filter(hasAttendance);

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
      lines.push(["", "", "", "", esc("Unpaid Leave Days"), esc(emp.summary.unpaidLeaveDays)].join(","));
      lines.push(["", "", "", "", esc("Total Hours"), esc(emp.summary.totalHours)].join(","));
      lines.push("");
    }

    downloadCsv(`attendance-${MONTH_NAMES[month - 1]}-${year}.csv`, lines.join("\n"));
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
          {visibleReports.map((report) => (
            <EmployeeReportCard key={report.user_id} report={report} />
          ))}
        </div>
      )}
    </div>
  );
}
