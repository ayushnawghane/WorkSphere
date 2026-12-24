"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Field, inputClass } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { LEAVE_YEAR_OPTIONS } from "@/lib/leave-balance";

export function LeaveYearSetting() {
  const { show } = useToast();
  const [startMonth, setStartMonth] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/leave-settings")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.msg);
        setStartMonth(data.leave_year_start_month);
      })
      .catch((err) => show((err instanceof Error && err.message) || "Could not load leave settings.", "error"));
  }, [show]);

  const change = async (next: number) => {
    const label = LEAVE_YEAR_OPTIONS.find((o) => o.startMonth === next)?.label;
    if (
      !confirm(
        `Change the leave year to ${label}? Everyone's current balance is worked out again for the new year. Leave that is already approved keeps its paid and unpaid days.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/leave-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leave_year_start_month: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Something went wrong.", "error");
        return;
      }
      setStartMonth(data.leave_year_start_month);
      show("Leave year updated", "success");
    } catch {
      show("Network error, please try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  if (startMonth === null) return <Skeleton className="h-24 w-full rounded-2xl" />;

  return (
    <Card className="p-4">
      <Field label="Leave year" hint="Yearly limits and carry-over follow this.">
        <select
          className={inputClass}
          value={startMonth}
          disabled={saving}
          onChange={(e) => change(Number(e.target.value))}
        >
          {LEAVE_YEAR_OPTIONS.map((o) => (
            <option key={o.startMonth} value={o.startMonth}>
              {o.label}
            </option>
          ))}
        </select>
      </Field>
    </Card>
  );
}
