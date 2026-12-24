"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, inputClass } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { MAX_REMINDER_MINUTES } from "@/lib/schedule";

interface Settings {
  punch_reminders_enabled: boolean;
  punch_in_reminder_minutes: number | string;
  punch_out_reminder_minutes: number | string;
}

export function ReminderSettings() {
  const { show } = useToast();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/reminder-settings")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.msg);
        setSettings(data);
      })
      .catch((err) => {
        setFailed(true);
        show((err instanceof Error && err.message) || "Could not load reminder settings.", "error");
      });
  }, [show]);

  if (failed) return null;
  if (!settings) return <Skeleton className="h-48 w-full rounded-2xl" />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/reminder-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Something went wrong.", "error");
        return;
      }
      setSettings(data);
      show("Reminders saved", "success");
    } catch {
      show("Network error, please try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  const minutes = (key: "punch_in_reminder_minutes" | "punch_out_reminder_minutes", label: string) => (
    <Field label={label}>
      <input
        className={inputClass}
        type="number"
        min={0}
        max={MAX_REMINDER_MINUTES}
        step={1}
        value={settings[key]}
        disabled={!settings.punch_reminders_enabled}
        onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
        required
      />
    </Field>
  );

  return (
    <Card className="p-4">
      <form onSubmit={save} className="flex flex-col gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
          <input
            type="checkbox"
            checked={settings.punch_reminders_enabled}
            onChange={(e) => setSettings({ ...settings, punch_reminders_enabled: e.target.checked })}
            className="size-4 rounded accent-brand-600"
          />
          Remind people who miss a punch
        </label>
        <div className="grid grid-cols-2 gap-3">
          {minutes("punch_in_reminder_minutes", "Minutes after start")}
          {minutes("punch_out_reminder_minutes", "Minutes after end")}
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          One reminder for punching in and one for punching out, in the app and as a push notification. Nobody is
          reminded on a day off, a holiday or full-day leave.
        </p>
        <Button type="submit" variant="secondary" fullWidth loading={saving}>
          Save reminders
        </Button>
      </form>
    </Card>
  );
}
