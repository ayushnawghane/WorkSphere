"use client";

import { useState } from "react";
import { ChevronDown, Clock } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { formatHours, type DaySchedule } from "@/lib/schedule";
import { cn, formatDate, formatTimeOfDay, formatWeekday, todayLocalDate } from "@/lib/utils";

export type ShiftDay = DaySchedule & { date: string };
export type UpcomingDay = ShiftDay & { leaveName: string | null };

const dayLabel = (date: string) => {
  const day = `${date}T00:00:00+05:30`;
  return `${formatWeekday(day)}, ${formatDate(day).slice(0, 6)}`;
};

function hoursLabel(day: UpcomingDay): string {
  if (day.holidayName) return day.holidayName;
  if (day.leaveName) return day.leaveName;
  if (!day.working || !day.hours) return "Off";
  return formatHours(day.hours);
}

/** The shift someone is on now, and the week after it. */
export function ShiftCard({ shift, upcoming }: { shift: ShiftDay; upcoming: UpcomingDay[] }) {
  const [open, setOpen] = useState(false);
  const name = shift.shiftName ?? "Branch hours";
  // The night shift that started yesterday, or the one starting just after midnight.
  const started = shift.date === todayLocalDate() ? null : dayLabel(shift.date);

  return (
    <Card className="p-3.5">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#2F3E6E] text-white">
          <Clock className="size-4" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--text)]">{shift.working ? "Your shift" : "Day off"}</p>
          <p className="truncate text-[11px] text-[var(--text-muted)]">
            {shift.holidayName ?? (shift.working ? name : "No shift today")}
            {started ? ` · ${started}` : ""}
          </p>
        </div>
        {shift.working && shift.hours && (
          <div className="text-right">
            <p className="font-display tabular-nums text-xs font-semibold text-[var(--text)]">
              {formatTimeOfDay(shift.hours.start)}
            </p>
            <p className="font-display tabular-nums text-[11px] text-[var(--text-muted)]">
              to {formatTimeOfDay(shift.hours.end)}
            </p>
          </div>
        )}
      </div>

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="mt-2.5 flex w-full items-center justify-between rounded border-t border-[var(--border)] pt-2.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        Next 7 days
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="mt-2 flex flex-col gap-2">
          {upcoming.map((day) => (
            <li key={day.date} className="flex items-baseline justify-between gap-3 text-xs">
              <span className="shrink-0 text-[var(--text-muted)]">{dayLabel(day.date)}</span>
              <span className="tabular-nums min-w-0 truncate text-right font-medium text-[var(--text)]">
                {hoursLabel(day)}
                {day.working && !day.leaveName && day.shiftName ? ` · ${day.shiftName}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
