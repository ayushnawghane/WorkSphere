"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Clock, Plus, RotateCcw } from "lucide-react";
import { ReminderSettings } from "@/components/admin/ReminderSettings";
import { ShiftForm, type ShiftFormValues } from "@/components/admin/ShiftForm";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { formatHours } from "@/lib/schedule";
import { formatWorkingDays } from "@/lib/utils";
import type { Shift } from "@/lib/database.types";

type ShiftWithPeople = Shift & { people: number };

export default function AdminShiftsPage() {
  const { show } = useToast();
  const [shifts, setShifts] = useState<ShiftWithPeople[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ShiftWithPeople | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/shifts");
      const data = await res.json();
      if (!res.ok) throw new Error(data.msg);
      setShifts(data.shifts);
    } catch (err) {
      show((err instanceof Error && err.message) || "Could not load shifts.", "error");
    } finally {
      setLoading(false);
    }
  }, [show]);

  useEffect(() => {
    load();
  }, [load]);

  const send = async (body: unknown, shift: Shift | null, done: string) => {
    setSubmitting(true);
    try {
      const res = await fetch(shift ? `/api/admin/shifts/${shift.id}` : "/api/admin/shifts", {
        method: shift ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Something went wrong.", "error");
        return;
      }
      show(done, "success");
      setSheetOpen(false);
      await load();
    } catch {
      show("Network error, please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const toggle = (shift: ShiftWithPeople) => {
    if (
      shift.is_active &&
      !confirm(
        `Switch off "${shift.name}"? It can't be given to anyone new. ${
          shift.people ? "People who already have it keep it until you move them." : ""
        }`.trim()
      )
    ) {
      return;
    }
    send({ is_active: !shift.is_active }, shift, shift.is_active ? "Shift switched off" : "Shift switched on");
  };

  const open = (shift: ShiftWithPeople | null) => {
    setEditing(shift);
    setSheetOpen(true);
  };

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <PageHeader
        title="Shifts"
        subtitle="Give someone a shift from Employees. Without one, they follow their branch's hours."
        backHref="/admin"
        tourTarget="admin-shifts-header"
        action={
          <button
            type="button"
            onClick={() => open(null)}
            className="flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="size-3.5" /> Add shift
          </button>
        }
      />

      <div className="flex flex-col gap-2.5">
        {loading ? (
          Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)
        ) : shifts.length === 0 ? (
          <EmptyState icon={Clock} title="No shifts yet" description="Everyone follows their branch's hours." />
        ) : (
          shifts.map((shift) => (
            <Card key={shift.id} className="flex items-start justify-between gap-3 p-4">
              <button type="button" onClick={() => open(shift)} className="min-w-0 flex-1 text-left">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-[var(--text)]">{shift.name}</span>
                  {!shift.is_active && <Badge>Off</Badge>}
                </span>
                <span className="tabular-nums mt-1 block text-xs text-[var(--text-muted)]">
                  {formatHours({ start: shift.start_time, end: shift.end_time })}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                  {formatWorkingDays(shift.working_days)} · {shift.people} {shift.people === 1 ? "person" : "people"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => toggle(shift)}
                disabled={submitting}
                className="shrink-0 rounded-full p-2 text-slate-400 hover:bg-black/5 hover:text-slate-600 dark:hover:bg-white/10"
                aria-label={`Switch ${shift.is_active ? "off" : "on"} ${shift.name}`}
              >
                {shift.is_active ? <Ban className="size-4" /> : <RotateCcw className="size-4" />}
              </button>
            </Card>
          ))
        )}
      </div>

      <section className="flex flex-col gap-2.5">
        <h2 className="font-serif text-base font-bold text-[var(--text)]">Punch reminders</h2>
        <ReminderSettings />
      </section>

      <Sheet open={sheetOpen} title={editing ? "Edit shift" : "Add shift"} onClose={() => setSheetOpen(false)}>
        <ShiftForm
          key={editing?.id ?? "new"}
          initial={editing}
          submitting={submitting}
          onSubmit={(values: ShiftFormValues) =>
            send(values, editing, editing ? "Shift updated" : "Shift added")
          }
        />
      </Sheet>
    </div>
  );
}
