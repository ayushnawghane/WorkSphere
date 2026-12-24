"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Plus, X, CalendarOff } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClass } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";
import { formatDays } from "@/lib/leave-balance";
import { LeaveBalanceList, type LeaveTypeWithBalance } from "@/components/LeaveBalanceList";
import type { LeaveRequest, LeaveType } from "@/lib/database.types";

interface LeaveRequestWithSplit extends LeaveRequest {
  leave_type_name: string;
  paid_days: number;
  unpaid_days: number;
}

const STATUS_TONE: Record<LeaveRequest["status"], BadgeTone> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
};

export function LeaveScreen() {
  const router = useRouter();
  const { show } = useToast();

  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeWithBalance[]>([]);
  const [requests, setRequests] = useState<LeaveRequestWithSplit[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const fetchAll = async () => {
    try {
      const res = await fetch("/api/leave");
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Could not load leave requests.", "error");
        return;
      }
      setLeaveTypes(data.leaveTypes ?? []);
      setRequests(data.requests ?? []);
    } catch {
      show("Network error — couldn't load leave requests.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (values: {
    leave_type_id: string;
    start_date: string;
    end_date: string;
    is_half_day: boolean;
    reason: string;
  }) => {
    setSubmitting(true);
    const res = await fetch("/api/leave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      show(data.msg || "Something went wrong.", "error");
      return;
    }
    show("Leave request submitted", "success");
    setSheetOpen(false);
    fetchAll();
  };

  const cancel = async (id: string) => {
    if (!confirm("Cancel this leave request?")) return;
    setCancellingId(id);
    const res = await fetch(`/api/leave/${id}`, { method: "DELETE" });
    const data = await res.json();
    setCancellingId(null);
    if (!res.ok) {
      show(data.msg || "Something went wrong.", "error");
      return;
    }
    show("Leave request cancelled", "success");
    fetchAll();
  };

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <PageHeader
        title="Leave"
        subtitle="Apply for time off and track approvals"
        action={
          <Button
            size="sm"
            data-tour="leave-apply-button"
            onClick={() => setSheetOpen(true)}
            className="rounded-full"
          >
            <Plus className="size-3.5" /> Apply
          </Button>
        }
      />

      {loading ? (
        <Skeleton className="h-20 w-full rounded-2xl" />
      ) : leaveTypes.length > 0 ? (
        <Card data-tour="leave-quota" className="p-4">
          <LeaveBalanceList leaveTypes={leaveTypes} />
        </Card>
      ) : null}

      <div className="flex flex-col gap-2.5">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)
        ) : requests.length === 0 ? (
          <EmptyState
            icon={CalendarOff}
            title="No leave requests yet"
            description="Apply for full-day or half-day leave whenever you need time off."
          />
        ) : (
          requests.map((req) => (
            <motion.div key={req.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <Card className="flex flex-col gap-1.5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-[var(--text)]">
                    {req.leave_type_name}
                  </p>
                  <Badge tone={STATUS_TONE[req.status]} className="capitalize">
                    {req.status}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {req.start_date === req.end_date
                    ? formatDate(req.start_date + "T00:00:00")
                    : `${formatDate(req.start_date + "T00:00:00")} – ${formatDate(req.end_date + "T00:00:00")}`}
                  {req.is_half_day ? " (half day)" : ""}
                  {" · "}
                  {formatDays(req.paid_days + req.unpaid_days)}
                </p>
                {req.unpaid_days > 0 && req.status !== "rejected" && (
                  <p className="text-xs font-semibold text-[#782E38] dark:text-[#F0C8CD]">
                    {req.paid_days > 0
                      ? `${formatDays(req.paid_days)} paid, ${formatDays(req.unpaid_days)} without pay`
                      : "Without pay"}
                  </p>
                )}
                {req.reason && <p className="text-xs text-[var(--text-muted)]">&ldquo;{req.reason}&rdquo;</p>}
                {req.review_note && (
                  <p className="text-xs text-[var(--text-muted)]">Note: &ldquo;{req.review_note}&rdquo;</p>
                )}
                {req.status === "pending" && (
                  <button
                    onClick={() => cancel(req.id)}
                    disabled={cancellingId === req.id}
                    className="mt-1 flex w-fit items-center gap-1 text-xs font-medium text-rose-600 disabled:opacity-50 dark:text-rose-400"
                  >
                    <X className="size-3.5" /> Cancel request
                  </button>
                )}
              </Card>
            </motion.div>
          ))
        )}
      </div>

      <Sheet open={sheetOpen} title="Apply for leave" onClose={() => setSheetOpen(false)}>
        <LeaveRequestForm leaveTypes={leaveTypes} submitting={submitting} onSubmit={submit} />
      </Sheet>
    </div>
  );
}

