import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AttendanceCorrection, Database, LeaveRequest } from "@/lib/database.types";
import { notify } from "@/lib/notifications";
import { fetchAllPages, idsForFilter } from "@/lib/supabase/admin";
import { loadLeaveBook } from "@/lib/leave-data";
import { approvedBreakdown, breakdownTotals, formatDays } from "@/lib/leave-balance";
import { formatDate, formatTime } from "@/lib/utils";
import { isUuid, readJsonBody } from "@/lib/validation";

type Admin = SupabaseClient<Database>;

/**
 * Who is reviewing, and whose requests they may touch. Admin routes pass
 * `userIds: null` (everyone in the organization); team routes pass the
 * manager's direct reports.
 */
export interface ReviewScope {
  organizationId: string;
  reviewerId: string;
  userIds: string[] | null;
}

const MAX_REVIEW_NOTE_LENGTH = 1000;
const STATUSES = ["pending", "approved", "rejected"] as const;
type Status = (typeof STATUSES)[number];

interface EmployeeSummary {
  employee_name: string;
  employee_code: string;
  branch_name: string | null;
}

export interface LeaveRequestForReview extends LeaveRequest, EmployeeSummary {
  leave_type_name: string;
  leave_type_is_paid: boolean;
  /** Fixed for approved requests, worked out from today's balance for the rest. */
  paid_days: number;
  unpaid_days: number;
}

export interface CorrectionForReview extends AttendanceCorrection, EmployeeSummary {
  /** Times before the correction: live for a waiting request, saved for an approved one. */
  recorded_in: string | null;
  recorded_out: string | null;
}

const fail = (msg: string, status: number) => NextResponse.json({ msg }, { status });

/** Turns the page's filters into the exact set of employees to load. */
async function readFilters(admin: Admin, scope: ReviewScope, url: string) {
  const { searchParams } = new URL(url);
  const status = STATUSES.find((s) => s === searchParams.get("status")) ?? null;
  const employeeId = searchParams.get("employee_id");
  const branchId = searchParams.get("branch_id");
  if ((employeeId && !isUuid(employeeId)) || (branchId && !isUuid(branchId))) return null;

  const [{ data: profiles, error }, { data: branches }] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, employee_code, branch_id")
      .eq("organization_id", scope.organizationId),
    admin.from("branches").select("id, name").eq("organization_id", scope.organizationId),
  ]);
  if (error) throw error;

  const branchNames = new Map((branches ?? []).map((b) => [b.id, b.name]));
  const people = new Map(profiles.map((p) => [p.id, p]));

  const filtered = Boolean(scope.userIds || employeeId || branchId);
  const userIds = filtered
    ? profiles
        .filter(
          (p) =>
            (!scope.userIds || scope.userIds.includes(p.id)) &&
            (!employeeId || p.id === employeeId) &&
            (!branchId || p.branch_id === branchId)
        )
        .map((p) => p.id)
    : null;

  const describe = (userId: string): EmployeeSummary => {
    const person = people.get(userId);
    return {
      employee_name: person?.full_name ?? "Unknown",
      employee_code: person?.employee_code ?? "",
      branch_name: person?.branch_id ? branchNames.get(person.branch_id) ?? null : null,
    };
  };

  const allowed = userIds && new Set(userIds);
  const matches = (row: { user_id: string }) => !allowed || allowed.has(row.user_id);

  return { status, urlIds: idsForFilter(userIds), matches, describe };
}

async function readDecision(request: Request) {
  const body = await readJsonBody(request);
  if (!body) return { response: fail("Invalid JSON body", 400) };

  const status = body.status === "approved" || body.status === "rejected" ? body.status : null;
  if (!status) return { response: fail("Status must be 'approved' or 'rejected'", 422) };

  const note = body.review_note ? String(body.review_note).trim() || null : null;
  if (note && note.length > MAX_REVIEW_NOTE_LENGTH) {
    return { response: fail(`Review note must be ${MAX_REVIEW_NOTE_LENGTH} characters or fewer`, 422) };
  }
  return { status, note } as { status: "approved" | "rejected"; note: string | null };
}

