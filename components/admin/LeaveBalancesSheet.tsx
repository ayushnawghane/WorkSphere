"use client";

import { useCallback, useEffect, useState } from "react";
import { LeaveBalanceList, type LeaveTypeWithBalance } from "@/components/LeaveBalanceList";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";
import { formatDays } from "@/lib/leave-balance";
import type { LeaveAdjustment } from "@/lib/database.types";

interface Balances {
  leaveTypes: LeaveTypeWithBalance[];
  adjustments: Array<LeaveAdjustment & { leave_type_name: string }>;
}

export function LeaveBalancesSheet({
  employee,
  onClose,
}: {
  employee: { id: string; full_name: string } | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={Boolean(employee)} title="Leave balances" description={employee?.full_name} onClose={onClose}>
      {employee && <LeaveBalances employeeId={employee.id} />}
    </Sheet>
  );
}

function LeaveBalances({ employeeId }: { employeeId: string }) {
  const { show } = useToast();
  const endpoint = `/api/admin/employees/${employeeId}/leave-balances`;
  const [data, setData] = useState<Balances | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(endpoint);
      if (!res.ok) throw new Error();
      setData(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [endpoint]);

  useEffect(() => {
    load();
  }, [load]);

  if (failed) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <p className="text-sm text-[var(--text-muted)]">Could not load leave balances.</p>
        <Button size="sm" variant="secondary" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }
  if (!data) return <Skeleton className="h-40 w-full rounded-2xl" />;

  const limited = data.leaveTypes.filter((lt) => lt.balance.quota !== null);

  return (
    <div className="flex flex-col gap-5">
      {data.leaveTypes.length === 0 ? (
        <p className="py-4 text-center text-sm text-[var(--text-muted)]">Add a leave type first.</p>
      ) : (
        <LeaveBalanceList leaveTypes={data.leaveTypes} />
      )}

      {limited.length > 0 && (
        <AdjustmentForm
          endpoint={endpoint}
          leaveTypes={limited}
          onSaved={() => {
            show("Balance updated", "success");
            load();
          }}
        />
      )}

      {data.adjustments.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold text-[var(--text-muted)]">Past adjustments</h3>
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {data.adjustments.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 py-2 text-xs">
                <span className="min-w-0">
                  <span className="block font-medium text-[var(--text)]">{a.leave_type_name}</span>
                  <span className="block break-words text-[var(--text-muted)]">
                    {formatDate(a.created_at)} · {a.note}
                  </span>
                </span>
                <span className="tabular-nums shrink-0 font-semibold text-[var(--text)]">
                  {a.days > 0 ? "+" : "−"}
                  {formatDays(Math.abs(a.days))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function AdjustmentForm({
  endpoint,
  leaveTypes,
  onSaved,
}: {
  endpoint: string;
  leaveTypes: LeaveTypeWithBalance[];
  onSaved: () => void;
}) {
  const { show } = useToast();
  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0].id);
  const [direction, setDirection] = useState<"add" | "remove">("add");
  const [days, setDays] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leave_type_id: leaveTypeId,
          days: direction === "add" ? Number(days) : -Number(days),
          note,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        show(body.msg || "Something went wrong.", "error");
        return;
      }
      setDays("");
      setNote("");
      onSaved();
    } catch {
      show("Network error, please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-[var(--text)]">Adjust this leave year</h3>
      <Field label="Leave type">
        <select className={inputClass} value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)}>
          {leaveTypes.map((lt) => (
            <option key={lt.id} value={lt.id}>
              {lt.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Change">
          <select
            className={inputClass}
            value={direction}
            onChange={(e) => setDirection(e.target.value as "add" | "remove")}
          >
            <option value="add">Add days</option>
            <option value="remove">Remove days</option>
          </select>
        </Field>
        <Field label="Days">
          <input
            className={inputClass}
            type="number"
            inputMode="decimal"
            min="0.5"
            max="365"
            step="0.5"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            required
          />
        </Field>
      </div>
      <Field label="Note">
        <input
          className={inputClass}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Opening balance"
          required
        />
      </Field>
      <Button type="submit" fullWidth loading={submitting}>
        Save adjustment
      </Button>
    </form>
  );
}
