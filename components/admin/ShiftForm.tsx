"use client";

import { useState } from "react";
import { WorkingDaysField } from "@/components/admin/WorkingDaysField";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { MAX_SHIFT_NAME, shiftMinutes } from "@/lib/schedule";
import type { Shift } from "@/lib/database.types";

export type ShiftFormValues = Pick<Shift, "name" | "start_time" | "end_time" | "working_days">;

export function ShiftForm({
  initial,
  submitting,
  onSubmit,
}: {
  initial: Shift | null;
  submitting: boolean;
  onSubmit: (values: ShiftFormValues) => void;
}) {
  const [values, setValues] = useState<ShiftFormValues>({
    name: initial?.name ?? "",
    start_time: initial?.start_time.slice(0, 5) ?? "09:30",
    end_time: initial?.end_time.slice(0, 5) ?? "18:30",
    working_days: initial?.working_days ?? [1, 2, 3, 4, 5, 6],
  });
  const set = (change: Partial<ShiftFormValues>) => setValues((v) => ({ ...v, ...change }));

  const { start_time, end_time } = values;
  const endsNextDay =
    Boolean(start_time && end_time && start_time !== end_time) &&
    shiftMinutes({ start: start_time, end: end_time }).overnight;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
      }}
      className="flex flex-col gap-3"
    >
      <Field label="Shift name">
        <input
          className={inputClass}
          value={values.name}
          maxLength={MAX_SHIFT_NAME}
          placeholder="e.g. Night"
          onChange={(e) => set({ name: e.target.value })}
          required
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start time">
          <input
            className={inputClass}
            type="time"
            value={start_time}
            onChange={(e) => set({ start_time: e.target.value })}
            required
          />
        </Field>
        <Field label="End time">
          <input
            className={inputClass}
            type="time"
            value={end_time}
            onChange={(e) => set({ end_time: e.target.value })}
            required
          />
        </Field>
      </div>
      {endsNextDay && (
        <p className="-mt-1 text-[11px] text-[var(--text-muted)]">
          Ends the next morning. The whole shift counts for the day it starts.
        </p>
      )}
      <WorkingDaysField value={values.working_days} onChange={(working_days) => set({ working_days })} />
      {initial && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Past late marks stay as they are. Changing working days also changes past absences, so add a new shift if
          the old days should be kept.
        </p>
      )}
      <Button type="submit" fullWidth loading={submitting} className="mt-1">
        {initial ? "Save changes" : "Add shift"}
      </Button>
    </form>
  );
}
