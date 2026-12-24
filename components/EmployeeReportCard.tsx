import { Card } from "@/components/ui/Card";
import { AttendanceDayCard } from "@/components/AttendanceDayCard";
import type { EmployeeReport } from "@/lib/attendance-report";

/** One employee's month: totals, then each day newest first. */
export function EmployeeReportCard({ report }: { report: EmployeeReport }) {
  const { summary } = report;
  const totals = [
    { label: "Present", value: summary.presentDays, color: "text-emerald-600 dark:text-emerald-400", always: true },
    { label: "Absent", value: summary.absentDays, color: "text-rose-600 dark:text-rose-400", always: true },
    { label: "Late", value: summary.lateDays, color: "text-orange-600 dark:text-orange-400", always: true },
    { label: "Holiday", value: summary.holidayDays, color: "text-violet-600 dark:text-violet-400" },
    { label: "Leave", value: summary.leaveDays, color: "text-sky-600 dark:text-sky-400" },
    { label: "Unpaid", value: summary.unpaidLeaveDays, color: "text-rose-600 dark:text-rose-400" },
    { label: "Hours", value: `${summary.totalHours}h`, color: "text-brand-600 dark:text-brand-300", always: true },
  ].filter((t) => t.always || Number(t.value) > 0);

  return (
    <div className="flex flex-col gap-2.5">
      <Card className="flex items-center justify-between gap-3 p-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--text)]">{report.employee_name}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {report.employee_code}
            {report.branch_name ? ` · ${report.branch_name}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-x-3 gap-y-1.5 text-center text-xs">
          {totals.map((t) => (
            <div key={t.label}>
              <p className={`font-semibold ${t.color}`}>{t.value}</p>
              <p className="text-[var(--text-muted)]">{t.label}</p>
            </div>
          ))}
        </div>
      </Card>
      {report.days
        .filter((d) => d.status !== "off")
        .reverse()
        .map((entry) => (
          <AttendanceDayCard key={entry.date} entry={entry} />
        ))}
    </div>
  );
}

/** False when every day is "off": no branch, or joined after the month ended. */
export function hasAttendance({ summary }: EmployeeReport): boolean {
  return (
    summary.presentDays +
      summary.absentDays +
      summary.incompleteDays +
      summary.holidayDays +
      summary.leaveDays >
    0
  );
}
