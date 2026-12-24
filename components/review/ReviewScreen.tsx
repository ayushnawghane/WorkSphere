"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, X, ClipboardX } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { cn, formatDate, formatTime } from "@/lib/utils";
import { formatDays } from "@/lib/leave-balance";
import type { Branch } from "@/lib/database.types";
import type { CorrectionForReview, LeaveRequestForReview } from "@/lib/reviews";
import type { EmployeeWithEmail } from "@/components/admin/EmployeeForm";

type Status = "pending" | "approved" | "rejected";
type ReviewItem = LeaveRequestForReview | CorrectionForReview;

const STATUS_TONE: Record<Status, BadgeTone> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
};

const STATUS_FILTERS: Array<{ value: Status | ""; label: string }> = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All" },
];

const KINDS = {
  "leave-requests": {
    title: "Leave Requests",
    noun: "Leave",
    empty: "No leave requests here",
    responseKey: "requests",
  },
  corrections: {
    title: "Corrections",
    noun: "Correction",
    empty: "No correction requests here",
    responseKey: "corrections",
  },
} as const;

/**
 * Approve/reject list for leave and attendance corrections. Admins see the
 * whole organization with filters; managers see their own team. The server
 * decides who is included, so `area` only picks the URL and the filters.
 */
export function ReviewScreen({ kind, area }: { kind: keyof typeof KINDS; area: "admin" | "team" }) {
  const { show } = useToast();
  const { title, noun, empty, responseKey } = KINDS[kind];
  const endpoint = `/api/${area}/${kind}`;

  const [status, setStatus] = useState<Status | "">("pending");
  const [branchId, setBranchId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejecting, setRejecting] = useState<ReviewItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (branchId) params.set("branch_id", branchId);
    if (employeeId) params.set("employee_id", employeeId);

    fetch(`${endpoint}?${params}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.msg);
        return data;
      })
      .then((data) => {
        if (!cancelled) setItems(data[responseKey] ?? []);
      })
      .catch((err) => {
        if (cancelled) return;
        setItems([]);
        show((err instanceof Error && err.message) || "Could not load requests.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [endpoint, responseKey, status, branchId, employeeId, version, show]);

  const decide = async (item: ReviewItem, decision: "approved" | "rejected", note?: string) => {
    setBusyId(item.id);
    try {
      const res = await fetch(`${endpoint}/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: decision, review_note: note || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Something went wrong.", "error");
        return;
      }
      show(`${noun} ${decision}`, "success");
      setRejecting(null);
      setVersion((v) => v + 1);
    } catch {
      show("Network error, please try again.", "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <PageHeader title={title} backHref={`/${area}`} tourTarget={`${area}-${kind}-header`} />

      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s.label}
              type="button"
              aria-pressed={status === s.value}
              onClick={() => setStatus(s.value)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                status === s.value
                  ? "bg-brand-600 text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        {area === "admin" && (
          <AdminFilters
            branchId={branchId}
            employeeId={employeeId}
            onBranchChange={setBranchId}
            onEmployeeChange={setEmployeeId}
          />
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)
        ) : items.length === 0 ? (
          <EmptyState
            icon={ClipboardX}
            title={empty}
            description={status === "pending" ? "Nothing is waiting for you." : "Try another filter."}
          />
        ) : (
          items.map((item) => (
            <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <Card className="flex flex-col gap-2.5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text)]">{item.employee_name}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {item.employee_code}
                      {item.branch_name ? ` · ${item.branch_name}` : ""}
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[item.status]} className="capitalize">
                    {item.status}
                  </Badge>
                </div>

                {"leave_type_id" in item ? <LeaveDetails item={item} /> : <CorrectionDetails item={item} />}

                {item.reason && <p className="text-xs text-[var(--text-muted)]">&ldquo;{item.reason}&rdquo;</p>}
                {item.review_note && (
                  <p className="text-xs text-[var(--text-muted)]">Note: &ldquo;{item.review_note}&rdquo;</p>
                )}

                {item.status === "pending" && (
                  <div className="mt-0.5 flex gap-2">
                    <Button
                      variant="secondary"
                      className="flex-1"
                      loading={busyId === item.id}
                      onClick={() => decide(item, "approved")}
                    >
                      <Check className="size-4" /> Approve
                    </Button>
                    <Button
                      variant="danger"
                      className="flex-1"
                      disabled={busyId === item.id}
                      onClick={() => setRejecting(item)}
                    >
                      <X className="size-4" /> Reject
                    </Button>
                  </div>
                )}
              </Card>
            </motion.div>
          ))
        )}
      </div>

      <Sheet
        open={Boolean(rejecting)}
        title={`Reject request from ${rejecting?.employee_name ?? ""}`}
        onClose={() => setRejecting(null)}
      >
        <RejectForm
          busy={busyId !== null && busyId === rejecting?.id}
          onReject={(note) => rejecting && decide(rejecting, "rejected", note)}
        />
      </Sheet>
    </div>
  );
}

