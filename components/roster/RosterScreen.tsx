"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Users } from "lucide-react";
import { BranchSearch, matchesFilter } from "@/components/ui/BranchSearch";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { addDays, formatHours } from "@/lib/schedule";
import { cn, formatDate, formatTimeOfDay, todayLocalDate, WEEKDAY_LABELS, weekdayOf } from "@/lib/utils";
import type { Shift } from "@/lib/database.types";
import type { RosterDay, RosterPerson, RosterWeek } from "@/lib/roster";

const longDate = (date: string) => formatDate(`${date}T00:00:00+05:30`);

/** "10 PM", "9:30 AM": as short as a small cell needs. */
const shortTime = (time: string) => formatTimeOfDay(time).replace(":00", "");

function describe(day: RosterDay): { short: string; full: string; tone: "work" | "leave" | "holiday" | "off" } {
  if (day.holidayName) return { short: "Hol", full: day.holidayName, tone: "holiday" };
  if (day.leaveName) return { short: "Leave", full: day.leaveName, tone: "leave" };
  if (!day.working || !day.hours) return { short: "Off", full: "Off", tone: "off" };
  return {
    short: shortTime(day.hours.start),
    full: `${day.shiftName ? `${day.shiftName}, ` : ""}${formatHours(day.hours)}`,
    tone: "work",
  };
}

const TONES = {
  work: "bg-[#2F3E6E] text-white",
  leave: "bg-[#4F7286]/20 text-[#365466] dark:bg-[#4F7286]/30 dark:text-[#C8DDE8]",
  holiday: "bg-[#8A7996]/20 text-[#5D4E68] dark:bg-[#8A7996]/30 dark:text-[#E3DCE8]",
  off: "bg-[var(--bg-subtle)] text-[var(--text-muted)]",
};

/**
 * One week of shifts per person. Admins see everyone, managers their own
 * team: the server decides who is included, so `area` only picks the URL.
 */
