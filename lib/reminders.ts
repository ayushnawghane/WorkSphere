import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Organization } from "@/lib/database.types";
import { loadCurrentDays, type CurrentDay } from "@/lib/day-board";
import { notify } from "@/lib/notifications";
import { formatTimeOfDay } from "@/lib/utils";
import { hoursOf, isEmployedOn, minutesInto, shiftMinutes } from "@/lib/schedule";

/** A reminder this late is dropped, so a stopped scheduler doesn't send old ones when it restarts. */
const SEND_WINDOW = 60;
const SEND_AT_ONCE = 20;

export type ReminderKind = "in" | "out";
export type ReminderSettings = Pick<
  Organization,
  "punch_reminders_enabled" | "punch_in_reminder_minutes" | "punch_out_reminder_minutes"
>;

/** Which reminder, if any, this person should have had by now. */
export function dueReminder(
  person: Pick<CurrentDay, "date" | "day" | "record" | "leave"> & {
    profile: Pick<CurrentDay["profile"], "created_at" | "start_date" | "end_date">;
  },
  settings: ReminderSettings,
  now: Date
): ReminderKind | null {
  const { date, day, record, leave, profile } = person;
  const hours = hoursOf(record, day);
  if (!settings.punch_reminders_enabled || !day.working || !hours) return null;

  const { start, end } = shiftMinutes(hours);
  const minute = minutesInto(date, now);
  const due = (at: number) => minute >= at && minute < at + SEND_WINDOW;

  if (!record?.punch_in) {
    const addedMidShift = minutesInto(date, profile.created_at) > start;
    // A half day could be either half, so nobody on leave is chased to come in.
    if (leave || addedMidShift || !isEmployedOn(profile, date) || minute >= end) return null;
    return due(start + settings.punch_in_reminder_minutes) ? "in" : null;
  }
  return !record.punch_out && due(end + settings.punch_out_reminder_minutes) ? "out" : null;
}

function reminderText(kind: ReminderKind, person: CurrentDay) {
  const hours = hoursOf(person.record, person.day)!;
  return kind === "in"
    ? {
        title: "You haven't punched in yet",
        body: `Your shift started at ${formatTimeOfDay(hours.start)}.`,
      }
    : {
        title: "You haven't punched out yet",
        body: `Your shift ended at ${formatTimeOfDay(hours.end)}. Punch out if you've finished for the day.`,
      };
}

/** Sends every reminder that is due and not yet sent. Safe to run as often as you like. */
export async function sendPunchReminders(admin: SupabaseClient<Database>, now = new Date()) {
  const { data: organizations, error } = await admin
    .from("organizations")
    .select("*")
    .eq("is_active", true)
    .eq("punch_reminders_enabled", true);
  if (error) throw error;

  let sent = 0;
  let failed = 0;
  for (const organization of organizations) {
    // One organization's trouble shouldn't cost the others their reminders.
    try {
      sent += await remindOrganization(admin, organization, now);
    } catch (error) {
      failed += 1;
      console.error("Punch reminders failed for organization", organization.id, error);
    }
  }
  return { sent, failed };
}

async function remindOrganization(admin: SupabaseClient<Database>, organization: Organization, now: Date) {
  const people = await loadCurrentDays(admin, organization.id, { userIds: null, now });
  const due = people.flatMap((person) => {
    const kind = dueReminder(person, organization, now);
    return kind ? [{ person, kind }] : [];
  });
  if (due.length === 0) return 0;

  // Record first and send only what was newly recorded: two runs at once
  // can't both claim the same reminder.
  const { data: claimed, error } = await admin
    .from("punch_reminders")
    .upsert(
      due.map(({ person, kind }) => ({
        user_id: person.profile.id,
        attendance_date: person.date,
        kind,
        organization_id: organization.id,
      })),
      { onConflict: "user_id,attendance_date,kind", ignoreDuplicates: true }
    )
    .select("user_id");
  if (error) throw error;

  const isNew = new Set(claimed.map((c) => c.user_id));
  const toSend = due.filter(({ person }) => isNew.has(person.profile.id));
  for (let i = 0; i < toSend.length; i += SEND_AT_ONCE) {
    await Promise.all(
      toSend.slice(i, i + SEND_AT_ONCE).map(({ person, kind }) =>
        notify(admin, {
          organizationId: organization.id,
          userId: person.profile.id,
          email: null,
          type: `punch_${kind}_reminder`,
          ...reminderText(kind, person),
          link: "/home",
        }).catch((error) => console.error("Could not send a punch reminder:", error))
      )
    );
  }
  return toSend.length;
}
