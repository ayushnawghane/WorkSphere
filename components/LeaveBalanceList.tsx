import { formatDays, type LeaveBalance } from "@/lib/leave-balance";
import { formatDate } from "@/lib/utils";
import type { LeaveType } from "@/lib/database.types";

export interface LeaveTypeWithBalance extends LeaveType {
  balance: LeaveBalance;
}

/** Days left per leave type, with how the number was reached underneath. */
export function LeaveBalanceList({ leaveTypes }: { leaveTypes: LeaveTypeWithBalance[] }) {
  const year = leaveTypes[0]?.balance;

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-[var(--border)]">
        {leaveTypes.map(({ id, name, color, is_paid, balance }) => (
          <li key={id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--text)]">{name}</p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{explain(balance, is_paid)}</p>
              </div>
            </div>
            {is_paid && balance.available !== null && (
              <p className="shrink-0 text-right">
                <span className="font-display tabular-nums text-lg font-semibold text-[var(--text)]">
                  {balance.available}
                </span>
                <span className="block text-[11px] text-[var(--text-muted)]">left</span>
              </p>
            )}
          </li>
        ))}
      </ul>
      {year && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Leave year: {formatDate(`${year.yearStart}T00:00:00+05:30`)} to {formatDate(`${year.yearEnd}T00:00:00+05:30`)}
        </p>
      )}
    </div>
  );
}

function explain(balance: LeaveBalance, isPaid: boolean): string {
  if (!isPaid) return "Without pay";
  if (balance.quota === null) return `No limit, ${formatDays(balance.used)} used`;
  return [
    `${balance.quota} a year`,
    balance.carried > 0 && `${balance.carried} carried over`,
    balance.adjusted !== 0 && `${balance.adjusted > 0 ? "+" : "−"}${Math.abs(balance.adjusted)} adjusted`,
    `${balance.used} used`,
  ]
    .filter(Boolean)
    .join(", ");
}
