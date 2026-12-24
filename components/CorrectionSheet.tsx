"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { canStillPunchOut, formatHours, shiftMinutes } from "@/lib/schedule";
import { formatDate, istMinutesSinceMidnight } from "@/lib/utils";
import type { DayEntry } from "@/lib/attendance";

/** UTC timestamp -> "HH:MM" in IST, the value a time input needs. */
function toTimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const minutes = istMinutesSinceMidnight(iso);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function CorrectionSheet({
  entry,
  onClose,
  onSubmitted,
}: {
  entry: DayEntry | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  return (
    <Sheet
      open={Boolean(entry)}
      title="Request correction"
      description={entry ? formatDate(`${entry.date}T00:00:00+05:30`) : undefined}
      onClose={onClose}
    >
      {entry && <CorrectionForm entry={entry} onSubmitted={onSubmitted} />}
    </Sheet>
  );
}

function CorrectionForm({ entry, onSubmitted }: { entry: DayEntry; onSubmitted: () => void }) {
  const { show } = useToast();
  const [punchIn, setPunchIn] = useState(toTimeInput(entry.attendance?.punch_in));
  const [punchOut, setPunchOut] = useState(toTimeInput(entry.attendance?.punch_out));
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const stillOpen = canStillPunchOut(entry.date, entry.hours, new Date());
  const overnight = entry.hours !== null && shiftMinutes(entry.hours).overnight;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/attendance/corrections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendance_date: entry.date, punch_in: punchIn, punch_out: punchOut, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Something went wrong.", "error");
        return;
      }
      show("Correction sent for approval", "success");
      onSubmitted();
    } catch {
      show("Network error, please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Punch in">
          <input
            className={inputClass}
            type="time"
            value={punchIn}
            onChange={(e) => setPunchIn(e.target.value)}
            required
          />
        </Field>
        <Field label="Punch out">
          <input
            className={inputClass}
            type="time"
            value={punchOut}
            onChange={(e) => setPunchOut(e.target.value)}
            required={!stillOpen}
          />
        </Field>
      </div>
      {overnight && entry.hours && (
        <p className="-mt-1 text-[11px] text-[var(--text-muted)]">
          This was a {formatHours(entry.hours)} shift, so morning times count as the next day.
        </p>
      )}
      {stillOpen && (
        <p className="-mt-1 text-[11px] text-[var(--text-muted)]">
          Leave punch out empty if you&apos;re still working. You can punch out as usual.
        </p>
      )}
      <Field label="Reason">
        <textarea
          className={`${inputClass} min-h-20 resize-none`}
          value={reason}
          maxLength={1000}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Forgot to punch out"
          required
        />
      </Field>
      <Button type="submit" fullWidth loading={submitting} className="mt-1">
        Send for approval
      </Button>
    </form>
  );
}
