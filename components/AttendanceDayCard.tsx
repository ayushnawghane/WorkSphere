import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { LogIn, LogOut, Clock, PartyPopper, CalendarOff, AlertCircle, Minus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { formatTime, formatWeekday, workedHours } from "@/lib/utils";
import type { DayEntry } from "@/lib/attendance";

// Restrained, desaturated neo-fintech accent circles
const STATUS_STYLES: Record<
  DayEntry["status"],
  { label: string; circleBg: string; icon: typeof Clock }
> = {
  present: { label: "Present", circleBg: "bg-[#2F3E6E]", icon: LogIn },
  incomplete: { label: "Incomplete", circleBg: "bg-[#6B5A56]", icon: AlertCircle },
  absent: { label: "Absent", circleBg: "bg-[#8C3B46]", icon: Minus },
  off: { label: "Off", circleBg: "bg-[#818283]", icon: Minus },
  holiday: { label: "Holiday", circleBg: "bg-[#8A7996]", icon: PartyPopper },
  leave: { label: "Leave", circleBg: "bg-[#4F7286]", icon: CalendarOff },
};

export function AttendanceDayCard({ entry, footer }: { entry: DayEntry; footer?: ReactNode }) {
  const day = new Date(entry.date + "T00:00:00");
  const weekday = formatWeekday(day);
  const style = STATUS_STYLES[entry.status];
  const Icon = style.icon;

  const extraName = entry.holidayName
    ? entry.holidayName
    : entry.leaveInfo
      ? `${entry.leaveInfo.leaveTypeName}${entry.leaveInfo.isHalfDay ? " (half day)" : ""}`
      : null;

  const unpaidDays = entry.leaveInfo?.unpaidDays ?? 0;
  const showPunchRows = Boolean(entry.attendance?.punch_in);
  const hoursLabel = workedHours(entry.attendance?.punch_in ?? null, entry.attendance?.punch_out ?? null);

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <Card className="p-3.5">
        <div className="flex items-center gap-3">
          <div
            className={`flex size-11 shrink-0 flex-col items-center justify-center rounded-full text-white ${style.circleBg}`}
          >
            {showPunchRows ? (
              <>
                <span className="font-display tabular-nums text-xs font-semibold leading-none">
                  {String(day.getDate()).padStart(2, "0")}
                </span>
                <span className="mt-0.5 text-[9px] uppercase leading-none opacity-80">
                  {weekday.slice(0, 2)}
                </span>
              </>
            ) : (
              <Icon className="size-4" strokeWidth={1.9} />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[var(--text)]">
              {showPunchRows ? `${weekday}, ${String(day.getDate()).padStart(2, "0")}${entry.shiftName ? ` · ${entry.shiftName}` : ""}` : extraName ?? style.label}
            </p>
            {showPunchRows ? (
              <p className="tabular-nums mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <LogIn className="size-3" /> {formatTime(entry.attendance?.punch_in ?? null)}
                <span className="opacity-40">·</span>
                <LogOut className="size-3" /> {formatTime(entry.attendance?.punch_out ?? null)}
              </p>
            ) : (
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                {weekday}, {String(day.getDate()).padStart(2, "0")}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
            <span className="font-display tabular-nums text-sm font-semibold text-[var(--text)]">
              {showPunchRows ? hoursLabel : style.label}
            </span>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {entry.isLate ? "Late" : showPunchRows ? style.label : "No punch"}
            </span>
            {entry.attendance?.is_corrected && (
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Corrected</span>
            )}
            {unpaidDays > 0 && (
              <span className="text-[11px] font-semibold text-[#782E38] dark:text-[#F0C8CD]">
                {unpaidDays === 1 ? "Without pay" : "Half without pay"}
              </span>
            )}
          </div>
        </div>
        {footer && <div className="mt-2.5 border-t border-[var(--border)] pt-2.5">{footer}</div>}
      </Card>
    </motion.div>
  );
}
