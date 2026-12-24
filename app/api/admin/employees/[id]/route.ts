import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { branchBelongsToOrg, isUuid, isValidEmploymentDate, isValidManager, readJsonBody } from "@/lib/validation";
import { todayLocalDate } from "@/lib/utils";
import { findActiveShift, loadUsualShifts, setUsualShift } from "@/lib/shifts";
import type { Profile, Shift } from "@/lib/database.types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid employee ID" }, { status: 422 });
  }
  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const isSelf = id === auth.userId;

  if (isSelf && body.role === "employee") {
    return NextResponse.json(
      { msg: "You can't remove your own admin access" },
      { status: 422 }
    );
  }
  if (isSelf && body.is_active === false) {
    return NextResponse.json(
      { msg: "You can't deactivate your own account" },
      { status: 422 }
    );
  }

  const admin = createAdminClient();

  const update: Partial<Profile> = {};
  if (body.full_name !== undefined) {
    const fullName = String(body.full_name).trim();
    if (!fullName) {
      return NextResponse.json({ msg: "Full name can't be empty" }, { status: 422 });
    }
    update.full_name = fullName;
  }
  if (body.employee_code !== undefined) {
    const code = String(body.employee_code).trim();
    if (!code) {
      return NextResponse.json({ msg: "Employee code can't be empty" }, { status: 422 });
    }
    update.employee_code = code;
  }
  if (body.phone !== undefined) update.phone = body.phone ? String(body.phone).trim() : null;
  if (body.branch_id !== undefined) {
    const branchId = body.branch_id ? String(body.branch_id) : null;
    if (branchId && !(await branchBelongsToOrg(admin, auth.organizationId, branchId))) {
      return NextResponse.json({ msg: "Invalid branch" }, { status: 422 });
    }
    update.branch_id = branchId;
  }
  if (body.manager_id !== undefined) {
    const managerId = body.manager_id ? String(body.manager_id) : null;
    if (managerId && !(await isValidManager(admin, auth.organizationId, managerId, id))) {
      // Leaving an existing manager in place is fine even if they have since
      // been deactivated, so an unrelated edit doesn't get stuck on it.
      const { data: current } = await admin
        .from("profiles")
        .select("manager_id")
        .eq("id", id)
        .eq("organization_id", auth.organizationId)
        .maybeSingle();
      if (current?.manager_id !== managerId) {
        return NextResponse.json({ msg: "Invalid manager" }, { status: 422 });
      }
    }
    update.manager_id = managerId;
  }
  // Undefined: leave the shift alone. Null: back to branch hours.
  let newShift: Shift | null | undefined;
  if (body.shift_id !== undefined) {
    const shiftId = body.shift_id ? String(body.shift_id) : null;
    try {
      const current = (await loadUsualShifts(admin, auth.organizationId, id)).get(id) ?? null;
      // An unchanged shift is fine even if it has since been switched off.
      if (shiftId !== current) {
        newShift = shiftId ? await findActiveShift(admin, auth.organizationId, shiftId) : null;
        if (shiftId && !newShift) {
          return NextResponse.json({ msg: "Invalid shift" }, { status: 422 });
        }
      }
    } catch (error) {
      console.error("Could not check the shift:", error);
      return NextResponse.json({ msg: "Could not update employee" }, { status: 500 });
    }
  }
  if (body.role !== undefined) update.role = body.role === "admin" ? "admin" : "employee";
  if (body.punch_type !== undefined) {
    update.punch_type = body.punch_type === "selfie" ? "selfie" : "app";
  }
  if (body.location_required !== undefined) update.location_required = Boolean(body.location_required);
  if (body.field_visits_enabled !== undefined) update.field_visits_enabled = Boolean(body.field_visits_enabled);
  if (body.start_date !== undefined) {
    const startDate = String(body.start_date ?? "");
    if (!isValidEmploymentDate(startDate)) {
      return NextResponse.json({ msg: "A valid start date is required" }, { status: 422 });
    }
    update.start_date = startDate;
  }
  if (body.is_active !== undefined) update.is_active = Boolean(body.is_active);
  if (update.is_active) {
    update.end_date = null;
  } else if (body.end_date !== undefined || update.is_active === false) {
    const today = todayLocalDate();
    const endDate = body.end_date ? String(body.end_date) : today;
    if (!isValidEmploymentDate(endDate)) {
      return NextResponse.json({ msg: "A valid last working day is required" }, { status: 422 });
    }
    if (endDate > today) {
      return NextResponse.json({ msg: "The last working day can't be in the future" }, { status: 422 });
    }
    update.end_date = endDate;
  }
  // A shift isn't a profile column, so changing only that leaves nothing to update.
  const profiles = admin.from("profiles");
  const { data, error } =
    Object.keys(update).length > 0
      ? await profiles
          .update(update)
          .eq("id", id)
          .eq("organization_id", auth.organizationId)
          .select("*")
          .single()
      : await profiles.select("*").eq("id", id).eq("organization_id", auth.organizationId).single();

  if (error) {
    const badDates = error.code === "23514";
    const duplicateCode = error.code === "23505";
    const notFound = error.code === "PGRST116";
    return NextResponse.json(
      {
        msg: duplicateCode
          ? "That employee code is already in use"
          : badDates
            ? error.message.includes("profiles_end_only_inactive")
              ? "Only a deactivated person has a last working day"
              : "The last working day can't be before the start date"
            : notFound
              ? "Employee not found"
              : "Could not update employee",
      },
      { status: duplicateCode || badDates ? 422 : notFound ? 404 : 500 }
    );
  }

  if (newShift !== undefined) {
    try {
      await setUsualShift(admin, {
        organizationId: auth.organizationId,
        userId: id,
        shift: newShift,
        changedBy: auth.userId,
        tellThem: data.is_active,
      });
    } catch (error) {
      console.error("Could not change the shift:", error);
      return NextResponse.json({ msg: "Details saved, but the shift wasn't. Please try again." }, { status: 500 });
    }
  }

  return NextResponse.json({ employee: data });
}
