"use client";

import { useEffect, useState } from "react";
import { CalendarX } from "lucide-react";
import { EmployeeReportCard, hasAttendance } from "@/components/EmployeeReportCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { MONTH_NAMES, cn } from "@/lib/utils";
import type { EmployeeReport } from "@/lib/attendance-report";

export function TeamAttendanceScreen() {
  const { show } = useToast();
  const [now] = useState(() => new Date());
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [employeeId, setEmployeeId] = useState("");
  const [reports, setReports] = useState<EmployeeReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/team/attendance?year=${year}&month=${month}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.msg);
        if (!cancelled) setReports(data.employees ?? []);
      })
      .catch((err) => {
        if (cancelled) return;
        setReports([]);
        show((err instanceof Error && err.message) || "Could not load attendance.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [year, month, show]);

  const visible = reports.filter((r) => hasAttendance(r) && (!employeeId || r.user_id === employeeId));

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <PageHeader title="Team attendance" backHref="/team" />

      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <select
            aria-label="Month"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className={cn(inputClass, "min-w-0 flex-1")}
          >
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
          <select
            aria-label="Year"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className={cn(inputClass, "!w-28")}
          >
            {[now.getFullYear() - 1, now.getFullYear()].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <select
          aria-label="Team member"
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
          className={inputClass}
        >
          <option value="">Whole team</option>
          {reports.map((r) => (
            <option key={r.user_id} value={r.user_id}>
              {r.employee_name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex flex-col gap-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={CalendarX}
          title="No records this month"
          description={`No attendance for ${MONTH_NAMES[month - 1]} ${year}.`}
        />
      ) : (
        <div className="flex flex-col gap-6">
          {visible.map((report) => (
            <EmployeeReportCard key={report.user_id} report={report} />
          ))}
        </div>
      )}
    </div>
  );
}