function LeaveDetails({ item }: { item: LeaveRequestForReview }) {
  const total = item.paid_days + item.unpaid_days;
  const day = (date: string) => formatDate(`${date}T00:00:00+05:30`);

  return (
    <div className="flex flex-col gap-1 text-sm text-[var(--text)]">
      <p>
        <span className="font-medium">{item.leave_type_name}</span>
        {" · "}
        {item.start_date === item.end_date ? day(item.start_date) : `${day(item.start_date)} – ${day(item.end_date)}`}
        {" · "}
        {formatDays(total)}
      </p>
      {item.unpaid_days > 0 && item.status !== "rejected" && (
        <p className="text-xs font-semibold text-[#782E38] dark:text-[#F0C8CD]">
          {item.paid_days > 0
            ? `${formatDays(item.paid_days)} paid, ${formatDays(item.unpaid_days)} without pay`
            : "All without pay"}
        </p>
      )}
    </div>
  );
}

function CorrectionDetails({ item }: { item: CorrectionForReview }) {
  const requestedOut = item.requested_out ?? item.recorded_out;

  return (
    <div className="flex flex-col gap-2 text-sm text-[var(--text)]">
      <p className="font-medium">{formatDate(`${item.attendance_date}T00:00:00+05:30`)}</p>
      <dl className="grid grid-cols-2 gap-2">
        <Times label={item.status === "approved" ? "Before" : "Recorded"} from={item.recorded_in} to={item.recorded_out} />
        <Times label="Requested" from={item.requested_in} to={requestedOut} strong />
      </dl>
    </div>
  );
}

function Times({
  label,
  from,
  to,
  strong,
}: {
  label: string;
  from: string | null;
  to: string | null;
  strong?: boolean;
}) {
  const row = (name: string, value: string | null): ReactNode => (
    <span className="flex justify-between gap-2">
      <span className="text-[var(--text-muted)]">{name}</span>
      <span className={cn("tabular-nums", strong ? "font-semibold" : "font-medium")}>
        {value ? formatTime(value) : "None"}
      </span>
    </span>
  );

  return (
    <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2">
      <dt className="text-[11px] font-semibold text-[var(--text-muted)]">{label}</dt>
      <dd className="mt-1 flex flex-col gap-0.5 text-xs">
        {row("In", from)}
        {row("Out", to)}
      </dd>
    </div>
  );
}

function AdminFilters({
  branchId,
  employeeId,
  onBranchChange,
  onEmployeeChange,
}: {
  branchId: string;
  employeeId: string;
  onBranchChange: (id: string) => void;
  onEmployeeChange: (id: string) => void;
}) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [employees, setEmployees] = useState<EmployeeWithEmail[]>([]);

  useEffect(() => {
    Promise.all([fetch("/api/admin/branches"), fetch("/api/admin/employees")])
      .then(async ([branchRes, employeeRes]) => {
        if (!branchRes.ok || !employeeRes.ok) return;
        setBranches((await branchRes.json()).branches ?? []);
        setEmployees((await employeeRes.json()).employees ?? []);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="flex gap-2">
      <select
        aria-label="Branch"
        value={branchId}
        onChange={(e) => onBranchChange(e.target.value)}
        className={cn(inputClass, "min-w-0 flex-1")}
      >
        <option value="">All branches</option>
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <select
        aria-label="Employee"
        value={employeeId}
        onChange={(e) => onEmployeeChange(e.target.value)}
        className={cn(inputClass, "min-w-0 flex-1")}
      >
        <option value="">All employees</option>
        {employees.map((e) => (
          <option key={e.id} value={e.id}>
            {e.full_name}
          </option>
        ))}
      </select>
    </div>
  );
}

function RejectForm({ busy, onReject }: { busy: boolean; onReject: (note: string) => void }) {
  const [note, setNote] = useState("");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onReject(note);
      }}
      className="flex flex-col gap-3"
    >
      <Field label="Note to employee (optional)">
        <textarea
          className={`${inputClass} min-h-20 resize-none`}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <Button type="submit" variant="danger" fullWidth loading={busy}>
        Reject request
      </Button>
    </form>
  );
}
