import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Profile } from "@/lib/database.types";
import { sendEmail } from "@/lib/email";
import { sendPushToUser } from "@/lib/push";
import { escapeHtml, isSafeInternalPath } from "@/lib/validation";

function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

interface NotifyEvent {
  type: string;
  title: string;
  body?: string;
  link?: string;
}

/**
 * Inserts the in-app notification and fires the email + push channels in
 * one call, so the three never drift apart. `email: null` skips the email
 * (in-app + push only) — every current call site has an email on hand,
 * but this keeps the option open. Push silently no-ops for a user with no
 * subscribed devices.
 */
export async function notify(
  admin: SupabaseClient<Database>,
  { organizationId, userId, email, type, title, body, link }: NotifyEvent & {
    organizationId: string;
    userId: string;
    email: string | null;
  }
) {
  const safeLink = isSafeInternalPath(link) ? link : undefined;

  await admin.from("notifications").insert({
    organization_id: organizationId,
    user_id: userId,
    type,
    title,
    body: body ?? null,
    link: safeLink ?? null,
  });

  await sendPushToUser(admin, userId, { title, body, link: safeLink });

  if (email) {
    const base = siteUrl().replace(/\/$/, "");
    const url = safeLink ? `${base}${safeLink}` : base;
    const safeText = escapeHtml(body ?? title);
    const safeUrl = escapeHtml(url);
    await sendEmail({
      to: email,
      subject: title,
      html: `<p>${safeText}</p><p><a href="${safeUrl}">Open in WorkSphere</a></p>`,
    });
  }
}

/**
 * Tells whoever should decide a request: the employee's manager if they have
 * an active one, otherwise every admin. Admins review in /admin and other
 * managers in /team, so the link depends on who receives it.
 */
export async function notifyApprovers(
  admin: SupabaseClient<Database>,
  employee: Pick<Profile, "organization_id" | "manager_id">,
  { adminLink, teamLink, ...event }: Omit<NotifyEvent, "link"> & { adminLink: string; teamLink: string }
) {
  if (employee.manager_id) {
    const { data: manager } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", employee.manager_id)
      .eq("organization_id", employee.organization_id)
      .eq("is_active", true)
      .maybeSingle();

    if (manager) {
      const { data } = await admin.auth.admin.getUserById(manager.id);
      await notify(admin, {
        organizationId: employee.organization_id,
        userId: manager.id,
        email: data.user?.email ?? null,
        ...event,
        link: manager.role === "admin" ? adminLink : teamLink,
      });
      return;
    }
  }

  await notifyOrgAdmins(admin, employee.organization_id, { ...event, link: adminLink });
}

/** Notifies every active admin in an organization — e.g. a new leave request. */
export async function notifyOrgAdmins(
  admin: SupabaseClient<Database>,
  organizationId: string,
  event: NotifyEvent
) {
  const { data: admins } = await admin
    .from("profiles")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("role", "admin")
    .eq("is_active", true);

  if (!admins || admins.length === 0) return;

  await Promise.all(
    admins.map(async (a) => {
      const { data } = await admin.auth.admin.getUserById(a.id);
      await notify(admin, { organizationId, userId: a.id, email: data.user?.email ?? null, ...event });
    })
  );
}
