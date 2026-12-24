import type { SupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { createEmployee } from "@/lib/create-employee";
import type { Database } from "@/lib/database.types";
import {
  checkImport,
  checkImportRow,
  IMPORT_BATCH,
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  temporaryPassword,
  type ImportKey,
  type ImportResult,
  type ImportRow,
} from "@/lib/import-employees";
import { createAdminClient, fetchAllPages } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { todayLocalDate } from "@/lib/utils";
import { isUuid, isValidManager, readJsonBody } from "@/lib/validation";

type Admin = SupabaseClient<Database>;

/**
 * Three steps, driven by the import page:
 *   check     every row is checked and nothing is saved
 *   create    a few people at a time, each with a temporary password
 *   managers  links people to managers once everyone exists
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });

  const admin = createAdminClient();
  if (body.step === "managers") {
    return orError("Could not set managers", () => linkManagers(admin, auth.organizationId, body.links));
  }

  const rows = parseRows(body.rows, body.step === "create" ? IMPORT_BATCH : MAX_IMPORT_ROWS);
  if (!rows) return NextResponse.json({ msg: "Invalid rows" }, { status: 422 });

  if (body.step === "check") {
    return orError("Could not check the list", async () => {
      const [options, profiles, users] = await Promise.all([
        loadOptions(admin, auth.organizationId),
        fetchAllPages(async (page, size) => {
          const { data, error } = await admin
            .from("profiles")
            .select("id, employee_code, is_active")
            .eq("organization_id", auth.organizationId)
            .order("id")
            .range((page - 1) * size, page * size - 1);
          if (error) throw error;
          return data;
        }),
        fetchAllPages(async (page, perPage) => {
          const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
          if (error) throw error;
          return data.users;
        }),
      ]);
      const emailById = new Map(users.map((u) => [u.id, u.email?.toLowerCase() ?? null]));
      const checked = checkImport(rows, {
        ...options,
        people: profiles.map((p) => ({ ...p, email: emailById.get(p.id) ?? null })),
        emailsInUse: new Set([...emailById.values()].filter((email) => email !== null)),
      });
      return NextResponse.json({ rows: checked });
    });
  }

  if (body.step === "create") {
    return orError("Could not add these people", async () => {
      const [options, { data: shifts, error }] = await Promise.all([
        loadOptions(admin, auth.organizationId),
        admin.from("shifts").select("*").eq("organization_id", auth.organizationId).eq("is_active", true),
      ]);
      if (error) throw error;

      const results = await Promise.all(
        rows.map(async (row): Promise<ImportResult> => {
          // The rows come back from the browser, so they are checked again.
          // Emails and codes already in use are refused as they are saved.
          const { values, problems } = checkImportRow(row, options);
          if (problems.length > 0) return { line: row.line, ok: false, msg: problems.join(". ") };

          const { shift_id, ...fields } = values;
          const password = temporaryPassword();
          try {
            const result = await createEmployee(
              admin,
              { organizationId: auth.organizationId, createdBy: auth.userId },
              {
                ...fields,
                password,
                role: "employee",
                manager_id: null,
                shift: shifts.find((s) => s.id === shift_id) ?? null,
              }
            );
            return result.ok
              ? { line: row.line, ok: true, id: result.profile.id, password, shift_saved: result.shiftSaved }
              : { line: row.line, ok: false, msg: result.msg };
          } catch (error) {
            // The others in this batch may be in already, and their passwords mustn't be lost.
            console.error("Could not import an employee:", error);
            return { line: row.line, ok: false, msg: "Could not create employee" };
          }
        })
      );
      return NextResponse.json({ results });
    });
  }

  return NextResponse.json({ msg: "Unknown step" }, { status: 422 });
}

function parseRows(value: unknown, max: number): ImportRow[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > max) return null;
  const rows = value.map((item): ImportRow | null => {
    if (!item || typeof item !== "object" || !Number.isInteger(item.line)) return null;
    const cells = IMPORT_COLUMNS.map((c) => [c.key, typeof item[c.key] === "string" ? item[c.key].trim() : ""]);
    if (cells.some(([, text]) => text.length > 500)) return null;
    return { line: item.line, ...(Object.fromEntries(cells) as Record<ImportKey, string>) };
  });
  return rows.every((row) => row !== null) ? rows : null;
}

async function loadOptions(admin: Admin, organizationId: string) {
  const [branches, shifts] = await Promise.all([
    admin.from("branches").select("id, name").eq("organization_id", organizationId).eq("is_active", true),
    admin.from("shifts").select("id, name").eq("organization_id", organizationId).eq("is_active", true),
  ]);
  if (branches.error) throw branches.error;
  if (shifts.error) throw shifts.error;
  return { branches: branches.data, shifts: shifts.data, today: todayLocalDate() };
}

/** `links`: one entry per manager, with the people who report to them. */
async function linkManagers(admin: Admin, organizationId: string, links: unknown): Promise<NextResponse> {
  const valid =
    Array.isArray(links) &&
    links.length <= IMPORT_BATCH &&
    links.every(
      (link) =>
        isUuid(String(link?.manager_id)) &&
        Array.isArray(link.employee_ids) &&
        link.employee_ids.length <= 100 &&
        link.employee_ids.every((id: unknown) => isUuid(String(id)) && id !== link.manager_id)
    );
  if (!valid) return NextResponse.json({ msg: "Invalid managers" }, { status: 422 });

  for (const { manager_id, employee_ids } of links as Array<{ manager_id: string; employee_ids: string[] }>) {
    if (!(await isValidManager(admin, organizationId, manager_id, null))) {
      return NextResponse.json({ msg: "Invalid manager" }, { status: 422 });
    }
    const { error } = await admin
      .from("profiles")
      .update({ manager_id })
      .eq("organization_id", organizationId)
      .in("id", employee_ids);
    if (error) throw error;
  }
  return NextResponse.json({ msg: "Managers set" });
}
