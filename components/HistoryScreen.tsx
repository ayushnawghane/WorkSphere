"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CalendarX, ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { AttendanceDayCard } from "@/components/AttendanceDayCard";
import { CorrectionSheet } from "@/components/CorrectionSheet";
import { earliestCorrectionDate } from "@/lib/corrections";
import { MONTH_NAMES, formatTime, todayLocalDate } from "@/lib/utils";
import type { DayEntry, MonthSummary } from "@/lib/attendance";
import type { AttendanceCorrection } from "@/lib/database.types";

export function HistoryScreen() {
  const router = useRouter();
  const { show } = useToast();
  const [initialNow] = useState(() => new Date());
  const yearOptions = [
    initialNow.getFullYear() - 2,
    initialNow.getFullYear() - 1,
    initialNow.getFullYear(),
  ];
  const [year, setYear] = useState(initialNow.getFullYear());
  const [month, setMonth] = useState(initialNow.getMonth() + 1);
  const [days, setDays] = useState<DayEntry[]>([]);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [loading, setLoading] = useState(true);
  // Newest first, so the first match for a date is its latest request.
  const [corrections, setCorrections] = useState<AttendanceCorrection[]>([]);
  const [correcting, setCorrecting] = useState<DayEntry | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadCorrections = async () => {
    try {
      const res = await fetch("/api/attendance/corrections");
      if (res.ok) setCorrections((await res.json()).corrections ?? []);
    } catch {
      // The month itself still loads and reports its own errors.
    }
  };

  useEffect(() => {
    loadCorrections();
  }, []);

  const cancelCorrection = async (id: string) => {
    if (!confirm("Cancel this correction request?")) return;
    setCancellingId(id);
    try {
      const res = await fetch(`/api/attendance/corrections/${id}`, { method: "DELETE" });
      const data = await res.json();
      show(res.ok ? "Correction cancelled" : data.msg || "Something went wrong.", res.ok ? "success" : "error");
      await loadCorrections();
    } catch {
      show("Network error, please try again.", "error");
    } finally {
      setCancellingId(null);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const res = await fetch(`/api/attendance/history?year=${year}&month=${month}`);
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          show(data.msg || "Could not load attendance history.", "error");
          setDays([]);
          setSummary(null);
          return;
        }
        setDays(data.days ?? []);
        setSummary(data.summary ?? null);
      } catch {
        if (!cancelled) {
          show("Network error — couldn't load history.", "error");
          setDays([]);
          setSummary(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [year, month, router, show]);

  const visibleDays = days.filter((d) => d.status !== "off");
  const today = todayLocalDate();
  const earliest = earliestCorrectionDate(today);

  const correctionFooter = (entry: DayEntry): ReactNode => {
    const latest = corrections.find((c) => c.attendance_date === entry.date);
    const canRequest =
      entry.date >= earliest &&
      entry.date <= today &&
      (entry.status === "present" || entry.status === "incomplete" || entry.status === "absent");

    if (latest?.status === "pending") {
      return (
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-[var(--text-muted)]">
            Correction waiting: {formatTime(latest.requested_in)}
            {latest.requested_out ? ` to ${formatTime(latest.requested_out)}` : ""}
          </span>
          <button
            type="button"
            onClick={() => cancelCorrection(latest.id)}
            disabled={cancellingId === latest.id}
            className="shrink-0 rounded font-semibold text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-50 dark:text-rose-400"
          >
            Cancel
          </button>
        </div>
      );
    }
    if (!canRequest && latest?.status !== "rejected") return null;

    return (
      <div className="flex flex-col gap-1.5 text-xs">
        {latest?.status === "rejected" && (
          <span className="text-[var(--text-muted)]">
            Correction rejected{latest.review_note ? `: ${latest.review_note}` : ""}
          </span>
        )}
        {canRequest && (
          <button
            type="button"
            onClick={() => setCorrecting(entry)}
            className="w-fit rounded font-semibold text-brand-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] dark:text-brand-300"
          >
            Request correction
          </button>
        )}
      </div>
    );
  };

  const segments = summary
    ? [
        { key: "present", label: "Present", count: summary.presentDays, color: "#2F3E6E" },
        { key: "late", label: "Late", count: summary.lateDays, color: "#6B5A56" },
        { key: "leave", label: "Leave", count: summary.leaveDays + summary.holidayDays, color: "#4F7286" },
        { key: "absent", label: "Absent", count: summary.absentDays, color: "#8A7996" },
      ]
    : [];
  const totalSeg = segments.reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="flex flex-col">
      {/* Dark atmospheric slate-navy analytics header */}
      <section className="hero-surface-slate px-5 pb-10 pt-[calc(var(--safe-top)+18px)] text-white">
        <div className="flex items-center justify-between gap-2">
          <h1
            data-tour="history-header"
            className="font-serif text-2xl font-bold tracking-tight text-white"
          >
            History
          </h1>
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                aria-label="Select month"
                className="hero-glass-btn appearance-none rounded-full py-1.5 pl-3 pr-7 text-xs font-medium outline-none"
              >
                {MONTH_NAMES.map((name, i) => (
                  <option key={name} value={i + 1} className="bg-[#141A29] text-white">
                    {name.slice(0, 3)}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-white/70" />
            </div>
            <div className="relative">
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                aria-label="Select year"
                className="hero-glass-btn appearance-none rounded-full py-1.5 pl-3 pr-7 text-xs font-medium outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y} className="bg-[#141A29] text-white">
                    {y}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-white/70" />
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-baseline gap-2">
          <span className="font-display tabular-nums text-[40px] font-semibold leading-none tracking-tight text-white">
            {loading ? "—" : summary?.totalHours ?? "0.0"}
          </span>
          <span className="font-display text-sm font-medium text-[#818283]">HRS WORKED</span>
        </div>
        <p className="mt-1.5 text-xs text-[#9AA5B4]">
          {MONTH_NAMES[month - 1]} {year}
          {!loading && summary ? ` · ${summary.incompleteDays} incomplete` : ""}
        </p>
      </section>

      {/* Rounded-top light alabaster sheet overlapping hero */}
      <div className="-mt-6 flex flex-col gap-5 rounded-t-[28px] bg-[var(--bg)] px-4 pt-5">
        {/* Segmented Analytics Bar */}
        <Card data-tour="history-summary" className="flex flex-col gap-3.5 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-base font-bold text-[var(--text)]">Analytics</h2>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {visibleDays.length} days
            </span>
          </div>

          {loading ? (
            <Skeleton className="h-3 w-full rounded-full" />
          ) : (
            <div className="flex h-3 w-full gap-1.5 overflow-hidden">
              {totalSeg === 0 ? (
                <div className="h-full w-full rounded-full bg-[var(--bg-subtle)]" />
              ) : (
                segments
                  .filter((s) => s.count > 0)
                  .map((s) => (
                    <div
                      key={s.key}
                      title={`${s.label}: ${s.count}`}
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${(s.count / totalSeg) * 100}%`,
                        backgroundColor: s.color,
                      }}
                    />
                  ))
              )}
            </div>
          )}

          <div className="grid grid-cols-4 gap-2 pt-0.5">
            {(loading
              ? [
                  { label: "Present", count: "–", color: "#2F3E6E" },
                  { label: "Late", count: "–", color: "#6B5A56" },
                  { label: "Leave", count: "–", color: "#4F7286" },
                  { label: "Absent", count: "–", color: "#8A7996" },
                ]
              : segments
            ).map((s) => (
              <div key={s.label} className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
                  <span className="text-[10px] font-medium text-[var(--text-muted)]">{s.label}</span>
                </div>
                <span className="font-display tabular-nums text-base font-semibold text-[var(--text)]">
                  {s.count}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Daily Attendance Row Cards */}
        <div className="flex flex-col gap-2">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[72px] w-full rounded-2xl" />
            ))
          ) : visibleDays.length > 0 ? (
            visibleDays.map((entry) => (
              <AttendanceDayCard key={entry.date} entry={entry} footer={correctionFooter(entry)} />
            ))
          ) : (
            <EmptyState
              icon={CalendarX}
              title="No records this month"
              description={`No attendance records for ${MONTH_NAMES[month - 1]} ${year}.`}
            />
          )}
        </div>
      </div>

      <CorrectionSheet
        entry={correcting}
        onClose={() => setCorrecting(null)}
        onSubmitted={() => {
          setCorrecting(null);
          loadCorrections();
        }}
      />
    </div>
  );
}