const canReview = (scope: ReviewScope, userId: string) => !scope.userIds || scope.userIds.includes(userId);

async function emailOf(admin: Admin, userId: string): Promise<string | null> {
  const { data } = await admin.auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

// ---------------------------------------------------------------- Leave

export async function listLeaveRequests(admin: Admin, scope: ReviewScope, url: string) {
  const parsed = await readFilters(admin, scope, url);
  if (!parsed) return fail("Invalid filter ID", 422);
  const { status, urlIds, matches, describe } = parsed;

  let query = admin
    .from("leave_requests")
    .select("*")
    .eq("organization_id", scope.organizationId)
    .order("created_at", { ascending: false });
  if (status) query = query.eq("status", status);
  if (urlIds) query = query.in("user_id", urlIds);

  const { data, error } = await query;
  if (error) return fail("Could not load leave requests", 500);
  const rows = data.filter(matches);

  const book = await loadLeaveBook(admin, scope.organizationId, rows.map((r) => r.user_id));
  const typeById = new Map(book.leaveTypes.map((lt) => [lt.id, lt]));

  const requests: LeaveRequestForReview[] = rows.map((r) => {
    const type = typeById.get(r.leave_type_id);
    const breakdown =
      r.status === "approved"
        ? approvedBreakdown(r, type?.is_paid ?? true, book.calendarFor(r.user_id))
        : book.split(r);
    const { paid, unpaid } = breakdownTotals(breakdown);
    return {
      ...r,
      ...describe(r.user_id),
      leave_type_name: type?.name ?? "Leave",
      leave_type_is_paid: type?.is_paid ?? true,
      paid_days: paid,
      unpaid_days: unpaid,
    };
  });

  return NextResponse.json({ requests });
}

export async function decideLeaveRequest(admin: Admin, scope: ReviewScope, id: string, request: Request) {
  if (!isUuid(id)) return fail("Invalid leave request ID", 422);
  const decision = await readDecision(request);
  if ("response" in decision) return decision.response;

  const { data: existing } = await admin
    .from("leave_requests")
    .select("*")
    .eq("id", id)
    .eq("organization_id", scope.organizationId)
    .maybeSingle();

  if (!existing || !canReview(scope, existing.user_id)) return fail("Leave request not found", 404);
  if (existing.status !== "pending") return fail("This request has already been reviewed", 409);

  const book = await loadLeaveBook(admin, scope.organizationId, [existing.user_id]);
  const breakdown = decision.status === "approved" ? book.split(existing) : null;

  const { data, error } = await admin
    .from("leave_requests")
    .update({
      status: decision.status,
      review_note: decision.note,
      reviewed_by: scope.reviewerId,
      reviewed_at: new Date().toISOString(),
      day_breakdown: breakdown,
    })
    .eq("id", id)
    .eq("organization_id", scope.organizationId)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();

  if (error) return fail("Could not update leave request", 500);
  if (!data) return fail("This request has already been reviewed", 409);

  const typeName = book.leaveTypes.find((lt) => lt.id === data.leave_type_id)?.name ?? "Leave";
  const unpaid = breakdown ? breakdownTotals(breakdown).unpaid : 0;

  await notify(admin, {
    organizationId: scope.organizationId,
    userId: data.user_id,
    email: await emailOf(admin, data.user_id),
    type: `leave_${decision.status}`,
    title: `Your leave request was ${decision.status}`,
    body: [
      `${typeName} · ${data.start_date}${data.end_date !== data.start_date ? ` to ${data.end_date}` : ""}`,
      unpaid > 0 ? ` · ${formatDays(unpaid)} without pay` : "",
      decision.note ? ` — ${decision.note}` : "",
    ].join(""),
    link: "/leave",
  });

  return NextResponse.json({ request: data });
}

// ---------------------------------------------------------- Corrections

export async function listCorrections(admin: Admin, scope: ReviewScope, url: string) {
  const parsed = await readFilters(admin, scope, url);
  if (!parsed) return fail("Invalid filter ID", 422);
  const { status, urlIds, matches, describe } = parsed;

  let query = admin
    .from("attendance_corrections")
    .select("*")
    .eq("organization_id", scope.organizationId)
    .order("created_at", { ascending: false });
  if (status) query = query.eq("status", status);
  if (urlIds) query = query.in("user_id", urlIds);

  const { data, error } = await query;
  if (error) return fail("Could not load corrections", 500);

  const rows = data.filter(matches);

  const open = rows.filter((r) => r.status !== "approved");
  const openUsers = idsForFilter([...new Set(open.map((r) => r.user_id))]);
  const openDates = [...new Set(open.map((r) => r.attendance_date))].sort();
  const days = open.length
    ? await fetchAllPages(async (page, size) => {
        let days = admin
          .from("attendance")
          .select("user_id, attendance_date, punch_in, punch_out")
          .eq("organization_id", scope.organizationId)
          .gte("attendance_date", openDates[0])
          .lte("attendance_date", openDates[openDates.length - 1]);
        if (openUsers) days = days.in("user_id", openUsers);
        const { data, error } = await days.order("id").range((page - 1) * size, page * size - 1);
        if (error) throw error;
        return data;
      })
    : [];
  const dayByKey = new Map(days.map((d) => [`${d.user_id}|${d.attendance_date}`, d]));

  const corrections: CorrectionForReview[] = rows.map((r) => {
    const day = dayByKey.get(`${r.user_id}|${r.attendance_date}`);
    return {
      ...r,
      ...describe(r.user_id),
      recorded_in: r.status === "approved" ? r.previous_in : day?.punch_in ?? null,
      recorded_out: r.status === "approved" ? r.previous_out : day?.punch_out ?? null,
    };
  });

  return NextResponse.json({ corrections });
}

export async function decideCorrection(admin: Admin, scope: ReviewScope, id: string, request: Request) {
  if (!isUuid(id)) return fail("Invalid correction ID", 422);
  const decision = await readDecision(request);
  if ("response" in decision) return decision.response;

  const { data: existing } = await admin
    .from("attendance_corrections")
    .select("*")
    .eq("id", id)
    .eq("organization_id", scope.organizationId)
    .maybeSingle();

  if (!existing || !canReview(scope, existing.user_id)) return fail("Correction not found", 404);
  if (existing.status !== "pending") return fail("This request has already been reviewed", 409);

  const { data: rows, error } =
    decision.status === "approved"
      ? await admin.rpc("approve_attendance_correction", {
          p_correction_id: id,
          p_organization_id: scope.organizationId,
          p_reviewer: scope.reviewerId,
          p_note: decision.note,
        })
      : await admin
          .from("attendance_corrections")
          .update({
            status: "rejected",
            review_note: decision.note,
            reviewed_by: scope.reviewerId,
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", id)
          .eq("organization_id", scope.organizationId)
          .eq("status", "pending")
          .select("*");

  if (error) {
    // 22023 is raised when the day was punched out in the meantime and the
    // requested punch-in is now later than that.
    return error.code === "22023"
      ? fail("The recorded punch-out is before the requested punch-in. Ask for a new request.", 409)
      : fail("Could not update the correction", 500);
  }
  const data = rows?.[0];
  if (!data) return fail("This request has already been reviewed", 409);

  await notify(admin, {
    organizationId: scope.organizationId,
    userId: data.user_id,
    email: await emailOf(admin, data.user_id),
    type: `correction_${decision.status}`,
    title: `Your attendance correction was ${decision.status}`,
    body: `${formatDate(`${data.attendance_date}T00:00:00+05:30`)} · ${formatTime(data.requested_in)} to ${
      data.requested_out ? formatTime(data.requested_out) : "not punched out"
    }${decision.note ? ` — ${decision.note}` : ""}`,
    link: "/history",
  });

  return NextResponse.json({ correction: data });
}
