import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { PHOTO_BUCKET } from "@/lib/attendance";
import type { Database, FieldVisit } from "@/lib/database.types";
import { addDays } from "@/lib/schedule";
import { fetchAllPages, idsForFilter } from "@/lib/supabase/admin";
import { todayLocalDate } from "@/lib/utils";
import { isValidCalendarDate } from "@/lib/validation";
import { MAX_VISIT_RANGE_DAYS, visitStatus, type VisitReportEntry, type VisitView } from "@/lib/visits";

type Admin = SupabaseClient<Database>;

const PHOTO_LINK_SECONDS = 3600;
const LINKS_AT_ONCE = 500;

/**
 * Swaps stored photo paths for short-lived links. Takes the service-role
 * client, so the caller must already have checked who may see these visits.
 */
export async function toVisitViews(admin: Admin, visits: FieldVisit[]): Promise<VisitView[]> {
  const urlByPath = new Map<string, string>();
  for (let i = 0; i < visits.length; i += LINKS_AT_ONCE) {
    const paths = visits.slice(i, i + LINKS_AT_ONCE).map((v) => v.photo_path);
    const { data } = await admin.storage.from(PHOTO_BUCKET).createSignedUrls(paths, PHOTO_LINK_SECONDS);
    for (const link of data ?? []) if (link.path && link.signedUrl) urlByPath.set(link.path, link.signedUrl);
  }

  const today = todayLocalDate();
  const now = new Date();
  return visits.map(({ photo_path, organization_id: _organization, ...visit }) => ({
    ...visit,
    status: visitStatus(visit, today, now),
    photo_url: urlByPath.get(photo_path) ?? null,
  }));
}

/** Visits between two dates, newest first. `userIds: null` means everyone in the organization. */
async function loadVisits(
  admin: Admin,
  organizationId: string,
  { userIds, from, to }: { userIds: string[] | null; from: string; to: string }
): Promise<VisitReportEntry[]> {
  const ids = idsForFilter(userIds);
  const [visits, profiles, branches] = await Promise.all([
    fetchAllPages(async (page, size) => {
      let query = admin
        .from("field_visits")
        .select("*")
        .eq("organization_id", organizationId)
        .gte("visit_date", from)
        .lte("visit_date", to);
      if (ids) query = query.in("user_id", ids);
      const { data, error } = await query
        .order("check_in_at", { ascending: false })
        .order("id")
        .range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
    fetchAllPages(async (page, size) => {
      let query = admin
        .from("profiles")
        .select("id, full_name, employee_code, branch_id")
        .eq("organization_id", organizationId);
      if (ids) query = query.in("id", ids);
      const { data, error } = await query.order("id").range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
    admin.from("branches").select("id, name").eq("organization_id", organizationId),
  ]);
  if (branches.error) throw branches.error;

  const allowed = userIds && new Set(userIds);
  const personById = new Map(profiles.map((p) => [p.id, p]));
  const branchNameById = new Map(branches.data.map((b) => [b.id, b.name]));

  return (await toVisitViews(admin, visits.filter((v) => !allowed || allowed.has(v.user_id)))).map((visit) => {
    const person = personById.get(visit.user_id)!;
    return {
      ...visit,
      employee_name: person.full_name,
      employee_code: person.employee_code,
      branch_id: person.branch_id,
      branch_name: (person.branch_id && branchNameById.get(person.branch_id)) || null,
    };
  });
}

/** Answers the admin and team visit lists: `?from=&to=`, today by default. */
export async function visitReport(
  admin: Admin,
  { organizationId, userIds }: { organizationId: string; userIds: string[] | null },
  url: string
): Promise<NextResponse> {
  const { searchParams } = new URL(url);
  const from = searchParams.get("from") || todayLocalDate();
  const to = searchParams.get("to") || from;
  if (!isValidCalendarDate(from) || !isValidCalendarDate(to) || to < from) {
    return NextResponse.json({ msg: "Choose a valid pair of dates" }, { status: 422 });
  }
  if (to > addDays(from, MAX_VISIT_RANGE_DAYS - 1)) {
    return NextResponse.json({ msg: `Choose up to ${MAX_VISIT_RANGE_DAYS} days at a time` }, { status: 422 });
  }
  return orError("Could not load visits", async () =>
    NextResponse.json({ from, to, visits: await loadVisits(admin, organizationId, { userIds, from, to }) })
  );
}
