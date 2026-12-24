import { cn, WEEKDAY_LABELS } from "@/lib/utils";

/** A row of weekday buttons. Not a <Field>: a label can only belong to one control. */
export function WorkingDaysField({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  return (
    <div role="group" aria-label="Working days">
      <span className="mb-1.5 block text-xs font-semibold tracking-[0.01em] text-[var(--text-muted)]">
        Working days
      </span>
      <div className="flex flex-wrap gap-1.5">
        {WEEKDAY_LABELS.map((label, day) => {
          const selected = value.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={selected}
              onClick={() =>
                onChange(selected ? value.filter((d) => d !== day) : [...value, day].sort((a, b) => a - b))
              }
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                selected
                  ? "bg-brand-600 text-white"
                  : "bg-black/5 text-slate-500 dark:bg-white/10 dark:text-slate-400"
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
