import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { formatHours } from "@/lib/schedule";
import { formatTime, formatTimeOfDay } from "@/lib/utils";
import type { BoardEntry, BoardStatus } from "@/lib/day-board";

export const BOARD_GROUPS: Array<{ status: BoardStatus; label: string; tone: BadgeTone }> = [
  { status: "waiting", label: "Not in yet", tone: "danger" },
  { status: "late", label: "Late", tone: "warning" },
  { status: "in", label: "In", tone: "success" },
  { status: "leave", label: "On leave", tone: "info" },
  { status: "done", label: "Done", tone: "brand" },
  { status: "off", label: "Off", tone: "neutral" },
];

/** What the line under the name says: times if they punched, otherwise why not. */
function detail(p: BoardEntry): string {
  if (p.punch_in) {
    return `In ${formatTime(p.punch_in)}${p.punch_out ? `, out ${formatTime(p.punch_out)}` : ""}`;
  }
  if (p.status === "waiting" && p.hours) {
    return `${p.overdue ? "Was due" : "Due"} ${formatTimeOfDay(p.hours.start)}`;
  }
  if (p.status === "leave") return `${p.leave_name ?? "Leave"}${p.is_half_day ? ", half day" : ""}`;
  if (p.holiday_name) return p.holiday_name;
  return p.employee_code;
}

export function BoardRow({ person }: { person: BoardEntry }) {
  const { label, tone } = BOARD_GROUPS.find((g) => g.status === person.status)!;
  // Someone due later today isn't a problem yet.
  const early = person.status === "waiting" && !person.overdue;
  const where = [person.branch_name, person.shift_name && person.hours && `${person.shift_name}, ${formatHours(person.hours)}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card className="flex items-center justify-between gap-3 p-3.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-[var(--text)]">{person.employee_name}</p>
        <p className="tabular-nums mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{detail(person)}</p>
        {where && <p className="tabular-nums truncate text-[11px] text-[var(--text-muted)]">{where}</p>}
      </div>
      <Badge tone={early ? "neutral" : tone} className="shrink-0">
        {person.status === "done" && person.is_late ? "Done, came late" : label}
      </Badge>
    </Card>
  );
}