function LeaveRequestForm({
  leaveTypes,
  submitting,
  onSubmit,
}: {
  leaveTypes: LeaveType[];
  submitting: boolean;
  onSubmit: (values: {
    leave_type_id: string;
    start_date: string;
    end_date: string;
    is_half_day: boolean;
    reason: string;
  }) => void;
}) {
  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id ?? "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!leaveTypeId && leaveTypes.length > 0) {
      setLeaveTypeId(leaveTypes[0].id);
    }
  }, [leaveTypeId, leaveTypes]);

  const singleDay = startDate !== "" && startDate === endDate;

  if (leaveTypes.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-[var(--text-muted)]">
        No leave types have been configured yet. Please contact your administrator.
      </p>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          leave_type_id: leaveTypeId,
          start_date: startDate,
          end_date: endDate,
          is_half_day: singleDay && isHalfDay,
          reason,
        });
      }}
      className="flex flex-col gap-3"
    >
      <Field label="Leave type">
        <select
          className={inputClass}
          value={leaveTypeId}
          onChange={(e) => setLeaveTypeId(e.target.value)}
          required
        >
          <option value="" disabled>
            Select a leave type
          </option>
          {leaveTypes.map((lt) => (
            <option key={lt.id} value={lt.id}>
              {lt.name} {lt.is_paid ? "" : "(Unpaid)"}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Start date">
          <input
            className={inputClass}
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (!endDate || e.target.value > endDate) setEndDate(e.target.value);
            }}
            required
          />
        </Field>
        <Field label="End date">
          <input
            className={inputClass}
            type="date"
            value={endDate}
            min={startDate}
            onChange={(e) => {
              const nextEnd = e.target.value;
              setEndDate(nextEnd);
              if (nextEnd !== startDate) setIsHalfDay(false);
            }}
            required
          />
        </Field>
      </div>

      {singleDay && (
        <label className="flex items-center gap-2 text-sm text-[var(--text)]">
          <input
            type="checkbox"
            checked={isHalfDay}
            onChange={(e) => setIsHalfDay(e.target.checked)}
            className="size-4 rounded accent-brand-600"
          />
          Half day
        </label>
      )}

      <LeaveCost
        leaveType={leaveTypes.find((lt) => lt.id === leaveTypeId)}
        startDate={startDate}
        endDate={endDate}
        isHalfDay={singleDay && isHalfDay}
      />

      <Field label="Reason (optional)">
        <textarea
          className={`${inputClass} min-h-20 resize-none`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>

      <Button type="submit" fullWidth loading={submitting} disabled={!leaveTypeId} className="mt-2">
        Submit request
      </Button>
    </form>
  );
}

/** Tells the employee, before they apply, how many of the days will be paid. */
function LeaveCost({
  leaveType,
  startDate,
  endDate,
  isHalfDay,
}: {
  leaveType: LeaveType | undefined;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
}) {
  const [cost, setCost] = useState<{ paid: number; unpaid: number } | null>(null);
  const leaveTypeId = leaveType?.id;

  useEffect(() => {
    setCost(null);
    if (!leaveTypeId || !startDate || !endDate || endDate < startDate) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({
        leave_type_id: leaveTypeId,
        start_date: startDate,
        end_date: endDate,
        is_half_day: String(isHalfDay),
      });
      try {
        const res = await fetch(`/api/leave/preview?${params}`, { signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json();
        setCost({ paid: data.paid_days, unpaid: data.unpaid_days });
      } catch {
        // Only a hint: the request can still be sent, and is checked again then.
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [leaveTypeId, startDate, endDate, isHalfDay]);

  let message: string | null = null;
  const total = cost ? cost.paid + cost.unpaid : 0;
  if (cost && total === 0) {
    message = "These dates are already weekly offs or holidays, so no leave is needed.";
  } else if (cost && !leaveType?.is_paid) {
    message = `${formatDays(total)}. This leave type is without pay.`;
  } else if (cost && cost.unpaid > 0) {
    message =
      cost.paid > 0
        ? `Your balance covers ${cost.paid} of these ${formatDays(total)}. The other ${formatDays(cost.unpaid)} will be leave without pay.`
        : `You have no ${leaveType?.name ?? "leave"} left. ${total === 1 ? "This day" : `All ${formatDays(total)}`} will be leave without pay.`;
  } else if (cost) {
    message = `${formatDays(total)}, covered by your balance. Weekly offs and holidays aren't counted.`;
  }

  return (
    <div aria-live="polite">
      {message && (
        <p
          className={
            cost && (cost.unpaid > 0 || total === 0)
              ? "rounded-xl bg-[#8C3B46]/10 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-[#782E38] dark:bg-[#8C3B46]/35 dark:text-[#F0C8CD]"
              : "rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-muted)]"
          }
        >
          {message}
        </p>
      )}
    </div>
  );
}