export function RosterScreen({ area }: { area: "admin" | "team" }) {
  const { show } = useToast();
  const endpoint = `/api/${area}/roster`;
  const today = todayLocalDate();
  // Weeks run Monday to Sunday.
  const [from, setFrom] = useState(() => addDays(today, -((weekdayOf(today) + 6) % 7)));
  const [week, setWeek] = useState<RosterWeek | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState({ search: "", branchId: "" });
  const [selected, setSelected] = useState<{ person: RosterPerson; day: RosterDay } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    fetch(`${endpoint}?from=${from}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.msg);
        if (!cancelled) setWeek(data);
      })
      .catch((err) => {
        if (cancelled) return;
        setFailed(true);
        show((err instanceof Error && err.message) || "Could not load the roster.", "error");
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint, from, version, show]);

  const move = (days: number) => {
    setWeek(null);
    setFrom((f) => addDays(f, days));
  };

  const people = (week?.people ?? []).filter((p) => matchesFilter(p, filter));
  const arrow =
    "rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

  return (
    <div className="flex flex-col gap-4 px-5 pt-6">
      <PageHeader
        title="Roster"
        subtitle="Tap a day to change someone's shift or give them a day off."
        backHref={`/${area}`}
        tourTarget={`${area}-roster-header`}
      />

      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous week" onClick={() => move(-7)} className={arrow}>
          <ChevronLeft className="size-4" />
        </button>
        <p className="tabular-nums text-sm font-semibold text-[var(--text)]" aria-live="polite">
          {longDate(from)} to {longDate(addDays(from, 6))}
        </p>
        <button type="button" aria-label="Next week" onClick={() => move(7)} className={arrow}>
          <ChevronRight className="size-4" />
        </button>
      </div>

      {week && week.people.length > 5 && (
        <BranchSearch people={week.people} value={filter} onChange={setFilter} />
      )}

      <div className="flex flex-col gap-2.5">
        {failed ? (
          <Button variant="secondary" fullWidth onClick={() => setVersion((v) => v + 1)}>
            Try again
          </Button>
        ) : !week ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)
        ) : people.length === 0 ? (
          <EmptyState icon={Users} title="Nobody to show" description="Try another name or branch." />
        ) : (
          people.map((person) => (
            <Card key={person.user_id} className="p-3.5">
              <p className="truncate text-sm font-semibold text-[var(--text)]">{person.employee_name}</p>
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                {[person.employee_code, person.branch_name].filter(Boolean).join(" · ")}
              </p>
              <div className="mt-2.5 grid grid-cols-7 gap-1">
                {person.days.map((day) => {
                  const { short, full, tone } = describe(day);
                  const past = day.date < today;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      disabled={past}
                      onClick={() => setSelected({ person, day })}
                      aria-label={`${person.employee_name}, ${longDate(day.date)}: ${full}${day.rostered ? ", changed on the roster" : ""}`}
                      title={full}
                      className={cn(
                        "relative flex h-14 min-w-0 flex-col items-center justify-center rounded-xl transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                        TONES[tone],
                        past ? "opacity-50" : "hover:opacity-85"
                      )}
                    >
                      <span className="text-[10px] font-medium">{WEEKDAY_LABELS[weekdayOf(day.date)]}</span>
                      <span className="tabular-nums mt-0.5 text-center text-[10px] font-semibold leading-tight">
                        {short}
                      </span>
                      {day.rostered && (
                        <span className="absolute right-1 top-1 size-1.5 rounded-full bg-[#D9828D]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </Card>
          ))
        )}
        {people.some((p) => p.days.some((d) => d.rostered)) && (
          <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <span className="size-1.5 rounded-full bg-[#D9828D]" /> Changed on the roster
          </p>
        )}
      </div>

      <Sheet
        open={Boolean(selected)}
        title={selected?.person.employee_name ?? ""}
        description={selected ? `${longDate(selected.day.date)}: ${describe(selected.day).full}` : undefined}
        onClose={() => setSelected(null)}
      >
        {selected && week && (
          <RosterForm
            key={`${selected.person.user_id}${selected.day.date}`}
            endpoint={endpoint}
            userId={selected.person.user_id}
            day={selected.day}
            shifts={week.shifts}
            onSaved={() => {
              setSelected(null);
              setVersion((v) => v + 1);
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

function RosterForm({
  endpoint,
  userId,
  day,
  shifts,
  onSaved,
}: {
  endpoint: string;
  userId: string;
  day: RosterDay;
  shifts: Shift[];
  onSaved: () => void;
}) {
  const { show } = useToast();
  const [start, setStart] = useState(day.date);
  const [end, setEnd] = useState(day.date);
  // "usual", "off", or a shift's id.
  const [choice, setChoice] = useState(day.rostered ? "usual" : "off");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const named = choice === "usual" || choice === "off";
    try {
      const res = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          start_date: start,
          end_date: end,
          choice: named ? choice : "shift",
          shift_id: named ? null : choice,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Something went wrong.", "error");
        return;
      }
      show("Roster saved", "success");
      onSaved();
    } catch {
      show("Network error, please try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="From">
          <input
            className={inputClass}
            type="date"
            min={todayLocalDate()}
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (e.target.value > end) setEnd(e.target.value);
            }}
            required
          />
        </Field>
        <Field label="To">
          <input
            className={inputClass}
            type="date"
            min={start}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            required
          />
        </Field>
      </div>
      <Field label="Change to">
        <select className={inputClass} value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="off">Day off</option>
          <option value="usual">Usual shift</option>
          {shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}, {formatHours({ start: s.start_time, end: s.end_time })}
            </option>
          ))}
        </select>
      </Field>
      <p className="text-[11px] text-[var(--text-muted)]">
        They get a notification. A company holiday stays a holiday whatever you choose.
      </p>
      <Button type="submit" fullWidth loading={saving}>
        Save
      </Button>
    </form>
  );
}
