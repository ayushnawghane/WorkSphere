import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notifications";
import { isUuid, readJsonBody } from "@/lib/validation";

const MAX_REVIEW_NOTE_LENGTH = 1000;

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid leave request ID" }, { status: 422 });
  }
  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const status = body.status === "approved" || body.status === "rejected" ? body.status : null;
  const rawNote = body.review_note ? String(body.review_note).trim() : null;
  if (rawNote && rawNote.length > MAX_REVIEW_NOTE_LENGTH) {
    return NextResponse.json(
      { msg: `Review note must be ${MAX_REVIEW_NOTE_LENGTH} characters or fewer` },
      { status: 422 }
    );
  }
  const review_note = rawNote;

  if (!status) {
    return NextResponse.json({ msg: "Status must be 'approved' or 'rejected'" }, { status: 422 });
  }

  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("leave_requests")
    .select("status")
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ msg: "Leave request not found" }, { status: 404 });
  }
  if (existing.status !== "pending") {
    return NextResponse.json({ msg: "This request has already been reviewed" }, { status: 409 });
  }

  const { data, error } = await admin
    .from("leave_requests")
    .update({
      status,
      review_note,
      reviewed_by: auth.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ msg: "Could not update leave request" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ msg: "This request has already been reviewed" }, { status: 409 });
  }

  const [{ data: leaveType }, { data: authUser }] = await Promise.all([
    admin.from("leave_types").select("name").eq("id", data.leave_type_id).single(),
    admin.auth.admin.getUserById(data.user_id),
  ]);

  await notify(admin, {
    organizationId: auth.organizationId,
    userId: data.user_id,
    email: authUser.user?.email ?? null,
    type: `leave_${status}`,
    title: `Your leave request was ${status}`,
    body: `${leaveType?.name ?? "Leave"} · ${data.start_date}${data.end_date !== data.start_date ? ` to ${data.end_date}` : ""}${review_note ? ` — ${review_note}` : ""}`,
    link: "/leave",
  });

  return NextResponse.json({ request: data });
}
